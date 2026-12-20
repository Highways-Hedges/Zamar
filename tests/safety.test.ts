import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong, searchSongs } from '../src/main/songs'
import { addMedia, storeBytes } from '../src/main/media'
import { getPresentation, savePresentation } from '../src/main/presentations'
import { addServiceItem, createService, listServices, serviceItems } from '../src/main/services'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { parseOsis } from '../src/main/importers/bibles'
import { buildItem } from '../src/main/items'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../src/shared/types'
import { fitParallel } from '../src/shared/bible'
import {
  blockedWhenLocked,
  clockText,
  COUNTDOWN_HOLD,
  nextClockTime,
  pruneOverlay,
  replaceSlideText,
  runChecks,
  safeMediaName,
  worstLevel,
  type CheckFacts
} from '../src/shared/safety'
import { SundayLock } from '../src/main/safety/lock'
import { OverlayController } from '../src/main/safety/overlay'
import { writeZip, ZipReader } from '../src/main/safety/zipfile'
import { openServiceFile, saveServiceFile, ServiceFileError } from '../src/main/safety/servicefile'
import { listLost, searchFolder } from '../src/main/safety/lost'
import { backupName, gatherFacts } from '../src/main/safety/check'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-safety-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

function bibles(dir: string, ...ids: string[]): BibleStore {
  const data = parseOsis(fs.readFileSync(path.join(__dirname, 'fixtures', 'osis.xml'), 'utf8'))
  for (const id of ids) writeBibleFile(path.join(dir, `${id}.zbible`), { ...data, meta: { ...data.meta, abbreviation: id.toUpperCase(), name: `Bible ${id}` } })
  return new BibleStore(dir, path.join(dir, 'none'))
}

describe('Sunday lock', () => {
  it('refuses changes but never running the service', () => {
    for (const c of ['songs:save', 'songs:remove', 'songs:restore', 'bibles:remove', 'services:removeItem', 'services:rename', 'settings:setTheme', 'settings:pickLogo', 'settings:clearBackground', 'media:update', 'media:crop', 'media:background', 'import:commit', 'import:undo', 'finder:setKeys', 'presentations:remove'])
      expect(blockedWhenLocked(c), c).toBe(true)
    for (const c of ['live:show', 'live:step', 'live:black', 'live:clear', 'songs:search', 'songs:get', 'bibles:query', 'items:build', 'services:add', 'services:move', 'services:items', 'displays:choose', 'displays:projector', 'settings:setMode', 'settings:theme', 'media:list', 'media:pick', 'finder:search', 'finder:save', 'safety:fixWords', 'safety:lock:unlock', 'app:version'])
      expect(blockedWhenLocked(c), c).toBe(false)
  })

  it('locks, remembers it, and unlocks only with the PIN', () => {
    const file = path.join(tmp(), 'sunday-lock.json')
    const lock = new SundayLock(file)
    expect(lock.state()).toEqual({ locked: false, hasPin: false, autoSunday: false })
    expect(lock.lock('12')).toEqual({ locked: true, hasPin: false, autoSunday: false })
    expect(lock.unlock().locked).toBe(false)
    expect(lock.lock('4821').hasPin).toBe(true)
    expect(fs.readFileSync(file, 'utf8')).not.toContain('4821')
    const again = new SundayLock(file)
    expect(again.locked).toBe(true)
    expect(again.unlock('0000').locked).toBe(true)
    expect(again.unlock('').locked).toBe(true)
    expect(again.setAutoSunday(true).autoSunday).toBe(false)
    expect(again.unlock('4821').locked).toBe(false)
    // A second PIN cannot be slipped in over the first.
    expect(again.lock('9999').locked).toBe(true)
    expect(again.unlock('9999').locked).toBe(true)
    expect(again.unlock('4821').locked).toBe(false)
    expect(again.clearPin('1111').hasPin).toBe(true)
    expect(again.clearPin('4821').hasPin).toBe(false)
  })

  it('turns itself on when Zamar starts on a Sunday, if asked to', () => {
    const file = path.join(tmp(), 'sunday-lock.json')
    new SundayLock(file).setAutoSunday(true)
    expect(new SundayLock(file, new Date(2026, 11, 19)).locked).toBe(false) // a Saturday
    expect(new SundayLock(file, new Date(2026, 11, 20)).locked).toBe(true) // a Sunday
  })

  it('starts unlocked when the lock file is deleted (the way out of a forgotten PIN)', () => {
    const file = path.join(tmp(), 'sunday-lock.json')
    new SundayLock(file).lock('123456')
    fs.rmSync(file)
    expect(new SundayLock(file).state()).toEqual({ locked: false, hasPin: false, autoSunday: false })
  })
})

