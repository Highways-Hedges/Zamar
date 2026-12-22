import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { strToU8, unzipSync, zipSync, zlibSync } from 'fflate'
import { migrate } from '../src/main/migrations'
import { findRtf, looksLikePro7, parsePro7, parseProBundle, pbFields } from '../src/main/importers/pro7'
import { parseAppFiles } from '../src/main/importers/apps'
import { cleanVerseMarkup, parseFreeShowBible, parseOpenLpBible, parseSword, parseSwordConf } from '../src/main/importers/bible-more'
import { parseBibleFiles } from '../src/main/importers/bibles'
import { KJV_VERSES } from '../src/main/importers/kjv-verses'
import { BOOKS } from '../src/shared/books'
import { parseEasyWorshipSchedule } from '../src/main/importers/ewsx'
import { deckVideos } from '../src/main/importers/pptx-video'
import { readPptx } from '../src/main/importers/pptx'
import { Importer, type PictureMaker } from '../src/main/import'
import { buildItem } from '../src/main/items'
import { searchPresentations } from '../src/main/presentations'
import { listServices, serviceItems } from '../src/main/services'
import { getSong, saveSong, searchSongs } from '../src/main/songs'
import type { BibleStore } from '../src/main/bibles'
import { DEFAULT_THEME } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-v1b-import-'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

function sqliteBytes(build: (d: DatabaseSync) => void): Uint8Array {
  const file = path.join(tmp(), 'x.db')
  const d = new DatabaseSync(file)
  build(d)
  d.close()
  return new Uint8Array(fs.readFileSync(file))
}

/** A Bible store that only remembers what was written, for the import flow. */
function fakeBibles(): BibleStore {
  return { list: () => [], newFileFor: () => ({ id: 'x', file: path.join(tmp(), 'x.zbible') }), refresh() {}, remove() {} } as unknown as BibleStore
}

// ---------------------------------------------------------------- a tiny protobuf writer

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

const rtf = (body: string) => `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2580{\\fonttbl\\f0\\fnil Helvetica;}{\\colortbl;\\red255\\green255\\blue255;}\\pard\\qc\\f0\\fs120 ${body}}`

/** A cue (slide) with its words deep inside, roughly where ProPresenter 7 keeps them. */
function cue(id: string, words: string): Uint8Array {
  const text = msg(bytesField(3, rtf(words)), numField(4, 1))
  const element = msg(bytesField(1, uuid(id + '-el')), bytesField(2, 'Lyrics'), bytesField(13, text))
  const slide = msg(bytesField(1, msg(bytesField(1, element))))
  const action = msg(bytesField(1, uuid(id + '-act')), numField(9, 11), bytesField(23, msg(bytesField(2, msg(bytesField(1, slide))))))
  return msg(bytesField(1, uuid(id)), bytesField(2, ''), bytesField(10, action))
}

function proSong(): Uint8Array {
  const group = (id: string, name: string, cues: string[]) =>
    msg(bytesField(1, msg(bytesField(1, uuid(id)), bytesField(2, name))), ...cues.map((c) => bytesField(2, uuid(c))))
  return msg(
    bytesField(1, msg(numField(1, 2), bytesField(2, msg(numField(1, 7))))),
    bytesField(2, uuid('DOC')),
    bytesField(3, 'Amazing Grace'),
    bytesField(10, uuid('ARR1')),
    bytesField(11, msg(bytesField(1, uuid('ARR1')), bytesField(2, 'Sunday'), bytesField(3, uuid('G2')), bytesField(3, uuid('G1')), bytesField(3, uuid('G2')))),
    bytesField(12, group('G1', 'Verse 1', ['C1', 'C2'])),
    bytesField(12, group('G2', 'Chorus', ['C3'])),
    bytesField(13, cue('C1', 'Amazing grace, how sweet\\uc0\\u8232 the sound')),
    bytesField(13, cue('C2', 'That saved a wretch\\par like me')),
    bytesField(13, cue('C3', 'Caf\\\'e9 \\u8364? grace')),
    bytesField(14, msg(bytesField(1, 'John Newton'), numField(5, 1779), numField(6, 22025)))
  )
}

