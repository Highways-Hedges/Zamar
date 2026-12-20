import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong } from '../src/main/songs'
import { addServiceItem, createService } from '../src/main/services'
import { BibleStore } from '../src/main/bibles'
import { LiveController } from '../src/main/live'
import { makeRemoteHost } from '../src/main/remote/host'
import { qrRows, RemoteManager } from '../src/main/remote/manager'
import { RemoteServer } from '../src/main/remote/server'
import { remotePage } from '../src/main/remote/page'
import { hostAllowed, isLocalAddress, localAddresses, parseCommand, type RemoteSettings, type RemoteView } from '../src/shared/remote'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../src/shared/types'
import { word } from '../src/shared/words'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-remote-'))
const PIN = '123456'
const KEY = 'k'.repeat(32)

function setup(logoFile: string | null = null) {
  const dir = tmp()
  const db = new DatabaseSync(':memory:')
  migrate(db)
  const song = saveSong(db, {
    title: 'Amazing Grace',
    author: '',
    copyright: '',
    ccli: '',
    tags: '',
    arrangement: '',
    linesPerSlide: 2,
    lyrics: '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\n[Verse 2]\nTwas grace that taught my heart to fear\nAnd grace my fears relieved'
  })
  const service = createService(db, 'Sunday')
  const items = addServiceItem(db, service.id, { kind: 'song', songId: song.id }, song.title)
  const live = new LiveController(path.join(dir, 'live.json'))
  const host = makeRemoteHost({
    db,
    bibles: new BibleStore(path.join(dir, 'none'), path.join(dir, 'none2')),
    live,
    theme: () => DEFAULT_THEME,
    logo: () => ({ ...DEFAULT_LOGO, file: logoFile }),
    t: (k, v) => word('simple', k, v),
    serviceId: () => service.id
  })
  return { db, live, host, song, items }
}

let server: RemoteServer | null = null
afterEach(async () => {
  await server?.stop()
  server = null
})

async function start(host = setup().host) {
  server = new RemoteServer(host, PIN, KEY)
  const port = await server.start(0, 1, '127.0.0.1')
  const base = `http://127.0.0.1:${port}`
  const call = (p: string, init: RequestInit = {}, key: string | null = KEY) =>
    fetch(base + p, { ...init, headers: { ...(key ? { 'X-Zamar-Key': key } : {}), ...(init.headers ?? {}) } })
  const cmd = (body: unknown, key: string | null = KEY) => call('/api/do', { method: 'POST', body: JSON.stringify(body) }, key)
  return { base, call, cmd }
}

describe('phone remote: who may connect', () => {
  it('knows local addresses', () => {
    for (const a of ['127.0.0.1', '192.168.1.20', '10.0.0.5', '172.16.4.4', '172.31.255.1', '169.254.3.3', '::1', '::ffff:192.168.0.9', 'fe80::1', 'fd12:3456::1']) {
      expect(isLocalAddress(a), a).toBe(true)
    }
    for (const a of ['8.8.8.8', '172.32.0.1', '192.169.1.1', '2001:4860::1', '::ffff:1.2.3.4', '', undefined]) expect(isLocalAddress(a), String(a)).toBe(false)
  })
  it('accepts only a plain address as the host name', () => {
    expect(hostAllowed('192.168.1.20:4810')).toBe(true)
    expect(hostAllowed('localhost:4810')).toBe(true)
    expect(hostAllowed('[::1]:4810')).toBe(true)
    expect(hostAllowed('evil.example.com:4810')).toBe(false)
    expect(hostAllowed('192.168.1.20.evil.example:4810')).toBe(false)
    expect(hostAllowed(undefined)).toBe(false)
  })
  it('lists the Wi-Fi address before virtual ones', () => {
    const list = localAddresses({
      lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
      'vEthernet (WSL)': [{ address: '172.20.0.1', family: 'IPv4', internal: false }],
      'Wi-Fi': [
        { address: 'fe80::1', family: 'IPv6', internal: false },
        { address: '192.168.1.20', family: 'IPv4', internal: false }
      ],
      public: [{ address: '8.8.4.4', family: 'IPv4', internal: false }]
    })
    expect(list).toEqual(['192.168.1.20', '172.20.0.1'])
  })
  it('refuses unknown commands and odd values', () => {
    expect(parseCommand({ do: 'next' })).toEqual({ do: 'next' })
    expect(parseCommand({ do: 'go', index: 2, extra: 1 })).toEqual({ do: 'go', index: 2 })
    expect(parseCommand({ do: 'go', index: -1 })).toBeNull()
    expect(parseCommand({ do: 'go', index: '2' })).toBeNull()
    expect(parseCommand({ do: 'black' })).toBeNull()
    expect(parseCommand({ do: 'quit' })).toBeNull()
    expect(parseCommand('next')).toBeNull()
  })
})

