// Piece A, "Bringing things in": whole service lists from OpenLP, FreeShow and
// ProPresenter; Bible passages and backgrounds from EasyWorship and
// ProPresenter; SWORD modules with verse numberings other than KJV.
// The other programs' files are made here by hand, in the layouts their own
// code and published schemas describe.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { strToU8, zipSync, zlibSync } from 'fflate'
import { migrate } from '../src/main/migrations'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { Importer } from '../src/main/import'
import { listMedia } from '../src/main/media'
import { listServices, serviceItems } from '../src/main/services'
import { searchSongs } from '../src/main/songs'
import { APP_EXTENSIONS } from '../src/main/importers/apps'
import { parseSword, swordCanon, swordIndexMap, SWORD_NUMBERINGS } from '../src/main/importers/bible-more'
import { KJV_VERSES } from '../src/main/importers/kjv-verses'
import { parseEasyWorshipSchedule } from '../src/main/importers/ewsx'
import { readFreeShowProject } from '../src/main/importers/freeshow-project'
import { readOpenLpService } from '../src/main/importers/openlp-service'
import { proBundleBackgrounds, readProPlaylist } from '../src/main/importers/pro-playlist'
import { findStrings, pro7Passage, pro7SlideTexts } from '../src/main/importers/pro7'
import { MediaShelf, looksLikePassage, plainSlide, splitPassageTitle } from '../src/main/importers/service-list'
import { BOOKS } from '../src/shared/books'
import { BRING_HELP, BRING_WORDS } from '../src/shared/next/bring'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-bring-'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  d.exec('PRAGMA foreign_keys = ON')
  migrate(d)
  return d
}

/** A library with one small Bible, short name TST. */
function bibles(): BibleStore {
  const dir = path.join(tmp(), 'bibles')
  fs.mkdirSync(dir)
  const john = Array.from({ length: 36 }, (_, i) => ({ chapter: 3, verse: i + 1, text: `John three verse ${i + 1}.` }))
  writeBibleFile(path.join(dir, 'test.zbible'), {
    meta: { name: 'Test Bible', abbreviation: 'TST', language: 'en' },
    books: [
      { code: 'PSA', name: '', verses: [1, 2, 3, 4, 5, 6].map((v) => ({ chapter: 23, verse: v, text: `Psalm twenty-three verse ${v}.` })) },
      { code: 'JHN', name: '', verses: john }
    ]
  } as never)
  return new BibleStore(null, dir)
}

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const JPG2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9])
const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 7, 7])

// ---------------------------------------------------------------- shared helpers

describe('passage titles and media names', () => {
  it('splits a passage title into its reference and version', () => {
    expect(splitPassageTitle('John 3:16-17 (KJV)')).toEqual({ reference: 'John 3:16-17', version: 'KJV' })
    expect(splitPassageTitle('John 3:16-17 KJV')).toEqual({ reference: 'John 3:16-17', version: 'KJV' })
    expect(splitPassageTitle('1 Cor 13:4-7, NIV, KJV')).toEqual({ reference: '1 Cor 13:4-7', version: 'NIV' })
    expect(splitPassageTitle('Psalm 23')).toEqual({ reference: 'Psalm 23', version: '' })
    expect(splitPassageTitle('Amazing Grace')).toBeNull()
    expect(splitPassageTitle('Welcome to church 2026')).toBeNull()
  })

  it('only guesses a passage from a title that has a verse number', () => {
    expect(looksLikePassage('John 3:16 (NIV)')).toEqual({ reference: 'John 3:16', version: 'NIV' })
    // "Psalm 23" may well be a song.
    expect(looksLikePassage('Psalm 23')).toBeNull()
    expect(looksLikePassage('Holy, Holy, Holy')).toBeNull()
  })

  it('tidies the marks other programs leave in verse words', () => {
    expect(plainSlide('{su}16{/su}&nbsp;For God so <i>loved</i> the world,{br}that he gave')).toBe('16 For God so loved the world,that he gave')
    expect(plainSlide('one<br/>two\r\n\r\n\r\n\r\nthree')).toBe('one\ntwo\n\nthree')
  })

  it('finds media by path, file name, bare name and FreeShow hashed name, and lists the rest as backgrounds', () => {
    const shelf = new MediaShelf({ 'media/Sunrise__-123456.jpg': JPG, 'clips/intro.mp4': MP4, 'bg/stars.jpg': JPG2, 'song.mp3': new Uint8Array([1]), 'notes.txt': strToU8('x') })
    expect(shelf.take('C:\\Users\\me\\Pictures\\Sunrise.jpg')).toMatchObject({ name: 'Sunrise', ext: 'jpg', kind: 'image' })
    expect(shelf.take('/Users/me/Movies/Intro.MP4')).toMatchObject({ name: 'intro', kind: 'video' })
    expect(shelf.take('missing.png', undefined, '')).toBeNull()
    // Sounds are never backgrounds.
    expect(shelf.rest().map((m) => m.name)).toEqual(['stars'])
  })
})

// ---------------------------------------------------------------- OpenLP