describe('ProPresenter 7', () => {
  it('walks protobuf fields and finds RTF anywhere', () => {
    const f = pbFields(msg(numField(1, 300), bytesField(2, 'hi')))
    expect(f).toEqual([
      { field: 1, wire: 0, num: 300 },
      { field: 2, wire: 2, bytes: strToU8('hi') }
    ])
    expect(findRtf(proSong())).toHaveLength(3)
  })

  it('reads a song with groups, arrangement and CCLI details', () => {
    const data = proSong()
    expect(looksLikePro7(data)).toBe(true)
    expect(looksLikePro7(strToU8('<RVPresentationDocument/>'))).toBe(false)
    const s = parsePro7(data, 'Amazing Grace.pro')
    expect(s.title).toBe('Amazing Grace')
    expect(s.author).toBe('John Newton')
    expect(s.copyright).toBe('© 1779')
    expect(s.ccli).toBe('22025')
    expect(s.lyrics).toContain('Amazing grace, how sweet\nthe sound\nThat saved a wretch\nlike me')
    expect(s.lyrics).toContain('Café € grace')
    expect(s.lyrics.indexOf('Verse')).toBeLessThan(s.lyrics.indexOf('Chorus'))
    expect(s.arrangement.split(' ')).toHaveLength(3)
    expect(s.arrangement.split(' ')[0]).toBe(s.arrangement.split(' ')[2])
  })

  it('falls back to one part per slide when there are no groups', () => {
    const data = msg(bytesField(3, 'Plain'), bytesField(13, cue('A', 'Line one')), bytesField(13, cue('B', 'Line two')))
    const s = parsePro7(data, 'x.pro')
    expect(s.lyrics).toMatch(/Line one[\s\S]*Line two/)
    expect(s.arrangement).toBe('')
  })

  it('reads .pro and .proBundle files through the other-programs import', () => {
    const bundle = zipSync({ 'Amazing Grace.pro': proSong(), 'media/bg.jpg': new Uint8Array([1, 2, 3]) })
    expect(parseProBundle(bundle)[0].title).toBe('Amazing Grace')
    const res = parseAppFiles([
      { name: 'a.pro', data: proSong() },
      { name: 'b.proBundle', data: bundle },
      { name: 'c.pro', data: strToU8('\u0000junk') }
    ])
    expect(res[0].songs[0].title).toBe('Amazing Grace')
    expect(res[1].songs[0].title).toBe('Amazing Grace')
    expect(res[2].error).toMatch(/ProPresenter/)
  })
})

// ---------------------------------------------------------------- SWORD

/** Index of a verse in a SWORD testament file, worked out by hand from the KJV layout. */
function swordIndex(bookIndex: number, chapter: number, verse: number): number {
  const nt = bookIndex >= 39
  const books = nt ? BOOKS.slice(39) : BOOKS.slice(0, 39)
  let chapterCursor = nt ? BOOKS.slice(0, 39).reduce((n, b) => n + b.chapters, 0) : 0
  let offset = 1
  for (const b of books) {
    offset++
    for (let c = 1; c <= b.chapters; c++) {
      offset++
      if (b === BOOKS[bookIndex] && c === chapter) return offset + verse
      offset += KJV_VERSES[chapterCursor++]
    }
  }
  throw new Error('not found')
}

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
  sv.setUint32(0, 0, true)
  sv.setUint32(4, block.length, true)
  sv.setUint32(8, at, true)
  return { bzs, bzv, bzz: block }
}

