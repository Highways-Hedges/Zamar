import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { getSong, saveSong } from '../src/main/songs'
import { listServices, serviceItems } from '../src/main/services'
import { buildPreview, commitPreview, PcoClient, type PcoBible, type PcoFetch } from '../src/main/v2/pco-core'
import {
  findBibleRefs,
  matchSong,
  normaliseTitle,
  pcoErrorCode,
  pcoLyricsToZamar,
  pcoSequenceToArrangement,
  planListName
} from '../src/shared/v2/pco'
import { formatReference, parseReference } from '../src/shared/reference'
import { buildSongSlides } from '../src/shared/song'

const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/pco/services.json'), 'utf8')) as Record<string, unknown>

/** A fake Planning Center: answers from the fixtures, records requests, can fail on cue. */
function fakeFetch(opts: { fail?: (url: string, n: number) => { status: number; retryAfter?: string } | null } = {}) {
  const calls: { url: string; auth: string }[] = []
  const fetcher: PcoFetch = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization })
    const failed = opts.fail?.(url, calls.length)
    if (failed) return { status: failed.status, headers: { get: (n: string) => (n.toLowerCase() === 'retry-after' ? (failed.retryAfter ?? null) : null) }, json: async () => ({ errors: [] }) }
    const u = new URL(url)
    const body = FIXTURES[u.pathname + u.search] ?? FIXTURES[u.pathname]
    return { status: body ? 200 : 404, headers: { get: () => null }, json: async () => body }
  }
  return { fetcher, calls }
}

const noSleep = async () => undefined
const auth = { appId: 'app123', secret: 's3cret' }

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

const bible: PcoBible = {
  id: 'web',
  name: 'WEB',
  parse: (s) => parseReference(s),
  label: (r) => formatReference(r)
}

describe('Planning Center words', () => {
  it('turns capital section labels, chords, notes and breaks into Zamar song text', () => {
    const text = pcoLyricsToZamar('{Gently}\nVERSE 1\n[C]Silent night, [G]holy night\nG  C  D\nAll is calm\n\nCHORUS\nSleep in heavenly peace\nCOLUMN_BREAK\nVERSE 2\n<b>Shepherds</b> quake\n{{ Capo 2 }}\nPAGE_BREAK')
    expect(text).toBe('[Verse 1]\nSilent night, holy night\nAll is calm\n\n[Chorus]\nSleep in heavenly peace\n\n[Verse 2]\nShepherds quake')
  })
  it('keeps lyric lines that merely start with a section word', () => {
    expect(pcoLyricsToZamar('VERSE 1\nVerse by verse I learn')).toBe('[Verse 1]\nVerse by verse I learn')
  })
  it('reads the sequence in long and short forms', () => {
    const lyrics = '[Verse 1]\na\n\n[Chorus]\nb\n\n[Verse 2]\nc\n\n[Bridge]\nd'
    expect(pcoSequenceToArrangement(['Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge'], lyrics)).toBe('V1 C V2 C B')
    expect(pcoSequenceToArrangement(['V1', 'C', 'V2', 'C', 'B', 'Tag'], lyrics)).toBe('V1 C V2 C B')
    expect(pcoSequenceToArrangement([], lyrics)).toBe('')
  })
  it('names the list after the plan day and title', () => {
    expect(planListName({ title: 'Morning Service', sortDate: '2026-12-27T10:30:00Z', dates: 'December 27, 2026' }, 'X')).toBe('Sunday 27 Dec – Morning Service')
    expect(planListName({ title: '', sortDate: '2027-01-03T23:30:00Z', dates: '' }, 'Evening Service')).toBe('Sunday 3 Jan – Evening Service')
  })
})

describe('matching songs', () => {
  const lib = [
    { id: 1, title: 'Amazing Grace', author: 'John Newton', ccli: '22025' },
    { id: 2, title: 'Holy, Holy, Holy', author: 'Reginald Heber', ccli: '' },
    { id: 3, title: 'Holy Holy Holy', author: 'Someone Else', ccli: '' },
    { id: 4, title: 'Amazing Grace (My Chains Are Gone)', author: 'Chris Tomlin', ccli: '4768151' }
  ]
  it('uses the CCLI number first', () => {
    expect(matchSong(lib, { title: 'Totally different', author: '', ccli: '04768151' })).toEqual({ song: lib[3], by: 'ccli' })
  })
  it('then the title, ignoring punctuation and case, with the author breaking ties', () => {
    expect(matchSong(lib, { title: 'HOLY HOLY HOLY', author: 'Reginald Heber', ccli: '' })?.song.id).toBe(2)
    expect(matchSong(lib, { title: 'Holy, holy, holy!', author: 'Someone Else', ccli: '' })?.song.id).toBe(3)
    expect(matchSong(lib, { title: 'Nothing like it', author: '', ccli: '1' })).toBeNull()
    expect(normaliseTitle('The Lord’s Prayer (Live)')).toBe('lords prayer')
  })
})

