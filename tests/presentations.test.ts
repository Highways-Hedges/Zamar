import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { migrate } from '../src/main/migrations'
import { readPptx } from '../src/main/importers/pptx'
import { deckWords, docxText, parseDocxSong } from '../src/main/importers/deck-words'
import { slideHtml } from '../src/main/importers/deck-html'
import { parseAppFiles, parseFreeShow, parseOpenLpDatabase, parseOpenLpService, parseProPresenter, rtfToText } from '../src/main/importers/apps'
import { parseBeblia, parseBibleFiles } from '../src/main/importers/bibles'
import { Importer, type PictureMaker } from '../src/main/import'
import { buildItem } from '../src/main/items'
import { searchPresentations } from '../src/main/presentations'
import { getSong, searchSongs } from '../src/main/songs'
import type { BibleStore } from '../src/main/bibles'
import { DEFAULT_THEME } from '../src/shared/types'

const fixture = (f: string) => path.join(__dirname, 'fixtures', f)
const bytes = (f: string) => new Uint8Array(fs.readFileSync(fixture(f)))
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-test-'))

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

describe('libraries opened by a test build', () => {
  it('gains the missing table whichever test build made it', () => {
    for (const made of ['presentations', 'media']) {
      const d = new DatabaseSync(':memory:')
      d.exec(`CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE ${made} (id INTEGER PRIMARY KEY, title TEXT, created_at TEXT); PRAGMA user_version = 2`)
      // Up to change 3: later changes expect the real tables this fake library lacks.
      migrate(d, undefined, 3)
      const tables = (d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name)
      expect(tables).toContain('presentations')
      expect(tables).toContain('media')
    }
  })
})

describe('PowerPoint words', () => {
  it('turns an unlabelled lyric deck into a song with a chorus and order', () => {
    const deck = readPptx(bytes('song.pptx'))
    expect(deck.slides).toHaveLength(6)
    const w = deckWords(deck, 'song.pptx')
    expect(w.kind).toBe('song')
    if (w.kind !== 'song') return
    expect(w.song.title).toBe('Be Thou My Vision')
    expect(w.song.copyright).toBe('Words: Irish hymn, public domain')
    expect(w.song.lyrics).toContain('[Chorus]\nThou my best thought, by day or by night')
    expect(w.song.arrangement).toBe('V1 C V2 C')
    expect(w.song.linesPerSlide).toBe(2)
  })

  it('uses Verse and Chorus labels written on the slides', () => {
    const w = deckWords(readPptx(bytes('labelled.pptx')), 'Amazing Grace.pptx')
    expect(w.kind).toBe('song')
    if (w.kind !== 'song') return
    expect(w.song.title).toBe('Amazing Grace')
    expect(w.song.lyrics.startsWith('[Verse 1]\nAmazing grace how sweet the sound')).toBe(true)
    expect(w.song.lyrics).not.toMatch(/^Chorus$/m)
    expect(w.song.arrangement).toBe('V1 C V2 C')
  })

  it('keeps a sermon as slides, skips hidden slides and reads notes', () => {
    const deck = readPptx(bytes('sermon.pptx'))
    expect(deck.slides.map((s) => s.hidden)).toEqual([false, false, false, true])
    expect(deck.slides[1].lines).toEqual(['Three promises', 'He leads me', 'He restores my soul', 'He is with me'])
    expect(deck.slides[1].notes).toBe('Pause here and read verse 4.')
    expect(deck.slides[2].shapes.some((s) => s.picture === 'ppt/media/image1.png')).toBe(true)
    const w = deckWords(deck, 'sermon.pptx')
    expect(w.kind).toBe('slides')
    if (w.kind === 'slides') expect(w.slides).toHaveLength(3)
  })

  it('reads inherited title sizes and theme colours for drawing', () => {
    const deck = readPptx(bytes('sermon.pptx'))
    const title = deck.slides[0].shapes.find((s) => s.placeholder === 'ctrTitle')!
    expect(title.text!.size).toBe(44)
    expect(title.w).toBeGreaterThan(0)
    const html = slideHtml(deck, deck.slides[2], 1920, (p) => `file:///x/${p}`)
    expect(html).toContain('Green pastures')
    expect(html).toContain('file:///x/ppt/media/image1.png')
    expect(html).toContain('width:1920px;height:1440px')
  })

  it('rejects files that are not PowerPoint', () => {
    expect(() => readPptx(new Uint8Array([1, 2, 3]))).toThrow(/could not be opened/)
    expect(() => readPptx(zipSync({ 'a.txt': strToU8('x') }))).toThrow(/not a PowerPoint/)
  })
})

