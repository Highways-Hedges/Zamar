// Bugs found in the December 2026 bug hunt, each pinned by a test.

import { describe, expect, it } from 'vitest'
import { parseReference } from '../src/shared/reference'
import fs from 'node:fs'
import path from 'node:path'
import { parseOpenSong, parseSongFile } from '../src/main/importers/songs'
import { DatabaseSync } from 'node:sqlite'
import os from 'node:os'
import { strToU8, zipSync } from 'fflate'
import { migrate } from '../src/main/migrations'
import { BibleStore } from '../src/main/bibles'
import { Importer } from '../src/main/import'
import { readOpenLpService } from '../src/main/importers/openlp-service'
import { parseHeader } from '../src/shared/song'
import { parsePlainText } from '../src/main/importers/songs'
import { saveSong, searchSongs } from '../src/main/songs'
import { writeBibleFile } from '../src/main/bible-file'

describe('verse references with a comma', () => {
  it('reads "3,16" as chapter and verse, as before', () => {
    expect(parseReference('John 3,16')).toEqual({ book: 'JHN', chapter: 3, verseStart: 16 })
    expect(parseReference('John 3,16-4,2')).toEqual({ book: 'JHN', chapter: 3, verseStart: 16, chapterEnd: 4, verseEnd: 2 })
  })
  it('does not read a list of verses as a passage running to another chapter', () => {
    expect(parseReference('John 3:16-18,20')).toBeNull()
    expect(parseReference('john 3:16–18, 20')).toBeNull()
    expect(parseReference('John 3:16,18')).toBeNull()
  })
})

describe('built-in script fonts', () => {
  it('gives every font the letters of its own script (the Hebrew font once had the Greek range)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../src/renderer/common/scriptFonts.css'), 'utf8')
    const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => m[1])
    expect(faces.length).toBeGreaterThan(10)
    for (const face of faces) {
      const url = /url\("([^"]+)"\)/.exec(face)![1]
      const range = /unicode-range:\s*([^;]+);/.exec(face)![1].trim()
      const [pkg, file] = url.split('/files/')
      const pkgDir = path.resolve(__dirname, '../node_modules', pkg)
      // The range the font's own package gives for this file.
      let want = ''
      for (const name of fs.readdirSync(pkgDir).filter((n) => n.endsWith('.css'))) {
        for (const b of fs.readFileSync(path.join(pkgDir, name), 'utf8').matchAll(/@font-face\s*{([^}]*)}/g)) {
          if (b[1].includes(file)) want = /unicode-range:\s*([^;]+);/.exec(b[1])![1].trim()
        }
      }
      expect(range, file).toBe(want)
    }
  })
})

const OPENSONG = `<?xml version="1.0" encoding="UTF-8"?>
<song><title>Blessed Assurance</title><author>Fanny Crosby</author><copyright>Public Domain</copyright>
<presentation>V1 C V2 C</presentation><ccli>22324</ccli><key>G</key>
<lyrics>[V1]
.G       C        G
 Blessed assurance, Jesus is mine
 O what a foretaste of glory divine
[C]
.D
 This is my story,|this is my song
;sing twice
 Praising my Sav_ior all the day long
[V2]
 Perfect submission, perfect delight
</lyrics></song>`