describe('countdown, message and timer', () => {
  it('writes times the way a clock does', () => {
    expect(clockText(0)).toBe('0:00')
    expect(clockText(-500)).toBe('0:00')
    expect(clockText(59_001)).toBe('1:00')
    expect(clockText(75_000)).toBe('1:15')
    expect(clockText(3_723_000)).toBe('1:02:03')
  })

  it('finds the next time the clock shows hh:mm', () => {
    const now = new Date(2026, 11, 20, 10, 0, 0)
    expect(nextClockTime('10:30', now)).toBe(new Date(2026, 11, 20, 10, 30).getTime())
    expect(nextClockTime('9.15', now)).toBe(new Date(2026, 11, 21, 9, 15).getTime())
    expect(nextClockTime('25:00', now)).toBeNull()
    expect(nextClockTime('soon', now)).toBeNull()
  })

  it('drops what has run out and keeps the rest', () => {
    const o = { countdown: { endsAt: 1000, label: '', place: 'full' as const }, banner: { text: 'Hi', place: 'bottom' as const, until: 5000 }, timer: { startedAt: 0, length: 10 } }
    expect(pruneOverlay(o, 900)).toBe(o)
    expect(pruneOverlay(o, 1000 + COUNTDOWN_HOLD).countdown).toBeNull()
    expect(pruneOverlay(o, 1000 + COUNTDOWN_HOLD).banner).not.toBeNull()
    expect(pruneOverlay(o, 6000)).toEqual({ countdown: null, banner: null, timer: o.timer })
  })

  it('saves every change and comes back after a restart', () => {
    let saved: unknown = null
    let now = 1_000_000
    const a = new OverlayController(null, (o) => (saved = o), () => now)
    a.setCountdown({ endsAt: now + 60_000, label: 'Service starts in', place: 'corner' })
    a.setBanner({ text: '  Car AB 123 is blocking the gate  ', place: 'top', until: null })
    a.stop()
    expect(a.state.banner?.text).toBe('Car AB 123 is blocking the gate')
    now += 30_000
    const b = new OverlayController(JSON.parse(JSON.stringify(saved)), () => undefined, () => now)
    expect(b.state.countdown?.place).toBe('corner')
    b.stop()
    now += 60_000
    const c = new OverlayController(JSON.parse(JSON.stringify(saved)), () => undefined, () => now)
    expect(c.state.countdown).toBeNull()
    expect(c.state.banner?.place).toBe('top')
    c.stop()
    expect(new OverlayController({ banner: { text: '   ' }, countdown: { endsAt: 'x' } }, () => undefined).state).toEqual({ countdown: null, banner: null, timer: null })
  })
})

