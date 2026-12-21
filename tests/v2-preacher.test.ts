import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { addServiceItem, createService } from '../src/main/services'
import { saveSong } from '../src/main/songs'
import { BibleStore } from '../src/main/bibles'
import { LiveController } from '../src/main/live'
import { makeRemoteHost } from '../src/main/remote/host'
import { RemoteServer } from '../src/main/remote/server'
import { makePreacherHost, PreacherManager, VerseLists } from '../src/main/v2/preacher-core'
import { PreacherServer } from '../src/main/v2/preacher-server'
import { preacherPage } from '../src/main/v2/preacher-page'
import { EMPTY_OVERLAY, type OverlayState } from '../src/shared/safety'
import { DEFAULT_LOGO, DEFAULT_THEME, type LiveState, type PresentItem } from '../src/shared/types'
import { parsePreacherCommand, parseVerseList, preacherMayMove, type PreacherEvent, type PreacherSettingsSaved, type PreacherView, type VerseAddResult } from '../src/shared/v2/preacher'
import { word, WORDS, type WordKey } from '../src/shared/words'

const labels = (s: string) => parseVerseList(s).refs.map((r) => r.label)

describe('sermon verse list: reading what the preacher typed', () => {
  it('reads the usual mix of separators', () => {
    expect(labels('John 3:16; Rom 8:28-30, Ps 23, 1 Cor 13:4-7')).toEqual(['John 3:16', 'Romans 8:28\u201330', 'Psalms 23', '1 Corinthians 13:4\u20137'])
    expect(labels('John 3:16\nRomans 8:28\n\n  - Psalm 23:1-6\n• Gen 1:1')).toEqual(['John 3:16', 'Romans 8:28', 'Psalms 23:1\u20136', 'Genesis 1:1'])
    expect(labels('John 3:16 and Eph 2:8-9 & Heb 11:1')).toEqual(['John 3:16', 'Ephesians 2:8\u20139', 'Hebrews 11:1'])
    expect(labels('John 3:16 Rom 8:28 1 Cor 13')).toEqual(['John 3:16', 'Romans 8:28', '1 Corinthians 13'])
  })

  it('treats bare numbers after a comma as more of the same book', () => {
    expect(labels('Rom 8:28, 31')).toEqual(['Romans 8:28', 'Romans 8:31'])
    expect(labels('Rom 8:28, 9:1-3')).toEqual(['Romans 8:28', 'Romans 9:1\u20133'])
    expect(labels('Ps 23, 24')).toEqual(['Psalms 23', 'Psalms 24'])
    // No space after the comma: chapter, verse (as written in many countries).
    expect(labels('Joh 3,16')).toEqual(['John 3:16'])
  })

  it('ignores Bible version names and notes in brackets', () => {
    expect(labels('John 3:16 NIV; Rom 5:8 (main text)')).toEqual(['John 3:16', 'Romans 5:8'])
  })

  it('shows back what it could not read', () => {
    const r = parseVerseList('John 3:16; Hezekiah 4:2, Ps 200, banana bread\nRom 8:28')
    expect(r.refs.map((x) => x.label)).toEqual(['John 3:16', 'Romans 8:28'])
    expect(r.notUnderstood).toEqual(['Hezekiah 4:2', 'Ps 200', 'banana bread'])
    expect(parseVerseList('').refs).toEqual([])
    expect(parseVerseList('   ;;, \n').notUnderstood).toEqual([])
  })
})