function oszService(): Uint8Array {
  const item = (header: Record<string, unknown>, data: unknown[]) => ({ serviceitem: { header: { footer: [], ...header }, data } })
  const osj = [
    { openlp_core: { 'lite-service': false, 'service-theme': '' } },
    item({ name: 'songs', plugin: 'songs', title: 'Amazing Grace', footer: ['Amazing Grace', 'Written by: John Newton', '© Public Domain'] }, [
      { title: 'Amazing grace', raw_slide: 'Amazing grace, how sweet the sound\nThat saved a wretch like me', verseTag: 'V1' },
      { title: 'Through many', raw_slide: 'Through many dangers, toils and snares', verseTag: 'V2' }
    ]),
    item({ name: 'bibles', plugin: 'bibles', title: 'John 3:16-17 TST', footer: ['John 3:16-17', 'TST, Public Domain'] }, [
      { title: '3:16', raw_slide: '{su}3:16{/su}&nbsp;For God so loved the world', verseTag: '1' },
      { title: '3:17', raw_slide: '{su}3:17{/su}&nbsp;For God sent not his Son', verseTag: '2' }
    ]),
    item({ name: 'bibles', plugin: 'bibles', title: 'Psalm 23:1-2 NIV', footer: ['Psalm 23:1-2', 'NIV'] }, [{ title: '23:1', raw_slide: '{su}23:1{/su}&nbsp;The LORD is my shepherd', verseTag: '1' }]),
    item({ name: 'custom', plugin: 'custom', title: 'Notices' }, [
      { title: 'Welcome', raw_slide: 'Welcome!\nTea and coffee after the service', verseTag: '1' },
      { title: 'Youth', raw_slide: 'Youth group meets Friday', verseTag: '2' }
    ]),
    // OpenLP 3 keeps each picture under its checksum; OpenLP 2 under its own name.
    item({ name: 'images', plugin: 'images', title: 'Images' }, [
      { title: 'baptism.jpg', path: 'C:/Users/pc/Pictures/baptism.jpg', file_hash: 'abc123' },
      { title: 'harvest.jpg', path: 'C:/Users/pc/Pictures/harvest.jpg' }
    ]),
    item({ name: 'media', plugin: 'media', title: 'Mission video.mp4' }, [{ title: 'Mission video.mp4', path: 'D:/Videos/Mission video.mp4' }]),
    item({ name: 'presentations', plugin: 'presentations', title: 'Sermon.pptx' }, [{ title: 'Sermon.pptx' }]),
    item({ name: 'songs', plugin: 'songs', title: 'Amazing Grace', footer: [] }, [
      { title: 'Amazing grace', raw_slide: 'Amazing grace, how sweet the sound\nThat saved a wretch like me', verseTag: 'V1' },
      { title: 'Through many', raw_slide: 'Through many dangers, toils and snares', verseTag: 'V2' }
    ])
  ]
  return zipSync({ 'service_data.osj': strToU8(JSON.stringify(osj)), 'abc123.jpg': JPG, 'harvest.jpg': JPG2 })
}

describe('OpenLP service files', () => {
  it('reads every kind of item in order', () => {
    const list = readOpenLpService(oszService(), 'Sunday morning.osz')
    expect(list.name).toBe('Sunday morning')
    expect(list.entries.map((e) => e.kind)).toEqual(['song', 'bible', 'bible', 'text', 'media', 'media', 'song'])
    expect(list.entries[1]).toEqual({ kind: 'bible', title: 'John 3:16-17 TST', reference: 'John 3:16-17', version: 'TST', slides: ['3:16 For God so loved the world', '3:17 For God sent not his Son'] })
    expect(list.entries[3]).toEqual({ kind: 'text', title: 'Notices', slides: ['Welcome!\nTea and coffee after the service', 'Youth group meets Friday'] })
    expect(list.entries[4]).toMatchObject({ media: { name: 'abc123', kind: 'image', data: JPG } })
    expect(list.entries[5]).toMatchObject({ media: { name: 'harvest', kind: 'image', data: JPG2 } })
    // The same song twice is one song, shown twice.
    expect((list.entries[0] as { song: unknown }).song).toBe((list.entries[6] as { song: unknown }).song)
    // The video was not saved inside the file, and PowerPoint cannot come along.
    expect(list.skipped).toEqual(['Mission video.mp4', 'Sermon.pptx'])
  })

  it('explains a file that is not a service', () => {
    expect(() => readOpenLpService(strToU8('hello'), 'x.osz')).toThrow(/save the service again/)
    expect(() => readOpenLpService(zipSync({ 'service_data.osj': strToU8('[{"openlp_core":{}}]') }), 'x.osz')).toThrow(/empty/)
  })

  it('makes a service list with songs, passages, typed slides and pictures, and undoes all of it', async () => {
    const d = db()
    const mediaDir = tmp()
    const imp = new Importer(d, bibles(), mediaDir)
    const preview = imp.previewApps([{ name: '/x/Sunday morning.osz', data: oszService() }])
    expect(preview.songs.map((s) => [s.title, s.status])).toEqual([['Amazing Grace', 'new']])
    expect(preview.service).toMatchObject({ name: 'Sunday morning', items: 7, skipped: ['Mission video.mp4', 'Sermon.pptx'] })
    expect(preview.service!.lines).toEqual([
      { kind: 'song', title: 'Amazing Grace' },
      { kind: 'bible', title: 'John 3:16–17 (TST)', passage: 'same', bible: 'TST' },
      { kind: 'bible', title: 'Psalm 23:1-2 NIV', passage: 'typed' },
      { kind: 'text', title: 'Notices' },
      { kind: 'media', title: 'abc123', media: 'image' },
      { kind: 'media', title: 'harvest', media: 'image' },
      { kind: 'song', title: 'Amazing Grace' }
    ])
    const batch = await imp.commit(preview.id, [0])
    expect(batch).toMatchObject({ count: 1, mediaAdded: 2 })
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => i.ref.kind)).toEqual(['song', 'bible', 'text', 'text', 'media', 'media', 'song'])
    // The church has this Bible, so the passage uses it.
    expect(items[1].ref).toMatchObject({ kind: 'bible', ref: { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 } })
    // It has no NIV: the words come in exactly as OpenLP had them.
    expect(items[2].ref).toEqual({ kind: 'text', title: 'Psalm 23:1-2 NIV', slides: ['23:1 The LORD is my shepherd'] })
    expect(items[0].ref).toEqual(items[6].ref)
    const media = listMedia(d)
    expect(media).toHaveLength(2)
    for (const m of media) expect(fs.existsSync(path.join(mediaDir, m.file))).toBe(true)
    expect((items[4].ref as { mediaId: number }).mediaId).toBe(media.find((m) => m.name === 'abc123')!.id)

    imp.undo(batch.id)
    expect(listServices(d)).toHaveLength(0)
    expect(searchSongs(d, 'amazing')).toHaveLength(0)
    expect(listMedia(d)).toHaveLength(0)
  })

  it('keeps a picture on undo when another service list uses it by then', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'a.osz', data: oszService() }])
    const batch = await imp.commit(preview.id, [0])
    const pic = listMedia(d)[0]
    const other = d.prepare('INSERT INTO services(name) VALUES (?)').run('Next week')
    d.prepare('INSERT INTO service_items(service_id, position, ref_json, title) VALUES (?, 0, ?, ?)').run(Number(other.lastInsertRowid), JSON.stringify({ kind: 'media', mediaId: pic.id }), pic.name)
    imp.undo(batch.id)
    expect(listMedia(d).map((m) => m.id)).toEqual([pic.id])
  })

  it('still makes the list when no song is ticked or the service has no songs', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const osj = [{ serviceitem: { header: { name: 'bibles', title: 'John 3:16 TST', footer: [] }, data: [] } }, { serviceitem: { header: { name: 'custom', title: 'Welcome', footer: [] }, data: [{ raw_slide: 'Welcome' }] } }]
    const preview = imp.previewApps([{ name: 'verses.osz', data: zipSync({ 'service_data.osj': strToU8(JSON.stringify(osj)) }) }])
    expect(preview.songs).toEqual([])
    expect(preview.service).toMatchObject({ items: 2 })
    const batch = await imp.commit(preview.id, [])
    expect(serviceItems(d, batch.serviceId!).map((i) => i.title)).toEqual(['John 3:16 (TST)', 'Welcome'])
  })
})

