import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { zipSync, type Zippable } from 'fflate'
import { migrate } from '../src/main/migrations'
import { getSong, saveSong, searchSongs } from '../src/main/songs'
import { listMedia } from '../src/main/media'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { AddonStore, downloadAddon } from '../src/main/later/addons-store'
import {
  AddonError,
  applyLook,
  checkListing,
  compareVersions,
  formatSize,
  MAX_ADDON_BYTES,
  parseManifest,
  readAddonError,
  readCatalogue,
  safeEntryName,
  type AddonRecord,
  type CatalogueEntry
} from '../src/shared/later/addons-manifest'
import { DEFAULT_THEME } from '../src/shared/types'
import { ADDONS_HELP, ADDONS_WORDS } from '../src/shared/later/addons'
import { HELP_TOPICS } from '../src/shared/help'
import { blockedWhenLocked } from '../src/shared/safety'

const dirs: string[] = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-addons-'))
  dirs.push(d)
  return d
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true })
})

const enc = (s: string) => new TextEncoder().encode(s)
const code = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    return e instanceof AddonError ? e.code : 'other:' + String(e)
  }
  return 'ok'
}

const MANIFEST = {
  zamarAddon: 1,
  id: 'org.test.pack',
  name: 'Test pack',
  version: '1.0.0',
  author: 'Grace Church',
  description: 'Things for testing',
  minZamar: '1.0.0',
  licence: 'CC0',
  contents: { looks: [{ name: 'Plain', look: { color: '#ffffff', background: '#000000' } }] }
}
const manifest = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...MANIFEST, ...patch })