describe('sermon verse list: kept per service', () => {
  it('adds, skips doubles, keeps each service apart, survives a restart and clears', () => {
    let saved: unknown = {}
    const make = () => new VerseLists(() => saved, (v) => (saved = JSON.parse(JSON.stringify(v))))
    const lists = make()
    let r = lists.add(1, 'John 3:16; Rom 8:28', 'preacher')
    expect(r).toEqual({ added: 2, already: 0, notUnderstood: [] })
    r = lists.add(1, 'Jn 3:16, Ps 23, Nowhere 1', 'operator')
    expect(r).toEqual({ added: 1, already: 1, notUnderstood: ['Nowhere 1'] })
    lists.add(2, 'Gen 1:1', 'preacher')
    expect(lists.list(1).map((v) => v.label)).toEqual(['John 3:16', 'Romans 8:28', 'Psalms 23'])
    expect(lists.list(1)[2].from).toBe('operator')
    expect(lists.list(2).map((v) => v.label)).toEqual(['Genesis 1:1'])

    const again = make()
    expect(again.list(1).map((v) => v.label)).toEqual(['John 3:16', 'Romans 8:28', 'Psalms 23'])
    const id = again.list(1)[1].id
    expect(again.ask(1, id)?.label).toBe('Romans 8:28')
    expect(again.state(1).askedId).toBe(id)
    expect(again.state(2).askedId).toBe(null)
    again.remove(1, id)
    expect(again.state(1).askedId).toBe(null)
    again.clear(1)
    expect(again.list(1)).toEqual([])
    again.keepOnly([3])
    expect(make().list(2)).toEqual([])
  })

  it('refuses verses the Bible does not have, and nothing goes in without a list', () => {
    const lists = new VerseLists(() => ({}), () => {})
    expect(lists.add(1, 'John 3:16, John 3:99', 'preacher', (ref) => ref.verseStart !== 99).notUnderstood).toEqual(['John 3:99'])
    expect(lists.add(null, 'John 3:16', 'preacher').added).toBe(0)
  })

  it('throws away damaged saved lists', () => {
    const lists = new VerseLists(() => ({ '1': [{ id: 'a', ref: { book: 'XXX', chapter: 1 }, label: 'x' }, { id: 'b', ref: { book: 'JHN', chapter: 3, verseStart: 16 }, label: 'John 3:16' }], bad: [1] }), () => {})
    expect(lists.list(1).map((v) => v.id)).toEqual(['b'])
  })
})

// ---------------------------------------------------------------- the preacher's phone

const bibleItem: PresentItem = {
  ref: { kind: 'bible', bibleId: 'kjv', ref: { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 } },
  title: 'John 3:16-17',
  subtitle: '',
  slides: [
    { label: '3:16', content: { kind: 'bible', chunks: [{ chapter: 3, verse: 16, text: 'For God so loved the world', continued: false }], reference: 'John 3:16', footer: '' } },
    { label: '3:17', content: { kind: 'bible', chunks: [{ chapter: 3, verse: 17, text: 'For God sent not his Son', continued: false }], reference: 'John 3:17', footer: '' } }
  ]
} as PresentItem
const songItem: PresentItem = {
  ref: { kind: 'song', songId: 1 },
  title: 'Amazing Grace',
  subtitle: '',
  slides: [
    { label: 'V1', content: { kind: 'song', text: 'Amazing grace' } },
    { label: 'V2', content: { kind: 'song', text: 'Twas grace' } }
  ]
}

describe('what the preacher may do', () => {
  const live = (patch: Partial<LiveState>): LiveState => ({ item: bibleItem, index: 0, black: false, clear: false, logo: false, serviceItemId: null, ...patch })
  it('moves only Bible passages and slide shows, and only when allowed', () => {
    expect(preacherMayMove(live({}), true)).toBe('ok')
    expect(preacherMayMove(live({ item: { ...bibleItem, ref: { kind: 'presentation', presentationId: 1 } } }), true)).toBe('ok')
    expect(preacherMayMove(live({}), false)).toBe('off')
    expect(preacherMayMove(live({ item: songItem }), true)).toBe('kind')
    expect(preacherMayMove(live({ item: { ...bibleItem, ref: { kind: 'media', mediaId: 1 } } }), true)).toBe('kind')
    expect(preacherMayMove(live({ black: true }), true)).toBe('hidden')
    expect(preacherMayMove(live({ logo: true }), true)).toBe('hidden')
    expect(preacherMayMove(live({ item: null }), true)).toBe('nothing')
    // Hidden words still move: harmless, and the preacher may be getting ready.
    expect(preacherMayMove(live({ clear: true }), true)).toBe('ok')
  })

  it('knows no black, logo, clear, song or jump commands', () => {
    for (const bad of [{ do: 'black', on: true }, { do: 'logo', on: true }, { do: 'clear', on: true }, { do: 'showSong', id: 1 }, { do: 'showItem', id: 1 }, { do: 'showVerse', pick: '{}' }, { do: 'go', index: 1 }, { do: 'ask', id: '<x>' }, { do: 'send', text: '' }, null, 'next']) {
      expect(parsePreacherCommand(bad), JSON.stringify(bad)).toBe(null)
    }
    expect(parsePreacherCommand({ do: 'next' })).toEqual({ do: 'next' })
    expect(parsePreacherCommand({ do: 'send', text: 'John 3:16' })).toEqual({ do: 'send', text: 'John 3:16' })
    expect(parsePreacherCommand({ do: 'send', text: 'x'.repeat(5000) })).toBe(null)
  })
})

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-preacher-'))
const PIN = '654321'
const KEY = 'p'.repeat(32)
const OP_PIN = '123456'
const OP_KEY = 'o'.repeat(32)