describe('Bible references in plan items', () => {
  it('finds references in titles and notes', () => {
    expect(findBibleRefs('Scripture: Luke 2:1-14; Psalm 23').map((r) => r.text)).toEqual(['Luke 2:1-14', 'Psalm 23'])
    expect(findBibleRefs('Sermon: 1 Cor 13:4-7').map((r) => r.ref.book)).toEqual(['1CO'])
  })
  it('does not mistake ordinary words for books', () => {
    expect(findBibleRefs('Song 3 and Act 2, Welcome 5, Hymn 12')).toEqual([])
    expect(findBibleRefs('Mark 2 people for coffee')).toHaveLength(1) // full book name: accepted, and shown in the preview to untick
  })
})

describe('Planning Center client', () => {
  it('sends the token, follows pages and reads songs and arrangements', async () => {
    const f = fakeFetch()
    const c = new PcoClient(f.fetcher, auth, noSleep)
    expect(await c.organization()).toBe('Grace Community Church')
    expect((await c.serviceTypes()).map((t) => t.name)).toEqual(['Morning Service', 'Evening Service'])
    const plans = await c.plans('101')
    expect(plans[0]).toMatchObject({ id: '9001', title: 'Christmas Sunday', past: false })
    const items = await c.planItems('101', '9001')
    expect(items).toHaveLength(10)
    expect(f.calls.some((x) => x.url.includes('offset=6'))).toBe(true)
    expect(f.calls[0].auth).toBe('Basic ' + Buffer.from('app123:s3cret').toString('base64'))
    const joy = items.find((i) => i.title === 'Joy To The World')!
    expect(joy.song).toMatchObject({ author: 'Isaac Watts', ccli: '29143' })
    expect(joy.arrangement).toBe('V1 V2 V3')
    const silent = items.find((i) => i.title === 'Silent Night')!
    expect(silent.lyrics.startsWith('[Verse 1]\nSilent night, holy night')).toBe(true)
    expect(silent.arrangement).toBe('V1 C V2 C')
  })
  it('waits and retries when rate limited, honouring Retry-After', async () => {
    const waits: number[] = []
    const f = fakeFetch({ fail: (_u, n) => (n === 1 ? { status: 429, retryAfter: '3' } : null) })
    const c = new PcoClient(f.fetcher, auth, async (ms) => void waits.push(ms))
    expect(await c.organization()).toBe('Grace Community Church')
    expect(waits).toEqual([3000])
  })
  it('turns failures into plain error codes', async () => {
    const codes = async (status: number) => {
      const c = new PcoClient(fakeFetch({ fail: () => ({ status }) }).fetcher, auth, noSleep)
      return c.organization().catch((e) => pcoErrorCode(e))
    }
    expect(await codes(401)).toBe('auth')
    expect(await codes(403)).toBe('forbidden')
    expect(await codes(429)).toBe('rate')
    expect(await codes(503)).toBe('server')
    const offline = new PcoClient(async () => Promise.reject(new Error('ENOTFOUND')), auth, noSleep)
    expect(await offline.organization().catch((e) => pcoErrorCode(e))).toBe('offline')
  })
  it('refuses to follow a next link to another site', async () => {
    const c = new PcoClient(fakeFetch().fetcher, auth, noSleep)
    await expect(c.get('https://evil.example.com/steal')).rejects.toThrow('pco:bad')
  })
})