describe('fixing a word on screen', () => {
  const lyrics = '[Verse 1]\nAmazing grace how sweet the sond\nThat saved a wretch like me\n\n[Chorus]\nMy chains are gone\nI have been set free\n\n[Verse 2]\nMy chains are gone\nI have been set free'

  it('swaps the slide lines inside the song, everywhere they appear', () => {
    const fixed = replaceSlideText(lyrics, 'Amazing grace how sweet the sond\nThat saved a wretch like me', 'Amazing grace how sweet the sound\nThat saved a wretch like me')
    expect(fixed).toContain('sweet the sound')
    expect(fixed).toContain('[Chorus]')
    const both = replaceSlideText(lyrics, 'My chains are gone\nI have been set free', "My chains are gone\nI've been set free")!
    expect(both.match(/I've been set free/g)?.length).toBe(2)
    expect(both.startsWith('[Verse 1]')).toBe(true)
  })

  it('gives up when the lines are not in the song, or nothing is left', () => {
    expect(replaceSlideText(lyrics, 'Not in this song', 'x')).toBeNull()
    expect(replaceSlideText(lyrics, 'My chains are gone', '   ')).toBeNull()
  })
})

describe('two Bibles together', () => {
  const v = (verse: number, text: string) => ({ book: 'JHN', chapter: 3, verse, text })
  it('keeps whole verses together and pairs them by number', () => {
    const parts = fitParallel([v(16, 'a'.repeat(100)), v(17, 'b'.repeat(60)), v(18, 'c'.repeat(40))], [v(16, 'x'.repeat(100)), v(18, 'z'.repeat(40))], 260, 'John')
    expect(parts.map((p) => p.reference)).toEqual(['John 3:16', 'John 3:17–18'])
    expect(parts[0].parallel.map((c) => c.verse)).toEqual([16])
    expect(parts[1].parallel.map((c) => c.verse)).toEqual([18])
  })

  it('builds slides with the second Bible under the first', () => {
    const dir = tmp()
    const store = bibles(dir, 'aaa', 'bbb')
    const d = db()
    const ref = { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 }
    const one = buildItem(d, store, { kind: 'bible', bibleId: 'aaa', ref }, DEFAULT_THEME)!
    const two = buildItem(d, store, { kind: 'bible', bibleId: 'aaa', ref, parallelBibleId: 'bbb' }, DEFAULT_THEME)!
    expect(one.slides[0].content.kind === 'bible' && one.slides[0].content.parallel).toBeFalsy()
    expect(two.title).toContain('AAA + BBB')
    const c = two.slides[0].content
    expect(c.kind === 'bible' && c.parallel?.abbreviation).toBe('BBB')
    expect(c.kind === 'bible' && c.parallel?.chunks[0].verse).toBe(16)
    // A second Bible that is not there falls back to one Bible.
    const gone = buildItem(d, store, { kind: 'bible', bibleId: 'aaa', ref, parallelBibleId: 'nope' }, DEFAULT_THEME)!
    expect(gone.title).toBe(one.title)
    store.closeAll()
  })
})

describe('service file', () => {
  it('writes and reads back a zip with a large stored file', () => {
    const dir = tmp()
    const big = path.join(dir, 'big.bin')
    const bytes = Buffer.alloc(3 * 1024 * 1024 + 17, 7)
    bytes[5] = 99
    fs.writeFileSync(big, bytes)
    const zipPath = path.join(dir, 'out.zip')
    writeZip(zipPath, [
      { name: 'manifest.json', data: new TextEncoder().encode('{"hello":"world"}'.repeat(200)) },
      { name: 'media/big.bin', path: big }
    ])
    const zip = new ZipReader(zipPath)
    expect(zip.entries.map((e) => e.name)).toEqual(['manifest.json', 'media/big.bin'])
    expect(zip.read(zip.find('manifest.json')!).toString('utf8').startsWith('{"hello":"world"}')).toBe(true)
    const parts: Buffer[] = []
    zip.copy(zip.find('media/big.bin')!, (c) => parts.push(Buffer.from(c)))
    expect(Buffer.concat(parts).equals(bytes)).toBe(true)
    zip.close()
    expect(() => new ZipReader(big)).toThrow()
  })

  it("carries today's list, its songs, pictures and look to another computer", () => {
    // the first computer
    const a = { dir: tmp(), db: db() }
    const aMedia = path.join(a.dir, 'media')
    fs.mkdirSync(aMedia)
    const aBibles = bibles(a.dir, 'kjv', 'web')
    const song = saveSong(a.db, { ...base, title: 'Amazing Grace', lyrics: '[Verse 1]\nAmazing grace how sweet the sound' })
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const picFile = storeBytes(aMedia, pngBytes, 'png')
    const pic = addMedia(a.db, { file: picFile, kind: 'image', name: 'Sunrise', source: 'free', licence: 'CC0', credit: 'Photo: Jo', freeToUse: true })
    const bgFile = storeBytes(aMedia, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 9, 9]), 'png')
    const gone = addMedia(a.db, { file: 'f'.repeat(32) + '.jpg', kind: 'image', name: 'Lost one' })
    const svc = createService(a.db, 'Sunday morning')
    const ref = { book: 'JHN', chapter: 3, verseStart: 16 }
    addServiceItem(a.db, svc.id, { kind: 'song', songId: song.id }, 'Amazing Grace')
    addServiceItem(a.db, svc.id, { kind: 'bible', bibleId: 'kjv', ref, parallelBibleId: 'web' } as never, 'John 3:16')
    addServiceItem(a.db, svc.id, { kind: 'media', mediaId: pic.id }, 'Sunrise')
    addServiceItem(a.db, svc.id, { kind: 'song', songId: song.id }, 'Amazing Grace (again)')
    addServiceItem(a.db, svc.id, { kind: 'media', mediaId: gone.id }, 'Lost one')
    const file = path.join(a.dir, 'sunday.zamar')
    const packed = saveServiceFile(
      { db: a.db, bibles: aBibles, mediaDir: aMedia, appVersion: '0.6.0', theme: { ...DEFAULT_THEME, backgroundImage: bgFile, background: '#123456' }, logo: DEFAULT_LOGO },
      svc.id,
      file
    )
    expect(packed.skipped).toEqual(['Lost one'])
    expect(packed.manifest.songs.length).toBe(1)
    aBibles.closeAll()

    // the second computer: has the song already, and only one of the Bibles
    const b = { dir: tmp(), db: db() }
    const bMedia = path.join(b.dir, 'media')
    fs.mkdirSync(bMedia)
    const bBibles = bibles(b.dir, 'kjv')
    createService(b.db, 'Sunday morning')
    const r = openServiceFile({ db: b.db, bibles: bBibles, mediaDir: bMedia }, file)
    expect(r.name).toBe('Sunday morning (2)')
    expect(r).toMatchObject({ items: 4, songsAdded: 1, songsMatched: 0, mediaAdded: 1, biblesMissing: ['Bible web'], skipped: [] })
    const items = serviceItems(b.db, r.serviceId)
    expect(items.map((i) => i.ref.kind)).toEqual(['song', 'bible', 'media', 'song'])
    expect((items[1].ref as { parallelBibleId?: string }).parallelBibleId).toBeUndefined()
    expect(fs.readFileSync(path.join(bMedia, picFile)).equals(Buffer.from(pngBytes))).toBe(true)
    expect(r.look?.theme.background).toBe('#123456')
    expect(r.look?.theme.backgroundImage).toBe(bgFile)
    expect(fs.existsSync(path.join(bMedia, bgFile))).toBe(true)
    const built = buildItem(b.db, bBibles, items[2].ref, DEFAULT_THEME)!
    expect(built.slides[0].content).toMatchObject({ kind: 'image', file: picFile, credit: 'Photo: Jo' })

    // opening it again adds nothing twice
    const again = openServiceFile({ db: b.db, bibles: bBibles, mediaDir: bMedia }, file)
    expect(again).toMatchObject({ songsAdded: 0, songsMatched: 1, mediaAdded: 0, name: 'Sunday morning (3)' })
    expect(searchSongs(b.db, 'amazing').length).toBe(1)
    expect(listServices(b.db).length).toBe(3)
    bBibles.closeAll()
  })

  it('carries slide shows with their slide pictures, and leaves out ones that are not whole', () => {
    const a = { dir: tmp(), db: db() }
    const aMedia = path.join(a.dir, 'media')
    fs.mkdirSync(aMedia)
    const store = bibles(a.dir, 'kjv')
    const slide1 = storeBytes(aMedia, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 1]), 'png')
    const slide2 = storeBytes(aMedia, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2, 2]), 'png')
    const pictures = savePresentation(a.db, { title: 'Sermon', source: 'sermon.pptx', mode: 'pictures', slides: [{ label: '1', file: slide1 }, { label: '2', file: slide2 }], notes: ['hello', ''] })
    const words = savePresentation(a.db, { title: 'Notices', source: 'notices.pptx', mode: 'words', slides: [{ label: '1', text: 'Welcome' }] })
    const broken = savePresentation(a.db, { title: 'Broken', source: 'x.pptx', mode: 'pictures', slides: [{ label: '1', file: 'd'.repeat(32) + '.png' }] })
    const svc = createService(a.db, 'Today')
    for (const [id, title] of [[pictures, 'Sermon'], [words, 'Notices'], [broken, 'Broken']] as const) addServiceItem(a.db, svc.id, { kind: 'presentation', presentationId: id }, title)
    const file = path.join(a.dir, 'today.zamar')
    const packed = saveServiceFile({ db: a.db, bibles: store, mediaDir: aMedia, appVersion: '0.6.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, file)
    expect(packed.skipped).toEqual(['Broken'])
    expect(listLost(a.db, aMedia, DEFAULT_THEME, DEFAULT_LOGO).map((l) => `${l.role}:${l.name}`)).toEqual(['slide:Broken · 1'])

    const b = { dir: tmp(), db: db() }
    const bMedia = path.join(b.dir, 'media')
    fs.mkdirSync(bMedia)
    const r = openServiceFile({ db: b.db, bibles: store, mediaDir: bMedia }, file)
    expect(r).toMatchObject({ items: 2, slidesAdded: 2, skipped: [] })
    const items = serviceItems(b.db, r.serviceId)
    const first = items[0].ref as { kind: 'presentation'; presentationId: number }
    expect(getPresentation(b.db, first.presentationId)).toMatchObject({ title: 'Sermon', mode: 'pictures', notes: ['hello', ''], slides: [{ file: slide1 }, { file: slide2 }] })
    expect(fs.existsSync(path.join(bMedia, slide2))).toBe(true)
    expect(openServiceFile({ db: b.db, bibles: store, mediaDir: bMedia }, file).slidesAdded).toBe(0)
    store.closeAll()
  })

  it('refuses files that are not Zamar service files, and tampered pictures', () => {
    const dir = tmp()
    const media = path.join(dir, 'media')
    fs.mkdirSync(media)
    const store = bibles(dir, 'kjv')
    const ctx = { db: db(), bibles: store, mediaDir: media }
    const notZip = path.join(dir, 'a.zamar')
    fs.writeFileSync(notZip, 'hello')
    expect(() => openServiceFile(ctx, notZip)).toThrow(ServiceFileError)
    const other = path.join(dir, 'b.zamar')
    writeZip(other, [{ name: 'readme.txt', data: new TextEncoder().encode('hi') }])
    expect(() => openServiceFile(ctx, other)).toThrow(ServiceFileError)
    const newer = path.join(dir, 'c.zamar')
    writeZip(newer, [{ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'zamar-service', version: 99, items: [], songs: [], media: [] })) }])
    expect(() => openServiceFile(ctx, newer)).toThrowError('newer')
    // A picture whose contents do not match its name, and one trying to leave the media folder.
    const fake = 'a'.repeat(32) + '.png'
    const bad = path.join(dir, 'd.zamar')
    const manifest = {
      format: 'zamar-service',
      version: 1,
      app: 'x',
      name: 'Bad',
      date: '2026-12-20',
      songs: [],
      media: [{ file: fake, name: 'Fake' }, { file: '../../evil.png', name: 'Evil' }],
      items: [{ title: 'Fake', ref: { kind: 'media', media: 0 } }, { title: 'Evil', ref: { kind: 'media', media: 1 } }, { title: 'Odd', ref: { kind: 'mystery' } }]
    }
    writeZip(bad, [
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) },
      { name: `media/${fake}`, data: new Uint8Array([1, 2, 3]) },
      { name: 'media/../../evil.png', data: new Uint8Array([1, 2, 3]) }
    ])
    const r = openServiceFile(ctx, bad)
    expect(r.items).toBe(0)
    expect(r.skipped).toEqual(['Fake', 'Evil', 'Odd'])
    expect(fs.readdirSync(media)).toEqual([])
    expect(fs.existsSync(path.join(dir, 'evil.png'))).toBe(false)
    expect(safeMediaName(fake)).toBe(true)
    expect(safeMediaName('../x.png')).toBe(false)
    store.closeAll()
  })
})