describe('add-on manifest', () => {
  it('accepts a good one and tidies it', () => {
    const m = parseManifest(manifest({ homepage: 'https://example.org' }), '1.0.0')
    expect(m.id).toBe('org.test.pack')
    expect(m.contents.looks[0].look).toEqual({ color: '#FFFFFF', background: '#000000' })
    expect(m.contents.songs).toEqual([])
    expect(m.homepage).toBe('https://example.org')
  })

  it('refuses many kinds of mistake', () => {
    const v = '1.0.0'
    expect(code(() => parseManifest('not json', v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ zamarAddon: undefined }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ zamarAddon: 2 }), v))).toBe('newerZamar')
    expect(code(() => parseManifest(manifest({ id: 'Bad Id' }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ id: 'noDots' }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ name: '' }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ version: '1.0' }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ author: undefined }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ licence: undefined }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ homepage: 'http://insecure.example' }), v))).toBe('badManifest')
    expect(code(() => parseManifest(manifest({ minZamar: '2.0.0' }), v))).toBe('newerZamar')
    expect(code(() => parseManifest(manifest({ contents: {} }), v))).toBe('empty')
    expect(code(() => parseManifest(manifest({ contents: { looks: 'x' } }), v))).toBe('badManifest')
  })

  it('accepts "license" spelt the American way', () => {
    expect(parseManifest(manifest({ licence: undefined, license: 'MIT' }), '1.0.0').licence).toBe('MIT')
  })

  it('checks looks so nothing in them can reach the internet or break the screen', () => {
    const look = (l: Record<string, unknown>) => manifest({ contents: { looks: [{ name: 'L', look: l }] } })
    expect(code(() => parseManifest(look({ fontFamily: 'Arial; background:url(http://x)' }), '1.0.0'))).toBe('badManifest')
    expect(code(() => parseManifest(look({ color: 'red' }), '1.0.0'))).toBe('badManifest')
    expect(code(() => parseManifest(look({ maxFontSize: 9000 }), '1.0.0'))).toBe('badManifest')
    expect(code(() => parseManifest(look({ backgroundImage: '../../etc/passwd.png' }), '1.0.0'))).toBe('badManifest')
    expect(code(() => parseManifest(look({ backgroundImage: 'pics/a.svg' }), '1.0.0'))).toBe('badManifest')
    const ok = parseManifest(look({ fontFamily: '"Noto Sans", Arial', maxFontSize: 90, align: 'left', backgroundImage: 'pics/a.jpg', unknown: 1 }), '1.0.0')
    expect(ok.contents.looks[0].look).toEqual({ fontFamily: '"Noto Sans", Arial', maxFontSize: 90, align: 'left', backgroundImage: 'pics/a.jpg' })
  })

  it('checks each kind of content has the right kind of file', () => {
    const c = (contents: Record<string, unknown>) => manifest({ contents })
    expect(code(() => parseManifest(c({ songs: [{ file: 'songs/run.exe' }] }), '1.0.0'))).toBe('badType')
    expect(code(() => parseManifest(c({ backgrounds: [{ file: 'bg/page.html' }] }), '1.0.0'))).toBe('badType')
    expect(code(() => parseManifest(c({ bibles: [{ file: 'b/x.png' }] }), '1.0.0'))).toBe('badType')
    expect(code(() => parseManifest(c({ songs: [{ file: '../x.json' }] }), '1.0.0'))).toBe('badManifest')
    expect(code(() => parseManifest(c({ backgrounds: [{ file: 'bg/a.mp4' }] }), '1.0.0'))).toBe('ok')
  })

  it('knows a safe file name from a zip-slip one', () => {
    for (const bad of ['../evil.png', 'a/../../evil.png', '/etc/x.png', 'C:/x.png', 'a\\..\\x.png', 'a//b.png', './a.png', 'a\u0000.png', ''])
      expect(safeEntryName(bad), bad).toBe(false)
    for (const good of ['a.png', 'backgrounds/sunrise.png', 'songs/Amazing Grace.xml']) expect(safeEntryName(good), good).toBe(true)
  })

  it('checks the list of files before unpacking anything', () => {
    const f = (name: string, size = 10, compressedSize = 10) => ({ name, size, compressedSize })
    expect(checkListing([f('addon.json'), f('a.png'), f('dir/')]).map((x) => x.name)).toEqual(['addon.json', 'a.png'])
    expect(code(() => checkListing([f('../../evil.png')]))).toBe('badPath')
    expect(code(() => checkListing([f('ok.png'), f('OK.png')]))).toBe('badPath')
    expect(code(() => checkListing([f('script.js')]))).toBe('badType')
    expect(code(() => checkListing([f('setup.exe')]))).toBe('badType')
    expect(code(() => checkListing([f('page.html')]))).toBe('badType')
    expect(code(() => checkListing([f('pic.svg')]))).toBe('badType')
    expect(code(() => checkListing([f('huge.mp4', MAX_ADDON_BYTES + 1, MAX_ADDON_BYTES + 1)]))).toBe('tooBig')
    expect(code(() => checkListing([f('a.mp4', 300 * 1024 * 1024, 300 * 1024 * 1024), f('b.mp4', 300 * 1024 * 1024, 300 * 1024 * 1024)]))).toBe('tooBig')
    // A tiny file that unpacks to something enormous.
    expect(code(() => checkListing([f('bomb.txt', 400 * 1024 * 1024, 1000)]))).toBe('tooBig')
    expect(code(() => checkListing(Array.from({ length: 1001 }, (_, i) => f(`p${i}.png`))))).toBe('tooManyFiles')
    // Mac zips carry hidden extras: ignored, not refused.
    expect(checkListing([f('__MACOSX/._a.png'), f('a.png'), f('.DS_Store')]).map((x) => x.name)).toEqual(['a.png'])
  })

  it('compares versions like semver', () => {
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1)
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0)
    expect(compareVersions('2.0.0-beta', '2.0.0')).toBe(-1)
    expect(compareVersions('3.0.1', '3.0.0')).toBe(1)
  })

  it('reads the error code back out of an error message', () => {
    const e = new Error(`Error invoking remote method 'addons:importConfirm': ${new AddonError('missingFile', 'a/b.png').message}`)
    expect(readAddonError(e)).toEqual({ code: 'missingFile', detail: 'a/b.png' })
    expect(readAddonError(new Error('something else'))).toBeNull()
  })

  it('puts a look on top of the current settings', () => {
    const withPic = { ...DEFAULT_THEME, backgroundImage: 'old.jpg', backgroundVideo: 'old.mp4' }
    expect(applyLook(withPic, { background: '#000000' })).toMatchObject({ background: '#000000', backgroundImage: null, backgroundVideo: null })
    expect(applyLook(withPic, { backgroundImage: 'new.png' })).toMatchObject({ backgroundImage: 'new.png', backgroundVideo: null })
    expect(applyLook(DEFAULT_THEME, { color: '#FFE066' })).toEqual({ ...DEFAULT_THEME, color: '#FFE066' })
  })

  it('formats sizes', () => {
    expect(formatSize(85595)).toBe('84 KB')
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatSize(120 * 1024 * 1024)).toBe('120 MB')
  })

  it('the Sunday lock stops adding, changing and removing, but not looking', () => {
    for (const ch of ['addons:pickFile', 'addons:importConfirm', 'addons:importOnline', 'addons:setOn', 'addons:remove']) expect(blockedWhenLocked(ch), ch).toBe(true)
    for (const ch of ['addons:list', 'addons:looks', 'addons:catalogue', 'addons:inspect', 'addons:cancel', 'addons:pending']) expect(blockedWhenLocked(ch), ch).toBe(false)
  })

  it('has its words and a help page', () => {
    expect(ADDONS_HELP.length).toBeGreaterThan(0)
    expect(HELP_TOPICS.some((h) => h.id === 'addons')).toBe(true)
    for (const k of ['addons.title', 'addons.err.badPath', 'addons.looks.title']) expect(Object.keys(ADDONS_WORDS)).toContain(k)
  })
})