function swordZip(conf: string, ot: Map<number, string>, nt: Map<number, string>, dir = 'modules/texts/ztext/test/'): Uint8Array {
  const o = zTextTestament(ot)
  const n = zTextTestament(nt)
  return zipSync({
    'mods.d/test.conf': strToU8(conf),
    [`${dir}ot.bzs`]: o.bzs,
    [`${dir}ot.bzv`]: o.bzv,
    [`${dir}ot.bzz`]: o.bzz,
    [`${dir}nt.bzs`]: n.bzs,
    [`${dir}nt.bzv`]: n.bzv,
    [`${dir}nt.bzz`]: n.bzz
  })
}

const CONF = `[TestKJV]
DataPath=./modules/texts/ztext/test/
ModDrv=zText
SourceType=OSIS
Encoding=UTF-8
CompressType=ZIP
BlockType=BOOK
Versification=KJV
Description=Test King James Version
Lang=en
DistributionLicense=Public Domain
`

describe('SWORD Bible modules', () => {
  it('has the KJV verse layout SWORD uses', () => {
    expect(KJV_VERSES).toHaveLength(BOOKS.reduce((n, b) => n + b.chapters, 0))
    expect(KJV_VERSES.reduce((a, b) => a + b, 0)).toBe(31102)
    expect(swordIndex(0, 1, 1)).toBe(4)
    expect(swordIndex(42, 3, 16)).toBe(3068)
  })

  it('reads the .conf file', () => {
    const c = parseSwordConf(CONF + 'About=Line one\\\nline two\n')
    expect(c.id).toBe('TestKJV')
    expect(c.values.moddrv).toBe('zText')
    expect(c.values.about).toBe('Line one\nline two')
  })

  it('strips OSIS, GBF and ThML markup', () => {
    expect(cleanVerseMarkup('<title type="x-preverse">The Creation</title><w lemma="strong:H07225">In the beginning</w> God<note type="study">a note</note> created &amp; made.')).toBe(
      'In the beginning God created & made.'
    )
    expect(cleanVerseMarkup('In the beginning<RF>a note<Rf> <WH7225>God<FI>created<Fi>')).toBe('In the beginning Godcreated')
    expect(cleanVerseMarkup('For God<note>ThML note</note> so <sync type="Strongs" value="G25"/>loved')).toBe('For God so loved')
  })

  it('reads a compressed (zText) module with Old and New Testaments', () => {
    const ot = new Map([
      [swordIndex(0, 1, 1), '<title type="section">The Creation</title><w lemma="strong:H07225">In the beginning</w> God created the heaven and the earth.'],
      [swordIndex(0, 1, 2), 'And the earth was without form<note type="x-study">Or, empty</note>, and void.']
    ])
    const nt = new Map([
      [swordIndex(42, 3, 16), 'For God so loved the world'],
      [swordIndex(65, 22, 21), 'The grace of our Lord Jesus Christ be with you all. Amen.']
    ])
    const zip = swordZip(CONF, ot, nt)
    const b = parseBibleFiles([{ name: 'TestKJV.zip', data: zip }])
    expect(b.meta).toMatchObject({ name: 'Test King James Version', abbreviation: 'TestKJV', language: 'en', copyright: 'Public Domain' })
    expect(b.books.map((x) => x.code)).toEqual(['GEN', 'JHN', 'REV'])
    expect(b.books[0].verses).toEqual([
      { chapter: 1, verse: 1, text: 'In the beginning God created the heaven and the earth.' },
      { chapter: 1, verse: 2, text: 'And the earth was without form, and void.' }
    ])
    expect(b.books[1].verses[0]).toEqual({ chapter: 3, verse: 16, text: 'For God so loved the world' })
    expect(b.books[2].verses[0].chapter).toBe(22)
  })

  it('reads an uncompressed (RawText) module', () => {
    const text = strToU8('In the beginning')
    const vss = new Uint8Array(6 * 5)
    new DataView(vss.buffer).setUint32(4 * 6, 0, true)
    new DataView(vss.buffer).setUint16(4 * 6 + 4, text.length, true)
    const conf = CONF.replace('ModDrv=zText', 'ModDrv=RawText').replace('ztext', 'rawtext')
    const files = unzipSync(zipSync({ 'mods.d/t.conf': strToU8(conf), 'modules/texts/rawtext/test/ot': text, 'modules/texts/rawtext/test/ot.vss': vss }))
    const b = parseSword(Object.entries(files).map(([name, data]) => ({ name, data })))
    expect(b.books[0].verses[0]).toEqual({ chapter: 1, verse: 1, text: 'In the beginning' })
  })

  it('explains locked modules, other verse numbering and non-Bible modules', () => {
    const one = new Map([[4, 'x']])
    expect(() => parseBibleFiles([{ name: 'a.zip', data: swordZip(CONF + 'CipherKey=\n', one, one) }])).toThrow(/locked/)
    expect(() => parseBibleFiles([{ name: 'a.zip', data: swordZip(CONF.replace('Versification=KJV', 'Versification=Elvish'), one, one) }])).toThrow(/Elvish/)
    expect(() => parseBibleFiles([{ name: 'a.zip', data: swordZip(CONF.replace('ModDrv=zText', 'ModDrv=zCom'), one, one) }])).toThrow(/not a Bible/)
  })
})