// ---------------------------------------------------------------- FreeShow

function fsShow(name: string, slides: [group: string | null, globalGroup: string, text: string][], extra: Record<string, unknown> = {}) {
  const all: Record<string, unknown> = {}
  slides.forEach(([group, globalGroup, text], i) => {
    all[`s${i}`] = { group, globalGroup, items: [{ lines: text.split('\n').map((l) => ({ text: [{ value: l }] })) }] }
  })
  return { name, category: null, meta: {}, settings: { activeLayout: 'L' }, layouts: { L: { name: 'Default', slides: slides.map((_, i) => ({ id: `s${i}` })) } }, slides: all, ...extra }
}

function freeShowProject(withMedia = true): Uint8Array {
  const data = {
    project: {
      name: 'Easter Sunday',
      created: 1,
      parent: '/',
      shows: [
        { id: 'sec1', type: 'section', name: 'Worship' },
        { id: 'song1' },
        { id: 'verse1', type: 'show' },
        { id: 'notice1' },
        { id: 'C:\\Users\\tech\\Pictures\\Empty tomb.jpg', type: 'image', name: 'Empty tomb' },
        { id: '/Users/tech/Movies/countdown.mp4', type: 'video', name: 'countdown' },
        { id: '/Users/tech/sermon.pdf', type: 'pdf', name: 'sermon' },
        { id: 'gone1', name: 'Lost show' }
      ]
    },
    parentFolder: 'Services',
    shows: {
      song1: fsShow('Christ the Lord Is Risen Today', [
        ['', 'verse', 'Christ the Lord is risen today\nAlleluia'],
        ['', 'chorus', 'Sing, ye heavens']
      ]),
      verse1: fsShow('John 3:16-17', [[null, '', 'For God so loved the world\nJohn 3:16-17 KJV']], {
        category: 'scripture',
        reference: { type: 'scripture', data: { collection: 'kjv', version: 'TST', book: 43, chapter: 3, verses: [16, 17] } }
      }),
      notice1: fsShow('Notices', [
        [null, '', 'Welcome'],
        [null, '', 'Lunch after the service']
      ])
    },
    files: ['C:\\Users\\tech\\Pictures\\Empty tomb.jpg', '/Users/tech/Movies/countdown.mp4']
  }
  const json = JSON.stringify(data)
  // Without pictures or videos FreeShow saves plain JSON; with them, a zip holding data.json.
  if (!withMedia) return strToU8(json)
  return zipSync({ 'data.json': strToU8(json), 'Empty tomb__-99887766.jpg': JPG, 'loop__12345.jpg': JPG2 })
}

describe('FreeShow projects', () => {
  it('reads a project with its media', () => {
    const list = readFreeShowProject(freeShowProject(), 'export.project')
    expect(list.name).toBe('Easter Sunday')
    expect(list.entries.map((e) => e.kind)).toEqual(['song', 'bible', 'text', 'media'])
    expect(list.entries[0]).toMatchObject({ song: { title: 'Christ the Lord Is Risen Today' } })
    expect((list.entries[0] as { song: { lyrics: string } }).song.lyrics).toMatch(/Verse[\s\S]*Alleluia[\s\S]*Chorus[\s\S]*Sing, ye heavens/)
    // The reference line FreeShow puts on each slide is not part of the verse.
    expect(list.entries[1]).toEqual({ kind: 'bible', title: 'John 3:16-17 (TST)', reference: 'John 3:16-17', version: 'TST', slides: ['For God so loved the world'] })
    expect(list.entries[2]).toEqual({ kind: 'text', title: 'Notices', slides: ['Welcome', 'Lunch after the service'] })
    expect(list.entries[3]).toMatchObject({ media: { name: 'Empty tomb', ext: 'jpg', data: JPG } })
    // Not in the zip, not a kind Zamar can show, or missing from the file.
    expect(list.skipped).toEqual(['countdown', 'sermon', 'Lost show'])
    expect(list.backgrounds.map((m) => m.name)).toEqual(['loop'])
  })

  it('reads a project saved as plain JSON, and explains other files', () => {
    const list = readFreeShowProject(freeShowProject(false), 'Easter.project')
    expect(list.entries.map((e) => e.kind)).toEqual(['song', 'bible', 'text'])
    expect(list.skipped).toEqual(['Empty tomb', 'countdown', 'sermon', 'Lost show'])
    expect(() => readFreeShowProject(strToU8('{"hello":1}'), 'x.project')).toThrow(/not a FreeShow project/)
    expect(() => readFreeShowProject(zipSync({ 'a.jpg': JPG }), 'x.project')).toThrow(/no project inside/)
  })

  it('goes through the import flow and adds its backgrounds to the media collection', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'Easter.project', data: freeShowProject() }])
    expect(preview.service).toMatchObject({ name: 'Easter Sunday', items: 4 })
    expect(preview.backgrounds).toBe(1)
    const batch = await imp.commit(preview.id, [0])
    expect(batch.mediaAdded).toBe(2)
    expect(serviceItems(d, batch.serviceId!).map((i) => i.title)).toEqual(['Christ the Lord Is Risen Today', 'John 3:16–17 (TST)', 'Notices', 'Empty tomb'])
    expect(listMedia(d).map((m) => m.name).sort()).toEqual(['Empty tomb', 'loop'])
  })
})