// ---------------------------------------------------------------- the online list

describe('add-on catalogue', () => {
  const sha = 'a'.repeat(64)
  const good = { id: 'org.x.looks', name: 'Looks', description: 'Nice', author: 'Me', version: '1.2.0', size: 1000, url: 'looks.zamaraddon', sha256: sha }

  it('reads entries and resolves file names against the list address', () => {
    const list = readCatalogue(JSON.stringify({ zamarAddons: 1, addons: [good, { ...good, id: 'org.x.abs', name: 'Abs', url: 'https://cdn.example.org/a.zamaraddon', counts: { looks: 3, songs: 0 } }] }), 'https://raw.example.org/addons/')
    expect(list.map((e) => e.url)).toEqual(['https://cdn.example.org/a.zamaraddon', 'https://raw.example.org/addons/looks.zamaraddon'])
    expect(list[0].counts).toEqual({ looks: 3 })
  })

  it('leaves out entries that are not right, rather than failing the whole list', () => {
    const bad = [
      { ...good, sha256: 'xyz' },
      { ...good, url: 'http://insecure.example/a.zamaraddon' },
      { ...good, version: 'one' },
      { ...good, id: 'BAD' },
      { ...good, size: 0 },
      { ...good, size: MAX_ADDON_BYTES * 2 },
      { ...good, name: undefined }
    ]
    expect(readCatalogue(JSON.stringify({ addons: [...bad, good] }), 'https://raw.example.org/')).toHaveLength(1)
    expect(readCatalogue('not json')).toEqual([])
    expect(readCatalogue('{"addons": 3}')).toEqual([])
  })

  it('downloads, checks the fingerprint, and refuses a mismatch', async () => {
    const dir = tmp()
    const bytes = enc('pretend add-on bytes')
    const right = createHash('sha256').update(bytes).digest('hex')
    const entry: CatalogueEntry = { ...good, sha256: right, size: bytes.length, url: 'https://x.example/a.zamaraddon' }
    const fetch = async () => new Response(bytes)
    const file = await downloadAddon(fetch, entry, dir)
    expect(fs.readFileSync(file).toString()).toBe('pretend add-on bytes')

    await expect(downloadAddon(fetch, { ...entry, sha256: 'b'.repeat(64) }, dir)).rejects.toMatchObject({ code: 'checksum' })
    // Bigger than the list says: stopped and thrown away.
    await expect(downloadAddon(fetch, { ...entry, size: 4 }, dir)).rejects.toMatchObject({ code: 'checksum' })
    await expect(downloadAddon(async () => new Response('nope', { status: 404 }), entry, dir)).rejects.toMatchObject({ code: 'offline' })
    await expect(
      downloadAddon(
        async () => {
          throw new Error('no network')
        },
        entry,
        dir
      )
    ).rejects.toMatchObject({ code: 'offline' })
    // Only the good download is left on disk.
    expect(fs.readdirSync(dir)).toEqual([path.basename(file)])
  })

  it('ships an example add-on whose fingerprint matches the list', () => {
    const root = path.join(__dirname, '..', 'addons')
    const index = readCatalogue(fs.readFileSync(path.join(root, 'index.json'), 'utf8'))
    const example = index.find((e) => e.id === 'org.zamar.example-looks')!
    expect(example).toBeTruthy()
    const bytes = fs.readFileSync(path.join(root, 'example-looks.zamaraddon'))
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(example.sha256)
    expect(bytes.length).toBe(example.size)
  })
})