function setup() {
  const dir = tmp()
  const db = new DatabaseSync(':memory:')
  migrate(db)
  const song = saveSong(db, { title: 'Amazing Grace', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2, lyrics: 'Amazing grace' })
  const service = createService(db, 'Sunday')
  addServiceItem(db, service.id, { kind: 'song', songId: song.id }, song.title)
  const live = new LiveController(path.join(dir, 'live.json'))
  const bibles = new BibleStore(path.join(dir, 'none'), path.join(dir, 'none2'))
  const verses = new VerseLists(() => ({}), () => {})
  const events: PreacherEvent[] = []
  let allow = true
  let overlay: OverlayState = EMPTY_OVERLAY
  const host = makePreacherHost({
    live,
    overlay: () => overlay,
    verses,
    serviceId: () => service.id,
    listName: () => 'Sunday',
    allowSlides: () => allow,
    verseText: () => 'For God so loved the world',
    words: () => Object.fromEntries((Object.keys(WORDS) as WordKey[]).filter((k) => k.startsWith('preacher.phone.')).map((k) => [k, word('simple', k)])),
    names: () => ({ picture: 'Picture', video: 'Video', sound: 'Sound' }),
    changed: () => {},
    event: (e) => events.push(e)
  })
  const opHost = makeRemoteHost({ db, bibles, live, theme: () => DEFAULT_THEME, logo: () => DEFAULT_LOGO, t: (k, v) => word('simple', k, v), serviceId: () => service.id })
  return {
    live,
    host,
    opHost,
    verses,
    events,
    allow: (on: boolean) => (allow = on),
    setOverlay: (o: OverlayState) => (overlay = o)
  }
}

const servers: { stop(): Promise<void> }[] = []
afterEach(async () => {
  for (const s of servers.splice(0)) await s.stop()
})

async function start(s = setup()) {
  const preacher = new PreacherServer(s.host, PIN, KEY)
  const operator = new RemoteServer(s.opHost, OP_PIN, OP_KEY)
  servers.push(preacher, operator)
  const pPort = await preacher.start(0, 1, '127.0.0.1')
  const oPort = await operator.start(0, 1, '127.0.0.1')
  const P = `http://127.0.0.1:${pPort}`
  const O = `http://127.0.0.1:${oPort}`
  const preach = (body: unknown, key: string | null = KEY) =>
    fetch(P + '/api/do', { method: 'POST', body: JSON.stringify(body), headers: key ? { 'X-Zamar-Preacher-Key': key } : {} })
  const act = async (body: unknown) => (await (await preach(body)).json()) as { view: PreacherView; answer: unknown }
  return { s, P, O, preach, act }
}