// ---------------------------------------------------------------- ProPresenter 7

function varint(n: number): number[] {
  const out: number[] = []
  while (n > 127) {
    out.push((n % 128) | 128)
    n = Math.floor(n / 128)
  }
  out.push(n)
  return out
}
const cat = (...parts: (number[] | Uint8Array)[]) => new Uint8Array(parts.flatMap((p) => [...p]))
const bytesField = (field: number, data: Uint8Array | string) => {
  const b = typeof data === 'string' ? strToU8(data) : data
  return cat(varint(field * 8 + 2), varint(b.length), b)
}
const numField = (field: number, n: number) => cat(varint(field * 8), varint(n))
const msg = (...fields: Uint8Array[]) => cat(...fields)
const uuid = (s: string) => msg(bytesField(1, s))
const rtf = (body: string) => `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2580{\\fonttbl\\f0\\fnil Helvetica;}\\pard\\qc\\f0\\fs120 ${body}}`
const url = (p: string) => msg(bytesField(1, `file://${encodeURI(p)}`), numField(3, 1), bytesField(4, msg(numField(1, 2), bytesField(2, p.replace(/^\/Users\/[^/]+\//, '')))))

/** A slide with its words, and optionally a background picture or video, where ProPresenter 7 keeps them. */
function cue(id: string, words: string, media?: string): Uint8Array {
  const text = msg(bytesField(3, rtf(words)), numField(4, 1))
  const element = msg(bytesField(1, uuid(id + '-el')), bytesField(2, 'Lyrics'), bytesField(13, text))
  const slide = msg(bytesField(1, msg(bytesField(1, element))))
  const actions = [msg(bytesField(1, uuid(id + '-act')), numField(9, 11), bytesField(23, msg(bytesField(2, msg(bytesField(1, slide))))))]
  if (media) actions.push(msg(bytesField(1, uuid(id + '-bg')), numField(9, 2), bytesField(20, msg(bytesField(5, msg(bytesField(1, uuid(id + '-m')), bytesField(2, url(media))))))))
  return msg(bytesField(1, uuid(id)), ...actions.map((a) => bytesField(10, a)))
}

function proSong(title: string, slides: string[], media?: string): Uint8Array {
  return msg(bytesField(2, uuid(title)), bytesField(3, title), ...slides.map((s, i) => bytesField(13, cue(`${title}-${i}`, s, i === 0 ? media : undefined))))
}

/** A presentation made from ProPresenter's Bible panel: it carries its reference in field 15. */
function proPassage(): Uint8Array {
  const range = (a: number, b: number) => msg(numField(1, a), numField(2, b))
  const ref = msg(numField(1, 42), bytesField(2, 'John'), bytesField(3, range(3, 3)), bytesField(4, range(16, 18)), bytesField(5, 'Test Bible'), bytesField(6, 'TST'))
  return msg(
    bytesField(3, 'John 3_16-18'),
    bytesField(13, cue('p1', 'For God so loved the world\\par John 3:16 (TST)')),
    bytesField(13, cue('p2', 'For God sent not his Son\\par John 3:17 (TST)')),
    bytesField(15, ref)
  )
}

function proPlaylist(): Uint8Array {
  const item = (name: string, ...body: Uint8Array[]) => msg(bytesField(1, uuid(name + '-item')), bytesField(2, name), ...body)
  const presentation = (file: string) => bytesField(4, msg(bytesField(1, url(file)), bytesField(2, uuid('arr'))))
  const mediaCue = (file: string) => bytesField(5, cue('mc', '', file))
  const items = [
    item('Welcome', bytesField(3, msg(bytesField(1, msg(numField(1, 1)))))),
    item('Amazing Grace', presentation('/Users/av/Documents/ProPresenter/Libraries/Default/Amazing Grace.pro')),
    item('John 3:16-18', presentation('/Users/av/Documents/ProPresenter/Libraries/Default/John 3_16-18.pro')),
    item('Offering loop', mediaCue('/Users/av/Movies/Offering loop.mp4')),
    // Planning Center items wrap the real one.
    item('PCO', bytesField(6, msg(bytesField(2, item('How Great Thou Art', presentation('/Users/av/Documents/ProPresenter/Libraries/Default/How Great Thou Art.pro')))))),
    item('Sermon slides', presentation('/Users/av/Documents/ProPresenter/Libraries/Default/Sermon.pro')),
    item('Amazing Grace', presentation('/Users/av/Documents/ProPresenter/Libraries/Default/Amazing Grace.pro'))
  ]
  const playlist = msg(bytesField(1, uuid('pl')), bytesField(2, 'Sunday 28 Dec'), numField(3, 1), bytesField(13, msg(...items.map((i) => bytesField(1, i)))))
  const root = msg(bytesField(1, uuid('root')), bytesField(2, 'PLAYLIST'), numField(3, 4), bytesField(12, msg(bytesField(1, playlist))))
  const doc = msg(bytesField(1, msg(numField(1, 2))), numField(2, 1), bytesField(3, root))
  return zipSync({
    data: doc,
    'Amazing Grace.pro': proSong('Amazing Grace', ['Amazing grace, how sweet the sound', 'That saved a wretch like me'], '/Users/av/Pictures/Backgrounds/Blue hills.jpg'),
    'John 3_16-18.pro': proPassage(),
    'How Great Thou Art.pro': proSong('How Great Thou Art', ['O Lord my God, when I in awesome wonder']),
    'Users/av/Movies/Offering loop.mp4': MP4,
    'Users/av/Pictures/Backgrounds/Blue hills.jpg': JPG,
    '__MACOSX/._data': new Uint8Array([0])
  })
}

describe('ProPresenter 7 playlists', () => {
  it('tells a Bible passage from a song by the reference the file carries', () => {
    expect(pro7Passage(proPassage())).toEqual({ reference: 'John 3:16-18', version: 'TST' })
    expect(pro7Passage(proSong('Amazing Grace', ['a']))).toBeNull()
    expect(pro7SlideTexts(proPassage())).toEqual(['For God so loved the world\nJohn 3:16 (TST)', 'For God sent not his Son\nJohn 3:17 (TST)'])
  })

  it('finds file names inside a message without mistaking nested messages for text', () => {
    const found = findStrings(proSong('x', ['words'], '/Users/av/Pictures/Blue hills.jpg'), (s) => /\.jpg$/.test(s))
    expect(found).toEqual(['file:///Users/av/Pictures/Blue%20hills.jpg', 'Pictures/Blue hills.jpg'])
  })

  it('reads the playlist in order, with passages, media and backgrounds', () => {
    const list = readProPlaylist(proPlaylist(), 'export.proPlaylist')
    expect(list.name).toBe('Sunday 28 Dec')
    expect(list.entries.map((e) => (e.kind === 'song' ? e.song.title : e.kind))).toEqual(['Amazing Grace', 'bible', 'media', 'How Great Thou Art', 'Amazing Grace'])
    // The reference line ProPresenter puts under each verse is not part of the verse.
    expect(list.entries[1]).toEqual({ kind: 'bible', title: 'John 3:16-18 (TST)', reference: 'John 3:16-18', version: 'TST', slides: ['For God so loved the world', 'For God sent not his Son'] })
    expect(list.entries[2]).toMatchObject({ media: { name: 'Offering loop', kind: 'video', data: MP4 } })
    // Its .pro file is not in the playlist file. The header "Welcome" is only a divider.
    expect(list.skipped).toEqual(['Sermon slides'])
    expect(list.backgrounds.map((m) => [m.name, m.kind])).toEqual([['Blue hills', 'image']])
  })

  it('falls back to the presentations in the file when the list itself cannot be read', () => {
    const list = readProPlaylist(zipSync({ data: strToU8('\u0000\u0001junk'), 'b/Second.pro': proSong('Second', ['two']), 'a/First.pro': proSong('First', ['one']) }), 'Evening.proPlaylist')
    expect(list.name).toBe('Evening')
    expect(list.entries).toHaveLength(2)
    expect(() => readProPlaylist(zipSync({ 'readme.txt': strToU8('x') }), 'x.proPlaylist')).toThrow(/no playlist inside/)
    expect(() => readProPlaylist(strToU8('nope'), 'x.proPlaylist')).toThrow(/could not be opened/)
  })

  it('makes the service list and adds the backgrounds to the media collection', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'Sunday.proPlaylist', data: proPlaylist() }])
    expect(preview.songs.map((s) => s.title)).toEqual(['Amazing Grace', 'How Great Thou Art'])
    expect(preview.service).toMatchObject({ name: 'Sunday 28 Dec', items: 5, skipped: ['Sermon slides'] })
    expect(preview.backgrounds).toBe(1)
    // "How Great Thou Art" is left unticked: it is not saved, so it is not in the list.
    const batch = await imp.commit(preview.id, [0])
    expect(batch).toMatchObject({ count: 1, mediaAdded: 2 })
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => i.title)).toEqual(['Amazing Grace', 'John 3:16–18 (TST)', 'Offering loop', 'Amazing Grace'])
    expect(items[1].ref).toMatchObject({ kind: 'bible', ref: { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 } })
    expect(listMedia(d).map((m) => m.name).sort()).toEqual(['Blue hills', 'Offering loop'])
  })

  it('adds the backgrounds of a bundle (.proBundle) too', async () => {
    const bundle = zipSync({ 'Amazing Grace.pro': proSong('Amazing Grace', ['Amazing grace']), 'media/Blue hills.jpg': JPG })
    expect(proBundleBackgrounds(bundle).map((m) => m.name)).toEqual(['Blue hills'])
    expect(proBundleBackgrounds(strToU8('nope'))).toEqual([])
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'ag.proBundle', data: bundle }])
    expect(preview.service).toBeUndefined()
    expect(preview.backgrounds).toBe(1)
    const batch = await imp.commit(preview.id, [0])
    expect(batch.mediaAdded).toBe(1)
    imp.undo(batch.id)
    expect(listMedia(d)).toHaveLength(0)
  })

  it('lets the file dialog offer the new kinds of file', () => {
    for (const ext of ['osz', 'project', 'proplaylist', 'ewsx', 'probundle']) expect(APP_EXTENSIONS).toContain(ext)
  })
})