describe('bringing in a plan', () => {
  async function setup() {
    const d = db()
    const fount = saveSong(d, { ...base, title: 'Come Thou Fount', ccli: '108389', lyrics: '[Verse 1]\nCome Thou fount' })
    const faithful = saveSong(d, { ...base, title: 'O Come All Ye Faithful', author: 'Wade', lyrics: '[Verse 1]\nO come' })
    const c = new PcoClient(fakeFetch().fetcher, auth, noSleep)
    const plan = (await c.plans('101'))[0]
    const items = await c.planItems('101', '9001')
    return { d, fount, faithful, plan, items }
  }

  it('previews what will happen to each item', async () => {
    const { d, fount, faithful, plan, items } = await setup()
    const p = buildPreview({ id: 'p1', db: d, plan, serviceTypeName: 'Morning Service', items, bible, previousServiceId: null })
    expect(p.listName).toBe('Sunday 27 Dec – Christmas Sunday')
    expect(p.date).toBe('2026-12-27')
    const what = Object.fromEntries(p.items.map((i) => [i.title, i.action]))
    expect(what).toEqual({
      Gathering: 'skip',
      'Come Thou Fount': 'song-match',
      'O Come All Ye Faithful': 'song-match',
      'Joy To The World': 'song-new',
      'Scripture Reading': 'bible',
      Announcements: 'text',
      'Christmas Countdown Video': 'skip',
      'Light Has Come': 'song-nowords',
      'Sermon: Isaiah 9:6-7 – Wonderful Counselor': 'bible',
      'Silent Night': 'song-new'
    })
    expect(p.items[1]).toMatchObject({ songId: fount.id, matchedBy: 'ccli' })
    expect(p.items[2]).toMatchObject({ songId: faithful.id, matchedBy: 'title' })
    expect(p.items[0].skip).toBe('header')
    expect(p.items[6].skip).toBe('media')
    expect(p.items[4].verses?.[0].label).toBe('Luke 2:1–14')
    expect(p.items.filter((i) => i.chosen)).toHaveLength(8)
    // No Bible on this computer: readings are listed but left out.
    const noBible = buildPreview({ id: 'p2', db: d, plan, serviceTypeName: '', items, bible: null, previousServiceId: null })
    expect(noBible.items[4]).toMatchObject({ action: 'skip', skip: 'nobible' })
  })

  it('makes the list, creates missing songs with their credits, and updates it the second time', async () => {
    const { d, plan, items } = await setup()
    const p = buildPreview({ id: 'p1', db: d, plan, serviceTypeName: 'Morning Service', items, bible, previousServiceId: null })
    const chosen = p.items.filter((i) => i.chosen).map((i) => i.key)
    const r = commitPreview(d, p, items, chosen)
    expect(r).toMatchObject({ name: 'Sunday 27 Dec – Christmas Sunday', newSongs: 3, needWords: ['Light Has Come'], replaced: false })
    const list = serviceItems(d, r.serviceId)
    expect(list.map((i) => i.title)).toEqual([
      'Come Thou Fount',
      'O Come All Ye Faithful',
      'Joy To The World',
      'Luke 2:1–14',
      'Announcements',
      'Light Has Come',
      'Isaiah 9:6–7',
      'Silent Night'
    ])
    expect(listServices(d).find((s) => s.id === r.serviceId)?.date).toBe('2026-12-27')
    const joyRef = list[2].ref
    const joy = joyRef.kind === 'song' ? getSong(d, joyRef.songId)! : null
    expect(joy).toMatchObject({ author: 'Isaac Watts', copyright: 'Public Domain', ccli: '29143', arrangement: 'V1 V2 V3' })
    expect(buildSongSlides(joy!.lyrics, joy!.arrangement, 2).length).toBeGreaterThan(3)
    expect(list[4].ref).toMatchObject({ kind: 'text', title: 'Announcements', slides: ['Announcements\nCarol service next week'] })
    expect(list[3].ref).toMatchObject({ kind: 'bible', bibleId: 'web', ref: { book: 'LUK', chapter: 2, verseStart: 1, verseEnd: 14 } })
    // New songs are one batch that Undo can remove.
    const batch = d.prepare("SELECT label, count FROM import_batches WHERE kind = 'songs'").get() as { label: string; count: number }
    expect(batch).toEqual({ label: 'Planning Center: Sunday 27 Dec – Christmas Sunday', count: 3 })

    // Again: same list, no new copies of songs.
    const songsBefore = (d.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }).n
    const again = buildPreview({ id: 'p3', db: d, plan, serviceTypeName: 'Morning Service', items, bible, previousServiceId: r.serviceId })
    expect(again.replaces).toEqual({ id: r.serviceId, name: 'Sunday 27 Dec – Christmas Sunday' })
    expect(again.items.filter((i) => i.action === 'song-new' || i.action === 'song-nowords')).toHaveLength(0)
    const r2 = commitPreview(d, again, items, again.items.filter((i) => i.chosen && i.title !== 'Silent Night').map((i) => i.key))
    expect(r2).toMatchObject({ serviceId: r.serviceId, replaced: true, newSongs: 0 })
    expect(serviceItems(d, r.serviceId)).toHaveLength(7)
    expect((d.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }).n).toBe(songsBefore)
    expect(listServices(d).filter((s) => s.name.startsWith('Sunday 27 Dec'))).toHaveLength(1)
  })
})