describe("preacher's remote: kept apart from the operator's remote", () => {
  it('pairs with its own PIN only, and each key opens only its own remote', async () => {
    const { P, O } = await start()
    const pair = (base: string, pin: string) => fetch(base + '/api/pair', { method: 'POST', body: JSON.stringify({ pin }) })
    expect((await pair(P, OP_PIN)).status).toBe(401)
    expect((await pair(O, PIN)).status).toBe(401)
    const got = (await (await pair(P, PIN)).json()) as { key: string }
    expect(got.key).toBe(KEY)

    // The preacher's key on the operator's remote, in either header: refused.
    expect((await fetch(O + '/api/do', { method: 'POST', body: JSON.stringify({ do: 'black', on: true }), headers: { 'X-Zamar-Key': KEY } })).status).toBe(401)
    expect((await fetch(O + '/api/do', { method: 'POST', body: JSON.stringify({ do: 'black', on: true }), headers: { 'X-Zamar-Preacher-Key': KEY } })).status).toBe(401)
    expect((await fetch(O + '/api/events?k=' + KEY)).status).toBe(401)
    // The operator's key on the preacher's remote: refused.
    expect((await fetch(P + '/api/view', { headers: { 'X-Zamar-Preacher-Key': OP_KEY } })).status).toBe(401)
    expect((await fetch(P + '/api/view', { headers: { 'X-Zamar-Key': OP_KEY } })).status).toBe(401)
    expect((await fetch(P + '/api/events?k=' + OP_KEY)).status).toBe(401)
    // The operator's own routes do not exist on the preacher's remote.
    expect((await fetch(P + '/api/find?q=grace', { headers: { 'X-Zamar-Preacher-Key': KEY } })).status).toBe(404)
    expect((await fetch(P + '/api/view', { headers: { 'X-Zamar-Preacher-Key': KEY } })).status).toBe(200)
  })

  it('limits PIN tries, checks the host name and refuses big bodies', async () => {
    const { P } = await start()
    const pair = (pin: string) => fetch(P + '/api/pair', { method: 'POST', body: JSON.stringify({ pin }) })
    for (let i = 0; i < 5; i++) expect((await pair('000000')).status).toBe(401)
    expect((await pair(PIN)).status).toBe(429)
    const port = new URL(P).port
    const status = await new Promise<number>((resolve, reject) => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const req = (require('node:http') as typeof import('node:http')).request({ host: '127.0.0.1', port, path: '/', headers: { Host: 'evil.example.com' } }, (res) => {
        res.resume()
        resolve(res.statusCode ?? 0)
      })
      req.on('error', reject)
      req.end()
    })
    expect(status).toBe(403)
    const big = await fetch(P + '/api/do', { method: 'POST', body: JSON.stringify({ do: 'send', text: 'John 3:16; '.repeat(2000) }), headers: { 'X-Zamar-Preacher-Key': KEY } })
    expect(big.status).toBe(400)
  })

  it('cannot black out, show songs or jump', async () => {
    const { s, preach } = await start()
    s.live.show(bibleItem, 0, null)
    for (const bad of [{ do: 'black', on: true }, { do: 'logo', on: true }, { do: 'showSong', id: 1 }, { do: 'showItem', id: 1 }, { do: 'go', index: 1 }]) {
      expect((await preach(bad)).status, JSON.stringify(bad)).toBe(400)
    }
    expect(s.live.state.black).toBe(false)
    expect(s.live.state.item?.title).toBe('John 3:16-17')
    expect(s.live.state.index).toBe(0)
  })

  it('moves a Bible passage only while allowed, and never a song', async () => {
    const { s, act } = await start()
    s.live.show(bibleItem, 0, null)
    let r = await act({ do: 'next' })
    expect(r.answer).toEqual({ moved: true })
    expect(s.live.state.index).toBe(1)
    expect(r.view.current?.text).toBe('For God sent not his Son')
    s.allow(false)
    r = await act({ do: 'prev' })
    expect(r.answer).toEqual({ moved: false })
    expect(r.view.move).toBe('off')
    expect(s.live.state.index).toBe(1)
    s.allow(true)
    s.live.show(songItem, 0, null)
    r = await act({ do: 'next' })
    expect(r.view.move).toBe('kind')
    expect(s.live.state.index).toBe(0)
    s.live.show(bibleItem, 0, null)
    s.live.setBlack(true)
    r = await act({ do: 'next' })
    expect(s.live.state.index).toBe(0)
    expect(r.view.screen).toBe('black')
  })

  it('sends a verse list, shows what was not understood, and asks for a verse without showing it', async () => {
    const { s, act } = await start()
    let r = await act({ do: 'send', text: 'John 3:16; Rom 8:28-30, Ps 23, 1 Cor 13:4-7, Hezekiah 1:1' })
    expect(r.answer as VerseAddResult).toEqual({ added: 4, already: 0, notUnderstood: ['Hezekiah 1:1'] })
    expect(r.view.verses.map((v) => v.label)).toEqual(['John 3:16', 'Romans 8:28\u201330', 'Psalms 23', '1 Corinthians 13:4\u20137'])
    expect(s.events).toEqual([{ kind: 'sent', n: 4, notUnderstood: 1 }])
    const id = r.view.verses[1].id
    r = await act({ do: 'ask', id })
    expect(r.view.verses[1].asked).toBe(true)
    expect(s.events[1]).toEqual({ kind: 'ask', id, label: 'Romans 8:28\u201330' })
    // Asking never puts anything on the big screen.
    expect(s.live.state.item).toBe(null)
    r = await act({ do: 'remove', id })
    expect(r.view.verses.length).toBe(3)
  })

  it('shows the talk timer and countdown', async () => {
    const { s, act } = await start()
    s.setOverlay({ countdown: { endsAt: 5000, label: 'Starts in', place: 'corner' }, banner: { text: 'secret', place: 'top', until: null }, timer: { startedAt: 1000, length: 60_000 } })
    const v = (await act({ do: 'next' })).view
    expect(v.timer).toEqual({ startedAt: 1000, length: 60_000 })
    expect(v.countdown).toEqual({ endsAt: 5000, label: 'Starts in' })
    expect(JSON.stringify(v)).not.toContain('secret')
  })
})