// ---------------------------------------------------------------- adding, turning off, removing

const PNG = fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.png'))
const LANGUAGE = JSON.stringify({ zamarLanguage: 1, code: 'cy', name: 'Cymraeg', words: { done: { pro: 'Wedi gorffen', simple: 'Wedi gorffen' } } })
const OPENLYRICS = `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8">
  <properties><titles><title>Be Thou My Vision</title></titles><authors><author>Traditional</author></authors></properties>
  <lyrics><verse name="v1"><lines>Be Thou my vision, O Lord of my heart<br/>Naught be all else to me, save that Thou art</lines></verse></lyrics>
</song>`

function bibleFile(dir: string): Uint8Array {
  const f = path.join(dir, 'tiny.zbible')
  writeBibleFile(f, {
    meta: { name: 'Tiny Test Bible', abbreviation: 'TTB', language: 'en', copyright: 'Public domain' },
    books: [{ code: 'JHN', name: 'John', verses: [{ chapter: 3, verse: 16, text: 'For God so loved the world.' }] }]
  })
  return new Uint8Array(fs.readFileSync(f))
}

interface Lib {
  db: DatabaseSync
  root: string
  store: AddonStore
  records: AddonRecord[]
  biblesChanged: number
  bibles: BibleStore
}

function library(): Lib {
  const root = tmp()
  const db = new DatabaseSync(':memory:')
  migrate(db)
  for (const d of ['media', 'bibles', 'languages']) fs.mkdirSync(path.join(root, d))
  const lib = { db, root, records: [] as AddonRecord[], biblesChanged: 0 } as Lib
  lib.bibles = new BibleStore(null, path.join(root, 'bibles'))
  lib.store = new AddonStore({
    db,
    dir: path.join(root, 'addons'),
    mediaDir: path.join(root, 'media'),
    biblesDir: path.join(root, 'bibles'),
    languagesDir: path.join(root, 'languages'),
    zamarVersion: '1.0.0',
    load: () => JSON.parse(JSON.stringify(lib.records)),
    save: (r) => {
      lib.records = JSON.parse(JSON.stringify(r))
    },
    biblesChanged: () => {
      lib.biblesChanged++
      lib.bibles.refresh()
    }
  })
  return lib
}

function writeAddon(dir: string, name: string, m: Record<string, unknown>, files: Record<string, Uint8Array | string>): string {
  const z: Zippable = { 'addon.json': enc(JSON.stringify(m)) }
  for (const [k, v] of Object.entries(files)) z[k] = typeof v === 'string' ? enc(v) : v
  const file = path.join(dir, name)
  fs.writeFileSync(file, zipSync(z))
  return file
}