describe('lost files', () => {
  it('lists them, and brings them back from a folder whatever they are called', async () => {
    const dir = tmp()
    const media = path.join(dir, 'media')
    fs.mkdirSync(media)
    const d = db()
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8])
    const file = storeBytes(media, bytes, 'png')
    addMedia(d, { file, kind: 'image', name: 'Cross' })
    const logoFile = storeBytes(media, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]), 'png')
    const logo = { ...DEFAULT_LOGO, file: logoFile }
    expect(listLost(d, media, DEFAULT_THEME, logo)).toEqual([])
    // An old copy on a USB stick, renamed, in a folder inside a folder.
    const usb = path.join(dir, 'usb', 'church', 'pictures')
    fs.mkdirSync(usb, { recursive: true })
    fs.renameSync(path.join(media, file), path.join(usb, 'Cross at sunset.PNG'))
    fs.writeFileSync(path.join(usb, 'other.png'), 'not it')
    fs.writeFileSync(path.join(usb, 'notes.txt'), 'not a picture')
    fs.rmSync(path.join(media, logoFile))
    const lost = listLost(d, media, DEFAULT_THEME, logo)
    expect(lost.map((l) => l.role)).toEqual(['media', 'logo'])
    const r = await searchFolder(path.join(dir, 'usb'), lost, media)
    expect(r).toEqual({ found: 1, lookedAt: 2 })
    expect(fs.readFileSync(path.join(media, file)).equals(Buffer.from(bytes))).toBe(true)
    expect(listLost(d, media, DEFAULT_THEME, logo).map((l) => l.role)).toEqual(['logo'])
  })
})