// ---------------------------------------------------------------- EasyWorship

const ewRtf = (text: string) => `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Tahoma;}}\\pard ${text.replace(/\n/g, '\\par ')}}`

function sqliteBytes(build: (d: DatabaseSync) => void): Uint8Array {
  const file = path.join(tmp(), 'x.db')
  const d = new DatabaseSync(file)
  build(d)
  d.close()
  return new Uint8Array(fs.readFileSync(file))
}

function ewSchedule(types: 'names' | 'numbers' = 'names'): Uint8Array {
  const type = (name: string, n: number) => (types === 'names' ? name : String(n))
  const main = sqliteBytes((d) => {
    d.exec(`CREATE TABLE presentation (rowid INTEGER PRIMARY KEY, title TEXT, author TEXT, copyright TEXT, reference_number TEXT, presentation_type TEXT, order_index INTEGER);
      CREATE TABLE slide (rowid INTEGER PRIMARY KEY, presentation_id INTEGER, title TEXT, order_index INTEGER);
      CREATE TABLE element (rowid INTEGER PRIMARY KEY, slide_id INTEGER, element_type TEXT, content TEXT, order_index INTEGER);`)
    const p = d.prepare('INSERT INTO presentation VALUES (?, ?, ?, ?, ?, ?, ?)')
    p.run(1, 'Blessed Assurance', 'Fanny Crosby', 'Public Domain', '22324', type('song', 1), 1)
    p.run(2, 'John 3:16-17 (TST)', '', '', '', type('scripture', 2), 2)
    p.run(3, 'Psalm 23:1-2 (NLT)', '', '', '', type('scripture', 2), 3)
    p.run(4, 'welcome.jpg', '', '', '', type('image', 5), 4)
    p.run(5, 'Bumper video', '', '', '', type('video', 4), 5)
    const s = d.prepare('INSERT INTO slide VALUES (?, ?, ?, ?)')
    const e = d.prepare('INSERT INTO element VALUES (?, ?, ?, ?, ?)')
    let id = 1
    const add = (pres: number, title: string, order: number, words: string) => {
      s.run(id, pres, title, order)
      e.run(id, id, 'text', ewRtf(words), 0)
      id++
    }
    add(1, 'Verse 1', 0, 'Blessed assurance, Jesus is mine\nO what a foretaste of glory divine')
    add(2, '', 0, 'For God so loved the world\nJohn 3:16 (TST)')
    add(3, '', 0, 'The LORD is my shepherd; I have all that I need.\nPsalm 23:1 (NLT)')
    add(3, '', 1, 'He lets me rest in green meadows\nPsalm 23:2 (NLT)')
  })
  return zipSync({ 'main.db': main, 'resources/welcome.jpg': JPG, 'resources/backgrounds/Calm water.mp4': MP4 })
}