function fullAddon(dir: string, version = '1.0.0', extra: Record<string, unknown> = {}): string {
  const songs = [
    { title: 'Amazing Grace', author: 'John Newton', lyrics: '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me' },
    { title: 'It Is Well', lyrics: '[Verse 1]\nWhen peace like a river attendeth my way' }
  ]
  return writeAddon(
    dir,
    `full-${version}.zamaraddon`,
    {
      ...MANIFEST,
      version,
      contents: {
        looks: [
          { name: 'Picture look', look: { color: '#FFFFFF', backgroundImage: 'bg/a.png', backgroundDim: 20 } },
          { name: 'Plain look', look: { background: '#000000' } }
        ],
        backgrounds: [{ file: 'bg/a.png', name: 'Sky', credit: 'Photo: Sam' }],
        countdowns: [{ file: 'countdowns/five.mp4', name: 'Five minutes' }],
        songs: [{ file: 'songs/hymns.json' }, { file: 'songs/vision.xml' }],
        bibles: [{ file: 'bibles/tiny.zbible' }],
        languages: [{ file: 'languages/cy.json' }]
      },
      ...extra
    },
    {
      'bg/a.png': new Uint8Array(PNG),
      'countdowns/five.mp4': enc('pretend video ' + version),
      'songs/hymns.json': JSON.stringify(songs),
      'songs/vision.xml': OPENLYRICS,
      'bibles/tiny.zbible': bibleFile(dir),
      'languages/cy.json': LANGUAGE,
      'README.md': '# read me'
    }
  )
}