describe('check before the service', () => {
  const good: CheckFacts = { screens: 2, projectorOn: true, items: [{ serviceItemId: 1, title: 'A', kind: 'song', exists: true, slides: 4, maxLines: 2, maxLineLength: 30 }], backgroundMissing: false, logoMissing: false, lostMedia: 0, freeMb: 90000, backupToday: true, onBattery: false, locked: true }

  it('says everything is ready when it is', () => {
    const lines = runChecks(good)
    expect(worstLevel(lines)).toBe('ok')
    expect(lines.map((l) => l.key)).toEqual(['check.screenOk', 'check.itemsOk', 'check.power', 'check.backupOk', 'check.lockOn'])
  })

  it('names each thing that would go wrong on Sunday', () => {
    const lines = runChecks({
      ...good,
      screens: 1,
      projectorOn: false,
      items: [
        { serviceItemId: 1, title: 'Gone', kind: 'song', exists: false, slides: 0 },
        { serviceItemId: 2, title: 'John 3', kind: 'bible', exists: false, slides: 0, bibleMissing: 'my-niv' },
        { serviceItemId: 3, title: 'Video', kind: 'media', exists: true, slides: 1, fileMissing: true },
        { serviceItemId: 4, title: 'Empty', kind: 'song', exists: true, slides: 0 },
        { serviceItemId: 5, title: 'Wordy', kind: 'song', exists: true, slides: 2, maxLines: 9, maxLineLength: 20 }
      ],
      backgroundMissing: true,
      logoMissing: true,
      lostMedia: 3,
      freeMb: 120,
      backupToday: false,
      onBattery: true,
      locked: false
    })
    expect(worstLevel(lines)).toBe('problem')
    expect(lines.map((l) => `${l.level}:${l.key}`)).toEqual([
      'problem:check.screenNone',
      'problem:check.itemGone',
      'problem:check.bibleMissing',
      'problem:check.fileGone',
      'problem:check.noSlides',
      'warn:check.smallWords',
      'problem:check.backgroundGone',
      'warn:check.logoGone',
      'warn:check.lostMedia',
      'warn:check.battery',
      'warn:check.diskLow',
      'warn:check.backupNone',
      'warn:check.lockOff'
    ])
    expect(lines.find((l) => l.key === 'check.lostMedia')?.vars).toEqual({ n: 2 })
    expect(runChecks({ ...good, screens: 2, projectorOn: false })[0].key).toBe('check.screenOff')
  })

  it("looks at today's list for real", () => {
    const dir = tmp()
    const media = path.join(dir, 'media')
    const backups = path.join(dir, 'backups')
    fs.mkdirSync(media)
    fs.mkdirSync(backups)
    const now = new Date(2026, 11, 20, 9, 0)
    fs.writeFileSync(path.join(backups, backupName(now)), '')
    const d = db()
    const store = bibles(dir, 'kjv')
    const song = saveSong(d, { ...base, title: 'Good song', lyrics: '[Verse 1]\nLine one\nLine two' })
    const wordy = saveSong(d, { ...base, linesPerSlide: 0, title: 'Wordy', lyrics: '[Verse 1]\n' + Array.from({ length: 9 }, (_, i) => `Line ${i}`).join('\n') })
    const pic = addMedia(d, { file: 'e'.repeat(32) + '.png', kind: 'image', name: 'Lost picture' })
    const svc = createService(d, 'Today')
    addServiceItem(d, svc.id, { kind: 'song', songId: song.id }, 'Good song')
    addServiceItem(d, svc.id, { kind: 'song', songId: wordy.id }, 'Wordy')
    addServiceItem(d, svc.id, { kind: 'song', songId: 999 }, 'Deleted song')
    addServiceItem(d, svc.id, { kind: 'bible', bibleId: 'my-niv', ref: { book: 'JHN', chapter: 3 } }, 'John 3')
    addServiceItem(d, svc.id, { kind: 'bible', bibleId: 'kjv', ref: { book: 'JHN', chapter: 3, verseStart: 16 } }, 'John 3:16')
    addServiceItem(d, svc.id, { kind: 'media', mediaId: pic.id }, 'Lost picture')
    const facts = gatherFacts(
      { db: d, bibles: store, root: dir, mediaDir: media, backupsDir: backups, theme: DEFAULT_THEME, logo: DEFAULT_LOGO, screens: 2, projectorOn: true, onBattery: false, locked: true, now },
      svc.id
    )
    expect(facts.backupToday).toBe(true)
    expect(facts.freeMb).toBeGreaterThan(0)
    expect(facts.lostMedia).toBe(1)
    expect(runChecks(facts).filter((l) => l.level !== 'ok').map((l) => `${l.key}:${l.vars?.title}`)).toEqual([
      'check.smallWords:Wordy',
      'check.itemGone:Deleted song',
      'check.bibleMissing:John 3',
      'check.fileGone:Lost picture'
    ])
    store.closeAll()
  })
})