// ---------------------------------------------------------------- OpenLP and FreeShow Bibles

function openLpBible(): Uint8Array {
  return sqliteBytes((d) => {
    d.exec(`CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE book (id INTEGER PRIMARY KEY, book_reference_id INTEGER, testament_reference_id INTEGER, name TEXT);
      CREATE TABLE verse (id INTEGER PRIMARY KEY, book_id INTEGER, chapter INTEGER, verse INTEGER, text TEXT);
      INSERT INTO metadata VALUES ('name', 'World English Bible'), ('copyright', 'Public Domain'), ('permissions', '');
      INSERT INTO book VALUES (1, 1, 1, 'Genesis'), (2, 43, 2, 'Juan');
      INSERT INTO verse VALUES (1, 2, 3, 16, 'For God so loved the world.'), (2, 1, 1, 1, 'In the beginning, God created the heavens and the earth.');`)
  })
}

describe('OpenLP and FreeShow Bibles', () => {
  it('reads an OpenLP Bible database', () => {
    const b = parseOpenLpBible(openLpBible(), 'WEB.sqlite')
    expect(b.meta.name).toBe('World English Bible')
    expect(b.meta.copyright).toBe('Public Domain')
    expect(b.books.map((x) => [x.code, x.name])).toEqual([
      ['GEN', 'Genesis'],
      ['JHN', 'Juan']
    ])
    expect(parseBibleFiles([{ name: 'WEB.sqlite', data: openLpBible() }]).books).toHaveLength(2)
  })

  it('reads a FreeShow Bible', () => {
    const fsb = JSON.stringify([
      'abc',
      {
        name: 'Test FS Bible',
        metadata: { copyright: 'CC0' },
        books: [{ number: 43, name: 'John', chapters: [{ number: 3, verses: [{ number: 16, text: 'For God <i>so</i> loved' }] }] }]
      }
    ])
    const b = parseFreeShowBible(fsb)
    expect(b.meta).toMatchObject({ name: 'Test FS Bible', copyright: 'CC0' })
    expect(b.books[0]).toMatchObject({ code: 'JHN', verses: [{ chapter: 3, verse: 16, text: 'For God so loved' }] })
    expect(parseBibleFiles([{ name: 'x.fsb', data: strToU8(fsb) }]).meta.name).toBe('Test FS Bible')
  })

  it('treats Bible files dropped on the window as Bibles', () => {
    const imp = new Importer(db(), fakeBibles(), tmp())
    const fromSongs = imp.previewSongs([{ name: 'WEB.sqlite', data: openLpBible() }])
    expect(fromSongs.kind).toBe('bible')
    expect(fromSongs.bible).toMatchObject({ name: 'World English Bible', books: 2, verses: 2 })
    const fromApps = imp.previewApps([{ name: 'WEB.sqlite', data: openLpBible() }])
    expect(fromApps.kind).toBe('bible')
    const sword = imp.previewSongs([{ name: 'kjv.zip', data: swordZip(CONF, new Map([[4, 'In the beginning']]), new Map([[4, 'The book']])) }])
    expect(sword.bible).toMatchObject({ name: 'Test King James Version', books: 2 })
  })
})