describe('EasyWorship schedules: passages and backgrounds', () => {
  it('keeps Bible passages, pictures inside the file and backgrounds', () => {
    const s = parseEasyWorshipSchedule(ewSchedule(), 'Sunday.ewsx')
    expect(s.entries.map((e) => e.kind)).toEqual(['song', 'bible', 'bible', 'media'])
    expect(s.entries[1]).toEqual({ kind: 'bible', title: 'John 3:16-17 (TST)', reference: 'John 3:16-17', version: 'TST', slides: ['For God so loved the world'] })
    expect(s.entries[2]).toMatchObject({ reference: 'Psalm 23:1-2', version: 'NLT', slides: ['The LORD is my shepherd; I have all that I need.', 'He lets me rest in green meadows'] })
    expect(s.entries[3]).toMatchObject({ media: { name: 'welcome', kind: 'image' } })
    expect(s.skipped).toEqual(['Bumper video'])
    expect(s.backgrounds.map((m) => [m.name, m.kind])).toEqual([['Calm water', 'video']])
    // The old shape still works for anything that only wants the songs.
    expect(s.songs.map((x) => x.title)).toEqual(['Blessed Assurance'])
    expect(s.order).toEqual([0])
  })

  it('spots a passage by its title when the schedule only numbers its kinds of item', () => {
    const s = parseEasyWorshipSchedule(ewSchedule('numbers'), 'Sunday.ewsx')
    expect(s.entries.slice(0, 3).map((e) => e.kind)).toEqual(['song', 'bible', 'bible'])
  })

  it('uses the church’s own Bible when it has the version, else the words as they were', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'Sunday.ewsx', data: ewSchedule() }])
    expect(preview.service!.lines!.map((l) => [l.kind, l.passage ?? ''])).toEqual([
      ['song', ''],
      ['bible', 'same'],
      ['bible', 'typed'],
      ['media', '']
    ])
    const batch = await imp.commit(preview.id, [0])
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => i.title)).toEqual(['Blessed Assurance', 'John 3:16–17 (TST)', 'Psalm 23:1-2 (NLT)', 'welcome'])
    expect(items[2].ref).toMatchObject({ kind: 'text', slides: ['The LORD is my shepherd; I have all that I need.', 'He lets me rest in green meadows'] })
    expect(listMedia(d).map((m) => [m.name, m.kind]).sort()).toEqual([
      ['Calm water', 'video'],
      ['welcome', 'image']
    ])
  })

  it('uses another Bible in Zamar only when the file has no words for the passage', () => {
    const imp = new Importer(db(), bibles(), tmp())
    const osj = [
      { serviceitem: { header: { name: 'bibles', title: 'John 3:16 NIV', footer: [] }, data: [] } },
      { serviceitem: { header: { name: 'bibles', title: 'Genesis 1:1 NIV', footer: [] }, data: [] } }
    ]
    const preview = imp.previewApps([{ name: 'v.osz', data: zipSync({ 'service_data.osj': strToU8(JSON.stringify(osj)) }) }])
    expect(preview.service!.lines).toEqual([{ kind: 'bible', title: 'John 3:16 (TST)', passage: 'other', bible: 'TST' }])
    // Genesis is not in any Bible here and has no words: it cannot come along.
    expect(preview.service!.skipped).toEqual(['Genesis 1:1 NIV'])
  })
})