describe('OpenSong song files', () => {
  it('reads the words, chords, details and order', () => {
    // OpenSong files have no extension: the name is just the song's title.
    const song = parseSongFile('Blessed Assurance', OPENSONG)
    expect(song.title).toBe('Blessed Assurance')
    expect(song.author).toBe('Fanny Crosby')
    expect(song.ccli).toBe('22324')
    expect(song.key).toBe('G')
    expect(song.arrangement).toBe('V1 C V2 C')
    expect(song.lyrics).toBe(
      [
        '[Verse 1]',
        '[G]Blessed [C]assurance[G], Jesus is mine',
        'O what a foretaste of glory divine',
        '',
        '[Chorus]',
        '[D]This is my story,',
        'this is my song',
        'Praising my Savior all the day long',
        '',
        '[Verse 2]',
        'Perfect submission, perfect delight'
      ].join('\n')
    )
  })
  it('reads numbered verses that share one heading and one line of chords', () => {
    const song = parseOpenSong('<song><title>T</title><lyrics>[V]\n.G\n1Amazing grace\n2Twas grace\n[C]\n Praise</lyrics></song>')
    expect(song.lyrics).toBe('[Verse 1]\n[G]Amazing grace\n\n[Verse 2]\n[G]Twas grace\n\n[Chorus]\nPraise')
  })
  it('still reads OpenLyrics files, and plain words in a file with no extension', () => {
    expect(parseSongFile('a.xml', '<song xmlns="http://openlyrics.info/namespace/2009/song"><properties><titles><title>X</title></titles></properties><lyrics><verse name="v1"><lines>One</lines></verse></lyrics></song>').lyrics).toBe('[Verse 1]\nOne')
    expect(parseSongFile('My song', 'My song\n\nVerse 1\nOne\nTwo').lyrics).toBe('[Verse 1]\nOne\nTwo')
    expect(() => parseSongFile('thing', '\u0000\u0001binary')).toThrow()
  })
})

describe('section headings in other languages', () => {
  it('knows the headings Spanish, Portuguese, French and Italian song sheets use', () => {
    expect(parseHeader('Verso 1')).toMatchObject({ kind: 'V', num: 1 })
    expect(parseHeader('Estrofe 2')).toMatchObject({ kind: 'V', num: 2 })
    expect(parseHeader('Estribillo')).toMatchObject({ kind: 'C' })
    expect(parseHeader('Pré-Refrão')).toMatchObject({ kind: 'P' })
    expect(parseHeader('Pre-coro')).toMatchObject({ kind: 'P' })
    expect(parseHeader('Ponte')).toMatchObject({ kind: 'B' })
    expect(parseHeader('Pont')).toMatchObject({ kind: 'B' })
  })
  it('keeps "Verso 1" off the slide of a Spanish song', () => {
    const song = parsePlainText('Señor Te Necesito\n\nVerso 1\nSeñor te necesito\nCada hora aquí\n\nCoro\nTe necesito oh sí\n')
    expect(song.lyrics).toBe('[Verse 1]\nSeñor te necesito\nCada hora aquí\n\n[Chorus]\nTe necesito oh sí')
  })
})

describe('Bible files dropped on the window', () => {
  const importer = () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-hunt-'))
    return new Importer(d, new BibleStore(null, dir), dir)
  }
  const usfm = new Uint8Array(fs.readFileSync(path.resolve(__dirname, 'fixtures/43JHN.usfm')))
  const fixture = (name: string) => ({ name, data: new Uint8Array(fs.readFileSync(path.resolve(__dirname, 'fixtures', name))) })

  // Dropped files go through previewSongs: a Bible must come out as a Bible, not as songs that cannot be read.
  it('reads a USFM book, and a zip of USFM books, as a Bible', () => {
    expect(importer().previewSongs([{ name: '43JHN.usfm', data: usfm }]).bible?.books).toBe(1)
    expect(importer().previewSongs([{ name: 'eng-web_usfm.zip', data: zipSync({ '43JHN.usfm': usfm, 'copr.htm': strToU8('<p>Public domain</p>') }) }]).bible?.books).toBe(1)
  })
  it('reads OSIS and Zefania files as Bibles', () => {
    expect(importer().previewSongs([fixture('osis.xml')]).bible).toBeTruthy()
    expect(importer().previewSongs([fixture('zefania.xml')]).bible).toBeTruthy()
  })
  it('still reads a song in XML, and a zip of songs, as songs', () => {
    expect(importer().previewSongs([fixture('amazing.xml')]).songs[0].title).toBe('Amazing Grace')
    const p = importer().previewSongs([{ name: 'songs.zip', data: zipSync({ 'a.txt': strToU8('My song\n\nVerse 1\nOne\nTwo') }) }])
    expect(p.bible).toBeUndefined()
    expect(p.songs[0].status).toBe('new')
  })
})