describe('Word', () => {
  it('reads paragraphs and makes a song', () => {
    expect(docxText(bytes('song.docx'))).toContain('Holy, holy, holy! Lord God Almighty!')
    const s = parseDocxSong(bytes('song.docx'), 'song.docx')
    expect(s.title).toBe('Holy Holy Holy')
    expect(s.lyrics).toContain('[Verse 1]\nHoly, holy, holy! Lord God Almighty!')
    expect(s.lyrics).toContain('[Chorus]')
  })
})

describe('other worship programs', () => {
  it('RTF to text', () => {
    expect(rtfToText('{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Verse 1\\par Caf\\\'e9 \\u8212? line\\line two}')).toBe('Verse 1\nCafé — line\ntwo')
  })

  it('OpenLP song database', () => {
    const data = sqliteBytes((d) => {
      d.exec(`CREATE TABLE songs (id INTEGER PRIMARY KEY, title TEXT, lyrics TEXT, verse_order TEXT, copyright TEXT, ccli_number TEXT);
        CREATE TABLE authors (id INTEGER PRIMARY KEY, display_name TEXT);
        CREATE TABLE authors_songs (author_id INTEGER, song_id INTEGER);`)
      const xml = `<?xml version='1.0' encoding='UTF-8'?><song version="1.0"><lyrics><verse type="v" label="1"><![CDATA[Amazing grace how sweet the sound
That {st}saved{/st} a wretch like me]]></verse><verse type="c" label="1"><![CDATA[My chains are gone]]></verse></lyrics></song>`
      d.prepare('INSERT INTO songs VALUES (1, ?, ?, ?, ?, ?)').run('Amazing Grace', xml, 'v1 c1 v1 c1', 'Public domain', '22025')
      d.exec(`INSERT INTO authors VALUES (1, 'John Newton'); INSERT INTO authors_songs VALUES (1, 1);`)
    })
    const [s] = parseOpenLpDatabase(data)
    expect(s.title).toBe('Amazing Grace')
    expect(s.author).toBe('John Newton')
    expect(s.ccli).toBe('22025')
    expect(s.lyrics).toBe('[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\n[Chorus]\nMy chains are gone')
    expect(s.arrangement).toBe('V1 C V1 C')
    // Chosen through the general entry point too.
    expect(parseAppFiles([{ name: 'songs.sqlite', data }])[0].songs).toHaveLength(1)
  })

  it('OpenLP service file', () => {
    const osj = JSON.stringify([
      { openlp_core: { lite_service: false } },
      {
        serviceitem: {
          header: { name: 'songs', title: 'It Is Well', footer: ['It Is Well', '© Public domain'] },
          data: [
            { raw_slide: 'When peace like a river\nAttendeth my way', verseTag: 'V1' },
            { raw_slide: 'It is well\nWith my soul', verseTag: 'C1' }
          ]
        }
      },
      { serviceitem: { header: { name: 'bibles', title: 'John 3:16' }, data: [] } }
    ])
    const songs = parseOpenLpService(zipSync({ 'service_data.osj': strToU8(osj) }))
    expect(songs).toHaveLength(1)
    expect(songs[0].title).toBe('It Is Well')
    expect(songs[0].lyrics).toBe('[Verse 1]\nWhen peace like a river\nAttendeth my way\n\n[Chorus]\nIt is well\nWith my soul')
    expect(songs[0].copyright).toBe('© Public domain')
  })

  it('FreeShow .show', () => {
    const show = [
      'abc',
      {
        name: 'blessed assurance',
        meta: { title: 'Blessed Assurance', author: 'Fanny Crosby', CCLI: '22324' },
        settings: { activeLayout: 'L' },
        slides: {
          a: { group: 'Verse', globalGroup: 'verse', children: ['a2'], items: [{ lines: [{ text: [{ value: 'Blessed assurance' }] }, { text: [{ value: 'Jesus is mine' }] }] }] },
          a2: { group: null, items: [{ lines: [{ text: [{ value: 'O what a foretaste' }] }] }] },
          b: { group: 'Chorus', globalGroup: 'chorus', items: [{ lines: [{ text: [{ value: 'This is my story' }] }] }] }
        },
        layouts: { L: { name: 'Default', slides: [{ id: 'a' }, { id: 'b' }, { id: 'b' }] } }
      }
    ]
    const s = parseFreeShow(JSON.stringify(show), 'x.show')
    expect(s.title).toBe('Blessed Assurance')
    expect(s.ccli).toBe('22324')
    expect(s.lyrics).toBe('[Verse 1]\nBlessed assurance\nJesus is mine\nO what a foretaste\n\n[Chorus]\nThis is my story')
    expect(s.arrangement).toBe('V1 C C')
  })

  it('ProPresenter 6', () => {
    const b64 = (t: string) => Buffer.from(t, 'utf8').toString('base64')
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<RVPresentationDocument versionNumber="600" CCLISongTitle="Holy Holy Holy" CCLIAuthor="Reginald Heber" CCLICopyrightYear="1826" CCLISongNumber="1156">
 <array rvXMLIvarName="groups">
  <RVSlideGrouping name="Verse 1" uuid="G1"><array rvXMLIvarName="slides"><RVDisplaySlide enabled="true"><array rvXMLIvarName="displayElements">
   <RVTextElement><NSString rvXMLIvarName="PlainText">${b64('Holy, holy, holy\nLord God Almighty')}</NSString></RVTextElement>
  </array></RVDisplaySlide></array></RVSlideGrouping>
  <RVSlideGrouping name="Chorus" uuid="G2"><array rvXMLIvarName="slides"><RVDisplaySlide enabled="true"><array rvXMLIvarName="displayElements">
   <RVTextElement><NSString rvXMLIvarName="RTFData">${b64('{\\rtf1\\ansi Merciful\\par and mighty}')}</NSString></RVTextElement>
  </array></RVDisplaySlide></array></RVSlideGrouping>
 </array>
 <array rvXMLIvarName="arrangements"><RVSongArrangement name="Main"><array rvXMLIvarName="groupIDs"><NSMutableString>G1</NSMutableString><NSMutableString>G2</NSMutableString><NSMutableString>G1</NSMutableString></array></RVSongArrangement></array>
</RVPresentationDocument>`
    const s = parseProPresenter(xml, 'holy.pro6')
    expect(s.title).toBe('Holy Holy Holy')
    expect(s.copyright).toBe('© 1826')
    expect(s.lyrics).toBe('[Verse 1]\nHoly, holy, holy\nLord God Almighty\n\n[Chorus]\nMerciful\nand mighty')
    expect(s.arrangement).toBe('V1 C V1')
    expect(() => parseProPresenter('\u0000binary', 'x.pro')).toThrow(/ProPresenter 7/)
  })

  it('EasyWorship needs both databases', () => {
    const songs = sqliteBytes((d) => {
      d.exec('CREATE TABLE song (rowid INTEGER PRIMARY KEY, title TEXT, author TEXT, copyright TEXT, reference_number TEXT)')
      d.exec("INSERT INTO song VALUES (7, 'Great Is Thy Faithfulness', 'Thomas Chisholm', '© 1923 Hope Publishing', '18723')")
    })
    const words = sqliteBytes((d) => {
      d.exec('CREATE TABLE word (rowid INTEGER PRIMARY KEY, song_id INTEGER, words TEXT)')
      d.prepare('INSERT INTO word VALUES (1, 7, ?)').run('{\\rtf1\\ansi Verse 1\\par Great is Thy faithfulness\\par O God my Father\\par\\par Chorus\\par Great is Thy faithfulness\\par}')
    })
    const res = parseAppFiles([
      { name: '/x/Songs.db', data: songs },
      { name: '/x/SongWords.db', data: words }
    ])
    expect(res).toHaveLength(1)
    const s = res[0].songs[0]
    expect(s.title).toBe('Great Is Thy Faithfulness')
    expect(s.ccli).toBe('18723')
    expect(s.lyrics).toBe('[Verse 1]\nGreat is Thy faithfulness\nO God my Father\n\n[Chorus]\nGreat is Thy faithfulness')
    expect(parseAppFiles([{ name: 'Songs.db', data: songs }])[0].error).toMatch(/SongWords\.db/)
  })
})

describe('Beblia Bible', () => {
  it('reads books by number', () => {
    const xml = `<?xml version="1.0"?><bible translation="Test Bible" status="Public Domain"><testament name="New"><book number="43"><chapter number="3"><verse number="16">For God so loved the world</verse></chapter></book></testament></bible>`
    const b = parseBeblia(xml)
    expect(b.meta.name).toBe('Test Bible')
    expect(b.books[0].code).toBe('JHN')
    expect(b.books[0].verses[0]).toEqual({ chapter: 3, verse: 16, text: 'For God so loved the world' })
    expect(parseBibleFiles([{ name: 'b.xml', data: strToU8(xml) }]).books[0].code).toBe('JHN')
  })
})

describe('bringing in a presentation', () => {
  const fakeMaker = (calls: string[]): PictureMaker => ({
    tools: async () => ['powerpoint', 'zamar'],
    toPptx: async () => null,
    pictures: async (_file, tool, deck, onProgress) => {
      calls.push(tool)
      if (tool === 'powerpoint') throw new Error('PowerPoint is busy')
      const n = deck!.slides.filter((s) => !s.hidden).length
      onProgress(n, n)
      return Array.from({ length: n }, (_, i) => new Uint8Array([137, 80, 78, 71, i]))
    }
  })

  it('makes a song and a picture slide show, falls back to the next tool, and undoes both', async () => {
    const d = db()
    const media = tmp()
    const calls: string[] = []
    const imp = new Importer(d, {} as BibleStore, media, fakeMaker(calls))
    const preview = await imp.previewPresentation(fixture('song.pptx'))
    expect(preview.presentation!.words).toMatchObject({ kind: 'song', title: 'Be Thou My Vision', parts: 'V1 C V2 C' })
    expect(preview.presentation!.slides).toBe(6)
    expect(preview.presentation!.remembered).toEqual({ words: true, pictures: false })
    const progress: number[] = []
    const batch = await imp.commit(preview.id, [], { words: true, pictures: true, tool: 'powerpoint' }, (done) => progress.push(done))
    expect(calls).toEqual(['powerpoint', 'zamar'])
    expect(batch.tool).toBe('zamar')
    expect(batch.count).toBe(2)
    expect(progress).toEqual([6])
    expect(searchSongs(d, 'vision')[0].title).toBe('Be Thou My Vision')
    const shows = searchPresentations(d, '')
    expect(shows).toHaveLength(1)
    expect(shows[0]).toMatchObject({ mode: 'pictures', slideCount: 6 })
    expect(fs.readdirSync(media)).toHaveLength(6)
    const item = buildItem(d, {} as BibleStore, { kind: 'presentation', presentationId: shows[0].id }, DEFAULT_THEME)!
    expect(item.slides[0].content).toEqual({ kind: 'image', file: shows[0].thumb })
    // The choice is remembered for the next time this file is brought in.
    const again = await imp.previewPresentation(fixture('song.pptx'))
    expect(again.presentation!.remembered).toEqual({ words: true, pictures: true })
    imp.undo(batch.id)
    expect(searchSongs(d, 'vision')).toHaveLength(0)
    expect(searchPresentations(d, '')).toHaveLength(0)
  })

  it('makes a words slide show from a sermon and finds it by its words', async () => {
    const d = db()
    const imp = new Importer(d, {} as BibleStore, tmp(), fakeMaker([]))
    const preview = await imp.previewPresentation(fixture('sermon.pptx'))
    expect(preview.presentation!.words.kind).toBe('slides')
    expect(preview.presentation!.hidden).toBe(1)
    await imp.commit(preview.id, [], { words: true, pictures: false })
    const [p] = searchPresentations(d, 'restores')
    expect(p).toMatchObject({ title: 'sermon', mode: 'words', slideCount: 3, firstLine: 'The Good Shepherd' })
    const item = buildItem(d, {} as BibleStore, { kind: 'presentation', presentationId: p.id }, DEFAULT_THEME)!
    expect(item.slides[1].content).toEqual({ kind: 'song', text: 'Three promises\nHe leads me\nHe restores my soul\nHe is with me' })
  })

  it('explains when a file needs a program that is not installed', async () => {
    const d = db()
    const dir = tmp()
    fs.writeFileSync(path.join(dir, 'old.ppt'), 'not really')
    const imp = new Importer(d, {} as BibleStore, dir, { tools: async () => [], toPptx: async () => null, pictures: async () => [] })
    const p = await imp.previewPresentation(path.join(dir, 'old.ppt'))
    expect(p.errors[0]).toMatch(/LibreOffice/)
    expect(getSong(d, 1)).toBeNull()
  })
})