describe('phone remote: server', () => {
  it('serves the page to anyone local but nothing else without the key', async () => {
    const { call } = await start()
    const page = await call('/', {}, null)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(await page.text()).toContain('Zamar')
    expect((await call('/api/words', {}, null)).status).toBe(200)
    expect((await call('/api/view', {}, null)).status).toBe(401)
    expect((await call('/api/view', {}, 'wrong')).status).toBe(401)
    expect((await call('/api/do', { method: 'POST', body: '{"do":"next"}' }, null)).status).toBe(401)
    expect((await call('/api/find?q=grace', {}, null)).status).toBe(401)
    expect((await call('/api/events?k=wrong', {}, null)).status).toBe(401)
    expect((await call('/api/view')).status).toBe(200)
    expect((await call('/elsewhere')).status).toBe(404)
  })

  it('refuses a made-up host name', async () => {
    const { base } = await start()
    const port = new URL(base).port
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
  })

  it('gives the key for the right PIN and locks after too many wrong ones', async () => {
    const { call } = await start()
    const pair = (pin: string) => call('/api/pair', { method: 'POST', body: JSON.stringify({ pin }) }, null)
    const ok = await pair('123 456')
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { key: string }).key).toBe(KEY)
    for (let i = 0; i < 5; i++) expect((await pair('000000')).status).toBe(401)
    expect((await pair('000000')).status).toBe(429)
    // Even the right PIN waits once locked.
    expect((await pair(PIN)).status).toBe(429)
  })

  it('shows items, moves between slides and toggles the screen', async () => {
    const s = setup()
    const { cmd, call } = await start(s.host)
    let v = (await (await call('/api/view')).json()) as RemoteView
    expect(v.slides).toEqual([])
    expect(v.list).toEqual([{ id: s.items[0].id, title: 'Amazing Grace', kind: 'song' }])
    expect(v.listName).toBe('Sunday')
    expect(v.hasLogo).toBe(false)

    v = (await (await cmd({ do: 'showItem', id: s.items[0].id })).json()) as RemoteView
    expect(v.title).toBe('Amazing Grace')
    expect(v.slides.map((x) => x.label)).toEqual(['V1', 'V2'])
    expect(v.slides[0].text).toContain('Amazing grace')
    expect(v.serviceItemId).toBe(s.items[0].id)
    expect(s.live.state.item?.title).toBe('Amazing Grace')

    v = (await (await cmd({ do: 'next' })).json()) as RemoteView
    expect(v.index).toBe(1)
    v = (await (await cmd({ do: 'next' })).json()) as RemoteView
    expect(v.index).toBe(1)
    v = (await (await cmd({ do: 'go', index: 0 })).json()) as RemoteView
    expect(v.index).toBe(0)
    v = (await (await cmd({ do: 'clear', on: true })).json()) as RemoteView
    expect(v.clear).toBe(true)
    v = (await (await cmd({ do: 'black', on: true })).json()) as RemoteView
    expect(v.black).toBe(true)
    // No logo was added, so the logo screen stays off.
    v = (await (await cmd({ do: 'logo', on: true })).json()) as RemoteView
    expect(v.logo).toBe(false)
    expect((await cmd({ do: 'explode' })).status).toBe(400)
    expect((await cmd({ do: 'showItem', id: 99999 })).status).toBe(200)
    expect(s.live.state.item?.title).toBe('Amazing Grace')
    expect((await call('/api/do', { method: 'POST', body: 'x'.repeat(5000) })).status).toBe(400)
  })

  it('finds songs and shows one', async () => {
    const s = setup()
    const { cmd, call } = await start(s.host)
    const found = (await (await call('/api/find?q=wretch')).json()) as { songs: unknown[] }
    expect(found.songs).toEqual([{ id: s.song.id, title: 'Amazing Grace', line: 'That saved a wretch like me' }])
    await cmd({ do: 'showSong', id: s.song.id })
    expect(s.live.state.item?.title).toBe('Amazing Grace')
    expect(s.live.state.serviceItemId).toBeNull()
    await cmd({ do: 'showVerse', pick: '{"b":"nope","r":{"book":"JHN","chapter":3}}' })
    await cmd({ do: 'showVerse', pick: 'not json' })
    expect(s.live.state.item?.title).toBe('Amazing Grace')
  })

  it('streams every change to connected phones and signs them out on a new code', async () => {
    const s = setup()
    const { base } = await start(s.host)
    const counts: number[] = []
    ;(server as unknown as { host: { onPhones(n: number): void } }).host.onPhones = (n) => counts.push(n)
    const res = await fetch(`${base}/api/events?k=${KEY}`)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let text = ''
    const until = async (needle: string) => {
      while (!text.includes(needle)) {
        const { value, done } = await reader.read()
        if (done) throw new Error('stream ended before ' + needle)
        text += dec.decode(value)
      }
    }
    await until('event: view')
    expect(server!.phones).toBe(1)
    s.live.show({ ref: { kind: 'song', songId: 1 }, title: 'Pushed', subtitle: '', slides: [{ label: 'V1', content: { kind: 'song', text: 'hello' } }] }, 0, null)
    server!.push()
    await until('"title":"Pushed"')
    server!.pushWords()
    await until('event: words')
    server!.setCode('654321', 'n'.repeat(32))
    let ended = false
    while (!ended) ended = (await reader.read()).done
    expect(server!.phones).toBe(0)
    expect(counts).toContain(1)
    expect(counts.at(-1)).toBe(0)
    expect((await fetch(`${base}/api/events?k=${KEY}`)).status).toBe(401)
  })
})