describe('pictures in an OpenLP 3 service file', () => {
  it('are named by their file name, not by the checksum OpenLP stores them under', () => {
    const hash = 'a'.repeat(64)
    const osj = [
      { openlp_core: {} },
      { serviceitem: { header: { name: 'images', plugin: 'images', title: 'Images' }, data: [{ title: 'Harvest_field.jpg', path: '/home/u/Harvest_field.jpg', file_hash: hash }] } }
    ]
    const list = readOpenLpService(zipSync({ 'service_data.osj': strToU8(JSON.stringify(osj)), [`${hash}.jpg`]: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]) }), 'x.osz')
    expect(list.entries).toHaveLength(1)
    expect(list.entries[0]).toMatchObject({ kind: 'media', media: { name: 'Harvest field', ext: 'jpg' } })
  })
})

describe('OpenLyrics chords', () => {
  it('keeps the chords for the band instead of dropping them', () => {
    const xml = '<song xmlns="http://openlyrics.info/namespace/2009/song"><properties><titles><title>X</title></titles></properties><lyrics><verse name="v1"><lines><chord name="D"/>Be Thou my <chord root="G" bass="B"/>vision<br/>O Lord <chord name="???"/>of my heart</lines></verse></lyrics></song>'
    expect(parseSongFile('x.xml', xml).lyrics).toBe('[Verse 1]\n[D]Be Thou my [G/B]vision\nO Lord of my heart')
  })
})

describe('finding Urdu, Arabic and Hebrew songs', () => {
  const library = () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    const song = (title: string, lyrics: string) => saveSong(d, { title, author: '', copyright: '', ccli: '', tags: '', lyrics, arrangement: '', linesPerSlide: 2 })
    song('Urdu', '[Verse 1]\nخُداوند میرا چوپان ہے\nمُجھے کمی نہ ہو گی')
    song('Hebrew', '[Verse 1]\nשָׁלוֹם עֲלֵיכֶם')
    song('English', '[Verse 1]\nThe Lord is my shepherd')
    return d
  }
  it('finds words written with vowel marks when they are typed without', () => {
    const d = library()
    expect(searchSongs(d, 'خداوند').map((s) => s.title)).toEqual(['Urdu'])
    expect(searchSongs(d, 'مجھے کمی').map((s) => s.title)).toEqual(['Urdu'])
    expect(searchSongs(d, 'שלום').map((s) => s.title)).toEqual(['Hebrew'])
    // The line that matched is shown under the title.
    expect(searchSongs(d, 'خداوند')[0].match).toBe('خُداوند میرا چوپان ہے')
  })
  it('still finds them typed with the marks, and finds nothing for other words', () => {
    const d = library()
    expect(searchSongs(d, 'خُداوند').map((s) => s.title)).toEqual(['Urdu'])
    expect(searchSongs(d, 'کتاب')).toEqual([])
    expect(searchSongs(d, 'shepherd').map((s) => s.title)).toEqual(['English'])
  })
})

describe('finding Urdu and Hebrew verses by their words', () => {
  it('finds a verse written with vowel marks when the words are typed without, and the other way round', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-hunt-'))
    writeBibleFile(path.join(dir, 'urdu.zbible'), {
      meta: { name: 'Urdu', abbreviation: 'URD', language: 'ur' },
      books: [
        {
          code: 'PSA',
          name: '',
          verses: [
            { chapter: 23, verse: 1, text: 'خُداوند میرا چوپان ہے۔ مُجھے کمی نہ ہو گی۔' },
            { chapter: 23, verse: 2, text: 'وہ مجھے ہری ہری چراگاہوں میں بٹھاتا ہے' }
          ]
        }
      ]
    } as never)
    const store = new BibleStore(null, dir)
    const id = store.list()[0].id
    const found = (q: string) => {
      const r = store.query(id, q)
      return r.kind === 'search' ? r.hits.map((h) => h.ref.verseStart) : []
    }
    expect(found('خداوند میرا')).toEqual([1])
    expect(found('مُجھے')).toEqual([1, 2])
    expect(found('کتاب')).toEqual([])
  })
})