// ---------------------------------------------------------------- EasyWorship schedules

const ewRtf = (text: string) => `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Tahoma;}}\\pard ${text.replace(/\n/g, '\\par ')}}`

function ewSchedule(): Uint8Array {
  const main = sqliteBytes((d) => {
    d.exec(`CREATE TABLE presentation (rowid INTEGER PRIMARY KEY, title TEXT, author TEXT, copyright TEXT, reference_number TEXT, presentation_type TEXT, order_index INTEGER);
      CREATE TABLE slide (rowid INTEGER PRIMARY KEY, presentation_id INTEGER, title TEXT, order_index INTEGER);
      CREATE TABLE element (rowid INTEGER PRIMARY KEY, slide_id INTEGER, element_type TEXT, content TEXT, order_index INTEGER);`)
    const p = d.prepare('INSERT INTO presentation VALUES (?, ?, ?, ?, ?, ?, ?)')
    p.run(1, 'Blessed Assurance', 'Fanny Crosby', 'Public Domain', '22324', 'song', 2)
    p.run(2, 'Holy, Holy, Holy', 'Reginald Heber', 'Public Domain', '', 'song', 1)
    p.run(3, 'John 3:16', '', '', '', 'scripture', 3)
    p.run(4, 'Holy, Holy, Holy', 'Reginald Heber', 'Public Domain', '', 'song', 4)
    const s = d.prepare('INSERT INTO slide VALUES (?, ?, ?, ?)')
    const e = d.prepare('INSERT INTO element VALUES (?, ?, ?, ?, ?)')
    let id = 1
    const add = (pres: number, title: string, order: number, words: string) => {
      s.run(id, pres, title, order)
      e.run(id, id, 'text', ewRtf(words), 0)
      id++
    }
    add(1, 'Verse 1', 0, 'Blessed assurance, Jesus is mine\nO what a foretaste of glory divine')
    add(1, 'Chorus', 1, 'This is my story, this is my song')
    add(2, 'Verse 1', 0, 'Holy, holy, holy\nLord God Almighty')
    add(3, '', 0, 'For God so loved the world')
    add(4, 'Verse 1', 0, 'Holy, holy, holy\nLord God Almighty')
  })
  return zipSync({ 'main.db': main, 'resources/bg.jpg': new Uint8Array([1, 2, 3]) })
}