describe("preacher's remote: page and settings", () => {
  it('has every word the page asks for, no inline styles and no operator buttons', () => {
    const page = preacherPage('NONCE')
    const asked = new Set([...page.matchAll(/data-w="([\w.]+)"/g), ...page.matchAll(/\bw\('([\w.]+)'/g)].map((m) => m[1]))
    const words = setup().host.words()
    expect(asked.size).toBeGreaterThan(20)
    for (const k of asked) if (!k.endsWith('.')) expect(words[k], k).toBeTruthy()
    for (const why of ['off', 'nothing', 'hidden', 'kind']) expect(words[`preacher.phone.why.${why}`]).toBeTruthy()
    expect(page).not.toMatch(/\sstyle="/)
    expect(page).not.toMatch(/innerHTML/)
    expect(page).not.toMatch(/do:'(black|logo|clear|showSong|showItem|go)'/)
    expect(page).toContain('wakeLock')
  })

  it('remembers its settings, allows slides by default, and makes a new PIN without touching the other remote', async () => {
    let saved: Partial<PreacherSettingsSaved> = {}
    const m = new PreacherManager({
      load: () => saved,
      save: (x) => (saved = { ...x }),
      host: setup().host,
      onStatus: () => {},
      interfaces: () => ({ wifi: [{ address: '192.168.1.20', family: 'IPv4', internal: false, netmask: '', mac: '', cidr: null }] })
    })
    servers.push(m)
    let st = m.status()
    expect(st.on).toBe(false)
    expect(st.allowSlides).toBe(true)
    expect(st.port).toBe(4840)
    m.settings.port = 40000 + Math.floor(Math.random() * 20000)
    st = await m.setOn(true)
    expect(st.running).toBe(true)
    expect(st.links[0].address).toBe(`http://192.168.1.20:${st.port}`)
    const token = saved.token
    st = m.newCode()
    expect(saved.token).not.toBe(token)
    st = m.setAllowSlides(false)
    expect(st.allowSlides).toBe(false)
    expect(saved.allowSlides).toBe(false)
    await m.setOn(false)
    expect(m.status().running).toBe(false)
  })
})