// ---------------------------------------------------------------- SWORD verse numberings

function zTextTestament(verses: Map<number, string>): { bzs: Uint8Array; bzv: Uint8Array; bzz: Uint8Array } {
  const max = Math.max(...verses.keys())
  const parts: Uint8Array[] = []
  const bzv = new Uint8Array((max + 1) * 10)
  const dv = new DataView(bzv.buffer)
  let at = 0
  for (const [i, text] of [...verses.entries()].sort((a, b) => a[0] - b[0])) {
    const b = strToU8(text)
    dv.setUint32(i * 10, 0, true)
    dv.setUint32(i * 10 + 4, at, true)
    dv.setUint16(i * 10 + 8, b.length, true)
    parts.push(b)
    at += b.length
  }
  const block = zlibSync(cat(...parts))
  const bzs = new Uint8Array(12)
  const sv = new DataView(bzs.buffer)
  sv.setUint32(4, block.length, true)
  sv.setUint32(8, at, true)
  return { bzs, bzv, bzz: block }
}

function swordModule(versification: string, ot: Map<number, string>, nt: Map<number, string>) {
  const conf = `[Test]\nDataPath=./modules/texts/ztext/test/\nModDrv=zText\nEncoding=UTF-8\nVersification=${versification}\nDescription=Test ${versification} Bible\n`
  const o = zTextTestament(ot)
  const n = zTextTestament(nt)
  const dir = 'modules/texts/ztext/test/'
  return [
    { name: 'mods.d/test.conf', data: strToU8(conf) },
    { name: `${dir}ot.bzs`, data: o.bzs },
    { name: `${dir}ot.bzv`, data: o.bzv },
    { name: `${dir}ot.bzz`, data: o.bzz },
    { name: `${dir}nt.bzs`, data: n.bzs },
    { name: `${dir}nt.bzv`, data: n.bzv },
    { name: `${dir}nt.bzz`, data: n.bzz }
  ]
}

/** Where a verse sits in a testament's index, found in Zamar's own table. */
function at(versification: string, testament: 'ot' | 'nt', code: string, chapter: number, verse: number): number {
  for (const [i, [b, c, v]] of swordIndexMap(swordCanon(versification)!, testament)) if (b === code && c === chapter && v === verse) return i
  throw new Error(`${versification} has no ${code} ${chapter}:${verse}`)
}

/** The same place worked out by hand: count headings and verses of every book before it. */
function byHand(books: [name: string, verses: number[]][], book: string, chapter: number, verse: number): number {
  let offset = 1
  for (const [name, chapters] of books) {
    offset++
    for (let c = 1; c <= chapters.length; c++) {
      offset++
      if (name === book && c === chapter) return offset + verse
      offset += chapters[c - 1]
    }
  }
  throw new Error('not found')
}