describe('EasyWorship schedules', () => {
  it('reads the songs in schedule order and keeps Bible passages', () => {
    const s = parseEasyWorshipSchedule(ewSchedule(), 'Sunday 21 Dec.ewsx')
    expect(s.name).toBe('Sunday 21 Dec')
    expect(s.songs.map((x) => x.title)).toEqual(['Holy, Holy, Holy', 'Blessed Assurance'])
    expect(s.order).toEqual([0, 1, 0])
    expect(s.skipped).toEqual([])
    expect(s.entries.map((e) => e.kind)).toEqual(['song', 'song', 'bible', 'song'])
    expect(s.entries[2]).toMatchObject({ title: 'John 3:16', reference: 'John 3:16', slides: ['For God so loved the world'] })
    const ba = s.songs[1]
    expect(ba).toMatchObject({ author: 'Fanny Crosby', copyright: 'Public Domain', ccli: '22324' })
    expect(ba.lyrics).toMatch(/Verse 1[\s\S]*Blessed assurance, Jesus is mine\nO what a foretaste of glory divine[\s\S]*Chorus[\s\S]*This is my story/)
  })

  it('explains a schedule it does not understand', () => {
    const odd = zipSync({ 'main.db': sqliteBytes((d) => d.exec('CREATE TABLE stuff (a TEXT)')) })
    expect(() => parseEasyWorshipSchedule(odd, 'x.ewsx')).toThrow(/could not find the songs[\s\S]*stuff/)
    expect(() => parseEasyWorshipSchedule(zipSync({ 'readme.txt': strToU8('hi') }), 'x.ewsx')).toThrow(/no schedule/)
    expect(() => parseEasyWorshipSchedule(strToU8('not a zip'), 'x.ewsx')).toThrow(/could not be opened/)
  })

  it('brings in the songs and makes the service list, using songs already in the library, and undoes both', async () => {
    const d = db()
    const imp = new Importer(d, fakeBibles(), tmp())
    // Already in the library: the import leaves it unticked and the service uses this copy.
    const old = saveSong(d, { title: 'Holy, Holy, Holy', author: '', copyright: '', ccli: '', tags: '', lyrics: 'Verse 1\nHoly, holy, holy\nLord God Almighty', arrangement: '', linesPerSlide: 2 })
    const before = listServices(d).length
    const preview = imp.previewApps([{ name: '/x/Sunday 21 Dec.ewsx', data: ewSchedule() }])
    expect(preview.service).toMatchObject({ name: 'Sunday 21 Dec', items: 4, skipped: [] })
    // The background picture inside the schedule comes along too.
    expect(preview.backgrounds).toBe(1)
    expect(preview.songs.map((s) => s.status)).toEqual(['duplicate', 'new'])
    const batch = await imp.commit(preview.id, preview.songs.filter((s) => s.status === 'new').map((s) => s.key))
    expect(batch.count).toBe(1)
    expect(batch.serviceId).toBeTruthy()
    const items = serviceItems(d, batch.serviceId!)
    // No Bible in this library: the passage comes in as typed slides with the schedule's own words.
    expect(items.map((i) => i.title)).toEqual(['Holy, Holy, Holy', 'Blessed Assurance', 'John 3:16', 'Holy, Holy, Holy'])
    expect(items[2].ref).toEqual({ kind: 'text', title: 'John 3:16', slides: ['For God so loved the world'] })
    expect(items[0].ref).toEqual({ kind: 'song', songId: old.id })
    expect(getSong(d, (items[1].ref as { songId: number }).songId)!.title).toBe('Blessed Assurance')
    expect(listServices(d)).toHaveLength(before + 1)
    imp.undo(batch.id)
    expect(listServices(d)).toHaveLength(before)
    expect(searchSongs(d, 'assurance')).toHaveLength(0)
  })
})

// ---------------------------------------------------------------- videos in PowerPoint

const SERMON = path.join(__dirname, 'fixtures', 'sermon.pptx')
const FAKE_MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 9, 9, 9])