describe('add-on store', () => {
  it('shows what an add-on holds before adding, then adds all of it', () => {
    const lib = library()
    const file = fullAddon(tmp())
    const p = lib.store.inspect(file)
    expect(p.manifest.name).toBe('Test pack')
    expect(p.counts).toEqual({ looks: 2, backgrounds: 1, countdowns: 1, songs: 2, bibles: 1, languages: 1 })
    expect(p.replaces).toBeUndefined()
    // Nothing changed yet.
    expect(searchSongs(lib.db, '')).toEqual([])
    expect(lib.records).toEqual([])

    const res = lib.store.install(p.token)
    expect(res.summary.counts).toEqual({ looks: 2, backgrounds: 1, countdowns: 1, songs: 3, bibles: 1, languages: 1 })
    expect(searchSongs(lib.db, '').map((s) => s.title)).toEqual(['Amazing Grace', 'Be Thou My Vision', 'It Is Well'])
    const media = listMedia(lib.db)
    expect(media.map((m) => [m.name, m.kind]).sort()).toEqual([
      ['Five minutes', 'video'],
      ['Sky', 'image']
    ])
    expect(media.find((m) => m.name === 'Sky')!.credit).toContain('Test pack')
    expect(lib.bibles.list().map((b) => b.name)).toEqual(['Tiny Test Bible'])
    expect(fs.existsSync(path.join(lib.root, 'languages', 'cy.json'))).toBe(true)
    const looks = lib.store.looks()
    expect(looks.map((l) => l.name)).toEqual(['Picture look', 'Plain look'])
    // The look's picture now lives in the media folder.
    expect(fs.existsSync(path.join(lib.root, 'media', looks[0].look.backgroundImage!))).toBe(true)
    // The same token cannot be used twice.
    expect(code(() => lib.store.install(p.token))).toBe('notAddon')
  })

  it('turning off hides everything it added; turning on brings it back', () => {
    const lib = library()
    lib.store.install(lib.store.inspect(fullAddon(tmp())).token)
    const before = searchSongs(lib.db, '')
    lib.store.setOn('org.test.pack', false)
    expect(searchSongs(lib.db, '')).toEqual([])
    expect(searchSongs(lib.db, 'grace')).toEqual([])
    expect(listMedia(lib.db)).toEqual([])
    expect(lib.bibles.list()).toEqual([])
    expect(fs.existsSync(path.join(lib.root, 'languages', 'cy.json'))).toBe(false)
    expect(lib.store.looks()).toEqual([])
    // Still there for a service that uses it.
    expect(getSong(lib.db, before[0].id)).not.toBeNull()
    expect(lib.store.list()[0].on).toBe(false)

    lib.store.setOn('org.test.pack', true)
    expect(searchSongs(lib.db, '')).toEqual(before)
    expect(listMedia(lib.db)).toHaveLength(2)
    expect(lib.bibles.list()).toHaveLength(1)
    expect(fs.existsSync(path.join(lib.root, 'languages', 'cy.json'))).toBe(true)
    expect(lib.store.looks()).toHaveLength(2)
  })

  it('remove takes out exactly what it added, but keeps a song the church changed', () => {
    const lib = library()
    const own = saveSong(lib.db, { title: 'Our Own Song', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2, lyrics: 'Words we wrote' })
    lib.store.install(lib.store.inspect(fullAddon(tmp())).token)
    const grace = searchSongs(lib.db, 'amazing')[0]
    const song = getSong(lib.db, grace.id)!
    saveSong(lib.db, { ...song, lyrics: song.lyrics + '\nOur extra line' })

    const res = lib.store.remove('org.test.pack')
    expect(res.keptSongs).toBe(1)
    expect(searchSongs(lib.db, '').map((s) => s.title)).toEqual(['Amazing Grace', 'Our Own Song'])
    expect(getSong(lib.db, own.id)).not.toBeNull()
    expect(listMedia(lib.db)).toEqual([])
    expect(lib.bibles.list()).toEqual([])
    expect(fs.existsSync(path.join(lib.root, 'languages', 'cy.json'))).toBe(false)
    expect(fs.existsSync(path.join(lib.root, 'addons', 'org.test.pack'))).toBe(false)
    expect(lib.store.list()).toEqual([])
    expect(lib.store.looks()).toEqual([])
  })

  it('remove works while turned off too', () => {
    const lib = library()
    lib.store.install(lib.store.inspect(fullAddon(tmp())).token)
    lib.store.setOn('org.test.pack', false)
    lib.store.remove('org.test.pack')
    expect(fs.readdirSync(path.join(lib.root, 'bibles'))).toEqual([])
    expect(lib.store.list()).toEqual([])
  })

  it('a newer version replaces the older one; an older one is refused', () => {
    const lib = library()
    const dir = tmp()
    lib.store.install(lib.store.inspect(fullAddon(dir, '1.0.0')).token)
    const v2 = writeAddon(dir, 'v2.zamaraddon', { ...MANIFEST, version: '1.1.0', contents: { songs: [{ file: 'songs/new.json' }] } }, { 'songs/new.json': JSON.stringify({ title: 'Brand New Hymn', lyrics: 'New words' }) })
    const p = lib.store.inspect(v2)
    expect(p.replaces).toBe('1.0.0')
    expect(p.older).toBeUndefined()
    const res = lib.store.install(p.token)
    expect(res.summary.version).toBe('1.1.0')
    expect(searchSongs(lib.db, '').map((s) => s.title)).toEqual(['Brand New Hymn'])
    expect(listMedia(lib.db)).toEqual([])
    expect(lib.bibles.list()).toEqual([])
    expect(lib.store.looks()).toEqual([])
    expect(lib.store.list()).toHaveLength(1)

    const old = lib.store.inspect(fullAddon(dir, '1.0.0'))
    expect(old.older).toBe(true)
    expect(code(() => lib.store.install(old.token))).toBe('older')
    expect(lib.store.list()[0].version).toBe('1.1.0')
  })

  it('does not add a song the church already has, or replace its own translation', () => {
    const lib = library()
    saveSong(lib.db, { title: 'Amazing Grace', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2, lyrics: '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me' })
    const mine = JSON.stringify({ zamarLanguage: 1, code: 'cy', name: 'Ein Cymraeg', words: {} })
    fs.writeFileSync(path.join(lib.root, 'languages', 'cy.json'), mine)
    const res = lib.store.install(lib.store.inspect(fullAddon(tmp())).token)
    expect(res.skippedSongs).toBe(1)
    expect(res.skippedLanguages).toBe(1)
    expect(searchSongs(lib.db, 'amazing')).toHaveLength(1)
    lib.store.remove('org.test.pack')
    // The church's own song and translation are still there.
    expect(searchSongs(lib.db, 'amazing')).toHaveLength(1)
    expect(fs.readFileSync(path.join(lib.root, 'languages', 'cy.json'), 'utf8')).toBe(mine)
  })

  it('a damaged part means nothing is added at all', () => {
    const lib = library()
    const file = writeAddon(
      tmp(),
      'broken.zamaraddon',
      { ...MANIFEST, contents: { backgrounds: [{ file: 'bg/a.png', name: 'Sky' }], songs: [{ file: 'songs/a.json' }], bibles: [{ file: 'bibles/b.xml' }] } },
      { 'bg/a.png': new Uint8Array(PNG), 'songs/a.json': JSON.stringify([{ title: 'Fine', lyrics: 'ok' }]), 'bibles/b.xml': '<not a bible/>' }
    )
    const p = lib.store.inspect(file)
    expect(code(() => lib.store.install(p.token))).toBe('badType')
    expect(searchSongs(lib.db, '')).toEqual([])
    expect(listMedia(lib.db)).toEqual([])
    expect(lib.store.list()).toEqual([])
    expect(fs.readdirSync(path.join(lib.root, 'addons'))).toEqual([])
  })

  it('refuses unsafe or wrong files when checking', () => {
    const lib = library()
    const dir = tmp()
    const notZip = path.join(dir, 'x.zamaraddon')
    fs.writeFileSync(notZip, 'hello')
    expect(code(() => lib.store.inspect(notZip))).toBe('notAddon')
    expect(code(() => lib.store.inspect(path.join(dir, 'missing.zamaraddon')))).toBe('notAddon')
    const noManifest = path.join(dir, 'n.zamaraddon')
    fs.writeFileSync(noManifest, zipSync({ 'a.png': new Uint8Array(PNG) }))
    expect(code(() => lib.store.inspect(noManifest))).toBe('notAddon')
    const slip = path.join(dir, 's.zamaraddon')
    fs.writeFileSync(slip, zipSync({ 'addon.json': enc(manifest()), '../../evil.png': new Uint8Array(PNG) }))
    expect(code(() => lib.store.inspect(slip))).toBe('badPath')
    const script = writeAddon(dir, 'j.zamaraddon', MANIFEST, { 'run.js': 'alert(1)' })
    expect(code(() => lib.store.inspect(script))).toBe('badType')
    const missing = writeAddon(dir, 'm.zamaraddon', { ...MANIFEST, contents: { backgrounds: [{ file: 'bg/gone.png' }] } }, {})
    expect(code(() => lib.store.inspect(missing))).toBe('missingFile')
    const tooNew = writeAddon(dir, 't.zamaraddon', { ...MANIFEST, minZamar: '9.0.0' }, {})
    expect(code(() => lib.store.inspect(tooNew))).toBe('newerZamar')
    // Nothing was unpacked anywhere.
    expect(fs.readdirSync(path.join(lib.root, 'addons'))).toEqual([])
  })

  it('cancelling a downloaded add-on throws the download away', () => {
    const lib = library()
    const file = fullAddon(tmp())
    const p = lib.store.inspect(file, true)
    lib.store.cancel(p.token)
    expect(fs.existsSync(file)).toBe(false)
  })

  it('adds the example add-on that ships with Zamar', () => {
    const lib = library()
    const p = lib.store.inspect(path.join(__dirname, '..', 'addons', 'example-looks.zamaraddon'))
    expect(p.counts.looks).toBe(3)
    expect(p.counts.backgrounds).toBe(2)
    lib.store.install(p.token)
    expect(lib.store.looks().map((l) => l.name)).toEqual(['Sunrise', 'Deep night', 'Quiet hills'])
    expect(listMedia(lib.db)).toHaveLength(2)
  })
})