describe('SWORD verse numberings', () => {
  it('knows the numberings churches meet most', () => {
    for (const n of ['KJV', 'KJVA', 'NRSV', 'NRSVA', 'Catholic', 'Catholic2', 'Luther', 'German', 'Vulg', 'Synodal', 'SynodalProt', 'LXX', 'Orthodox', 'Leningrad', 'MT', 'Segond', 'DarbyFr', 'Calvin']) {
      expect(SWORD_NUMBERINGS, n).toContain(n)
    }
    expect(swordCanon('nrsv')).toBe(swordCanon('NRSV'))
    expect(swordCanon('Elvish')).toBeNull()
  })

  it('still lays out KJV exactly as before', () => {
    const ot = swordIndexMap(swordCanon('KJV')!, 'ot')
    const nt = swordIndexMap(swordCanon('KJV')!, 'nt')
    expect(ot.size + nt.size).toBe(31102)
    expect(ot.size + nt.size).toBe(KJV_VERSES.reduce((a, b) => a + b, 0))
    expect(ot.get(4)).toEqual(['GEN', 1, 1])
    expect(nt.get(3068)).toEqual(['JHN', 3, 16])
    // KJVA only adds books after Malachi, so the 66 books sit where KJV has them.
    expect(swordIndexMap(swordCanon('KJVA')!, 'ot').get(4)).toEqual(['GEN', 1, 1])
    expect(at('KJVA', 'ot', 'MAL', 4, 6)).toBe(at('KJV', 'ot', 'MAL', 4, 6))
  })

  it('gives every numbering all the books it should have, each once', () => {
    for (const name of SWORD_NUMBERINGS) {
      const canon = swordCanon(name)!
      const books = new Set<string>()
      for (const t of ['ot', 'nt'] as const) for (const [b] of swordIndexMap(canon, t).values()) books.add(b)
      const expected = name === 'Leningrad' || name === 'MT' ? BOOKS.slice(0, 39) : BOOKS
      expect([...books].sort(), name).toEqual(expected.map((b) => b.code).sort())
    }
  })

  it('counts verses the way each numbering does', () => {
    const last = (v: string, t: 'ot' | 'nt', code: string, chapter: number) =>
      Math.max(...[...swordIndexMap(swordCanon(v)!, t).values()].filter(([b, c]) => b === code && c === chapter).map(([, , n]) => n))
    // NRSV: 3 John has 15 verses and Revelation 12 has 18 (KJV: 14 and 17).
    expect(last('KJV', 'nt', '3JN', 1)).toBe(14)
    expect(last('NRSV', 'nt', '3JN', 1)).toBe(15)
    expect(last('NRSV', 'nt', 'REV', 12)).toBe(18)
    // Luther and German Bibles count the title of Psalm 51 as verses, like the Hebrew.
    expect(last('KJV', 'ot', 'PSA', 51)).toBe(19)
    expect(last('Luther', 'ot', 'PSA', 51)).toBe(21)
    expect(last('German', 'ot', 'PSA', 51)).toBe(21)
    // Catholic Bibles: Daniel has 14 chapters and Esther more verses.
    expect(last('Catholic', 'ot', 'DAN', 14)).toBeGreaterThan(0)
    // Hebrew numbering: Joel has 4 chapters and Malachi 3.
    expect(last('Leningrad', 'ot', 'JOL', 4)).toBe(21)
    expect(() => at('Leningrad', 'ot', 'MAL', 4, 1)).toThrow()
  })

  it('steps over books outside the 66 so later books land in the right place', () => {
    // Luther's New Testament: ... 3 John, Hebrews, James, Jude, Revelation.
    expect(at('Luther', 'nt', 'HEB', 1, 1)).toBeGreaterThan(at('Luther', 'nt', '3JN', 1, 1))
    expect(at('Luther', 'nt', '1PE', 1, 1)).toBeLessThan(at('Luther', 'nt', 'HEB', 1, 1))
    expect(at('KJV', 'nt', 'HEB', 1, 1)).toBeLessThan(at('KJV', 'nt', '1PE', 1, 1))
    // Catholic: Tobit and Judith sit between Nehemiah and Esther. Each takes a book heading,
    // a heading per chapter and its verses; then come Esther's book and chapter headings.
    const books = swordCanon('Catholic')![0].split(';').map((b) => b.split(' '))
    const names = books.map((b) => b[0])
    expect(names.slice(names.indexOf('Neh'), names.indexOf('Esth') + 1)).toEqual(['Neh', 'Tob', 'Jdt', 'Esth'])
    const room = (name: string) => {
      const chapters = books[names.indexOf(name)].slice(1).map(Number)
      return 1 + chapters.length + chapters.reduce((a, b) => a + b, 0)
    }
    expect(books[names.indexOf('Tob')]).toHaveLength(1 + 14)
    expect(books[names.indexOf('Jdt')]).toHaveLength(1 + 16)
    const gap = at('Catholic', 'ot', 'EST', 1, 1) - at('Catholic', 'ot', 'NEH', 13, 31)
    expect(gap).toBe(room('Tob') + room('Jdt') + 2 + 1)
    // The start of the Old Testament, by hand: module and testament headings, then Genesis.
    const genesis = swordCanon('Catholic')![0].split(';')[0].split(' ').slice(1).map(Number)
    expect(at('Catholic', 'ot', 'GEN', 2, 3)).toBe(byHand([['Gen', genesis]], 'Gen', 2, 3))
    expect(at('Catholic', 'ot', 'GEN', 2, 3)).toBe(2 + 1 + 1 + 31 + 1 + 3 - 1)
  })

  it('reads NRSV, Catholic and Luther modules with the right verse numbers', () => {
    const nrsv = parseSword(swordModule('NRSV', new Map([[at('NRSV', 'ot', 'GEN', 1, 1), 'In the beginning when God created']]), new Map([[at('NRSV', 'nt', '3JN', 1, 15), 'Peace to you.']])))
    expect(nrsv.meta.name).toBe('Test NRSV Bible')
    expect(nrsv.books.map((b) => [b.code, b.verses[0].chapter, b.verses[0].verse, b.verses[0].text])).toEqual([
      ['GEN', 1, 1, 'In the beginning when God created'],
      ['3JN', 1, 15, 'Peace to you.']
    ])

    // A Catholic module: a verse of Tobit (left out), then Esther and Psalm 23 where that numbering puts them.
    const tobit = at('Catholic', 'ot', 'NEH', 13, 31) + 4
    const catholic = parseSword(
      swordModule(
        'Catholic',
        new Map([
          [tobit, 'The book of the words of Tobit'],
          [at('Catholic', 'ot', 'EST', 1, 1), 'In the days of Ahasuerus'],
          [at('Catholic', 'ot', 'PSA', 23, 1), 'The Lord is my shepherd']
        ]),
        new Map([[at('Catholic', 'nt', 'JHN', 3, 16), 'For God so loved the world']])
      )
    )
    expect(catholic.books.map((b) => b.code)).toEqual(['EST', 'PSA', 'JHN'])
    expect(catholic.books[1].verses[0]).toMatchObject({ chapter: 23, verse: 1, text: 'The Lord is my shepherd' })

    const luther = parseSword(swordModule('Luther', new Map([[at('Luther', 'ot', 'PSA', 51, 21), 'Dann werden dir gefallen']]), new Map([[at('Luther', 'nt', 'HEB', 1, 1), 'Nachdem vorzeiten Gott']])))
    expect(luther.books.map((b) => [b.code, b.verses[0].chapter, b.verses[0].verse])).toEqual([
      ['PSA', 51, 21],
      ['HEB', 1, 1]
    ])
    // The same index read as KJV would be a different verse: that is why the table matters.
    expect(swordIndexMap(swordCanon('KJV')!, 'nt').get(at('Luther', 'nt', 'HEB', 1, 1))).not.toEqual(['HEB', 1, 1])
  })

  it('still refuses a numbering it has no table for, by name', () => {
    expect(() => parseSword(swordModule('Elvish', new Map([[4, 'a']]), new Map([[4, 'b']])))).toThrow(/Elvish verse numbering/)
  })
})

// ---------------------------------------------------------------- words and help

describe('words and help for bringing things in', () => {
  it('has a help page whose words exist', () => {
    expect(BRING_HELP.map((h) => h.id)).toEqual(['bring2'])
    for (const h of BRING_HELP) {
      expect(BRING_WORDS).toHaveProperty(h.title)
      expect(BRING_WORDS).toHaveProperty(h.body)
    }
  })

  it('has a word for every kind of line the preview can show', () => {
    for (const k of ['song', 'bible', 'image', 'video', 'audio', 'text']) expect(BRING_WORDS).toHaveProperty(`bring.kind.${k}`)
    for (const k of ['same', 'typed', 'other']) expect(BRING_WORDS).toHaveProperty(`bring.passage.${k}`)
  })
})