const videoPic = (id: number, attrs: string) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Video ${id}"/><p:cNvPicPr/><p:nvPr><a:videoFile ${attrs}/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rIdM"/></p:ext></p:extLst></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="rIdP"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic>`

/** The sermon deck with an embedded video on slide 3, a linked one on slide 2 and one on the hidden slide 4. */
function sermonWithVideos(): string {
  const files = unzipSync(new Uint8Array(fs.readFileSync(SERMON)))
  const addPic = (slide: number, pic: string, rels: string) => {
    const xml = new TextDecoder().decode(files[`ppt/slides/slide${slide}.xml`]).replace('</p:spTree>', pic + '</p:spTree>')
    files[`ppt/slides/slide${slide}.xml`] = strToU8(xml)
    const relPath = `ppt/slides/_rels/slide${slide}.xml.rels`
    files[relPath] = strToU8(new TextDecoder().decode(files[relPath]).replace('</Relationships>', rels + '</Relationships>'))
  }
  const T = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  files['ppt/media/media1.mp4'] = FAKE_MP4
  files['ppt/media/image9.png'] = new Uint8Array([137, 80, 78, 71])
  addPic(
    3,
    videoPic(20, 'r:link="rIdV"'),
    `<Relationship Id="rIdV" Type="${T}/video" Target="../media/media1.mp4"/><Relationship Id="rIdM" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="../media/media1.mp4"/><Relationship Id="rIdP" Type="${T}/image" Target="../media/image9.png"/>`
  )
  addPic(
    2,
    videoPic(21, 'r:link="rIdV"'),
    `<Relationship Id="rIdV" Type="${T}/video" Target="file:///C:/Users/Pastor/Videos/Welcome%20loop.mp4" TargetMode="External"/><Relationship Id="rIdM" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="file:///C:/Users/Pastor/Videos/Welcome%20loop.mp4" TargetMode="External"/><Relationship Id="rIdP" Type="${T}/image" Target="../media/image9.png"/>`
  )
  addPic(4, videoPic(22, 'r:link="rIdV"'), `<Relationship Id="rIdV" Type="${T}/video" Target="../media/media1.mp4"/><Relationship Id="rIdM" Type="${T}/video" Target="../media/media1.mp4"/>`)
  const file = path.join(tmp(), 'sermon video.pptx')
  fs.writeFileSync(file, zipSync(files))
  return file
}

describe('videos in PowerPoint files', () => {
  it('finds embedded and linked videos on each slide', () => {
    const deck = readPptx(new Uint8Array(fs.readFileSync(sermonWithVideos())))
    expect(deckVideos(deck)).toEqual([
      { slide: 2, name: 'Welcome loop.mp4', problem: 'linked' },
      { slide: 3, path: 'ppt/media/media1.mp4', name: 'media1.mp4' },
      { slide: 4, path: 'ppt/media/media1.mp4', name: 'media1.mp4' }
    ])
  })

  it('copies the video into Media and makes its slide play it, in words and in pictures', async () => {
    const d = db()
    const media = tmp()
    const maker: PictureMaker = {
      tools: async () => ['zamar'],
      toPptx: async () => null,
      pictures: async (_f, _t, deck) => deck!.slides.filter((s) => !s.hidden).map((_, i) => new Uint8Array([137, 80, 78, 71, i]))
    }
    const imp = new Importer(d, fakeBibles(), media, maker)
    const preview = await imp.previewPresentation(sermonWithVideos())
    expect(preview.presentation!.videos).toEqual({ count: 1, missing: ['Welcome loop.mp4'] })
    const batch = await imp.commit(preview.id, [], { words: true, pictures: true, tool: 'zamar' })
    expect(batch.notes).toEqual(expect.arrayContaining(['videoLinked:Welcome loop.mp4', 'videos:1']))
    const videos = d.prepare("SELECT file, name FROM media WHERE kind = 'video'").all() as { file: string; name: string }[]
    expect(videos).toHaveLength(1)
    expect(videos[0].file).toMatch(/\.mp4$/)
    expect(fs.readFileSync(path.join(media, videos[0].file))).toEqual(Buffer.from(FAKE_MP4))
    const shows = searchPresentations(d, '')
    expect(shows).toHaveLength(2)
    for (const show of shows) {
      expect(show.thumb ?? '').not.toMatch(/\.mp4$/)
      const item = buildItem(d, fakeBibles(), { kind: 'presentation', presentationId: show.id }, DEFAULT_THEME)!
      expect(item.slides).toHaveLength(3)
      expect(item.slides[2].content).toEqual({ kind: 'video', file: videos[0].file, loop: false, sound: true })
      expect(item.slides[1].content.kind).not.toBe('video')
    }
  })
})