describe('phone remote: page and settings', () => {
  it('has every word the phone page asks for, and no inline styles the page rules would block', () => {
    const page = remotePage('NONCE')
    const asked = new Set([...page.matchAll(/data-w="([\w.]+)"/g), ...page.matchAll(/\bw\('([\w.]+)'\)/g)].map((m) => m[1]))
    const words = setup().host.words()
    expect(asked.size).toBeGreaterThan(25)
    for (const k of asked) expect(words[k], k).toBeTruthy()
    for (const kind of ['song', 'bible', 'media', 'other']) expect(words[`phone.kind.${kind}`]).toBeTruthy()
    expect(page).not.toMatch(/\sstyle="/)
    expect(page).not.toMatch(/innerHTML/)
  })

  it('makes a square QR code', () => {
    const rows = qrRows('http://192.168.1.20:4810/#k=' + KEY)
    expect(rows.length).toBeGreaterThan(20)
    for (const r of rows) expect(r).toMatch(new RegExp(`^[01]{${rows.length}}$`))
  })

  it('remembers its settings, starts and stops, and makes new codes', async () => {
    let saved: Partial<RemoteSettings> = { port: 0 }
    const statuses: boolean[] = []
    const m = new RemoteManager({
      load: () => saved,
      save: (s) => (saved = { ...s }),
      host: setup().host,
      onStatus: (s) => statuses.push(s.running),
      interfaces: () => ({ wifi: [{ address: '192.168.1.20', family: 'IPv4', internal: false, netmask: '', mac: '', cidr: null }] })
    })
    let st = m.status()
    expect(st.on).toBe(false)
    expect(st.running).toBe(false)
    expect(st.links).toEqual([])
    expect(st.pin).toMatch(/^\d{6}$/)
    // Port 0 is not a real setting, so the usual port is used; pick a free one for the test.
    expect(st.port).toBe(4810)
    ;(m as unknown as { settings: RemoteSettings }).settings.port = 40000 + Math.floor(Math.random() * 20000)
    st = await m.setOn(true)
    expect(st.running).toBe(true)
    expect(st.problem).toBe('')
    expect(st.links[0].address).toBe(`http://192.168.1.20:${st.port}`)
    expect(saved.on).toBe(true)
    const pin = st.pin
    const token = saved.token
    st = m.newCode()
    expect(saved.token).not.toBe(token)
    expect(st.pin === pin && saved.token === token).toBe(false)
    st = await m.setOn(false)
    expect(st.running).toBe(false)
    expect(saved.on).toBe(false)
    expect(statuses).toEqual([true, true, false])
  })
})
