import { describe, expect, it } from 'vitest'
import { isKinnorBook, kinnorBookName, parseKinnorBook, parseKinnorSong } from '../src/main/importers/kinnor'
import { parseChordPro, parseSongFile } from '../src/main/importers/songs'
import { parseSections } from '../src/shared/song'
import { bookShort, hasNumber, isNumberTag, numberLabel, parseNumberQuery } from '../src/shared/songbook'
import { countTags } from '../src/shared/v1a'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import type { BibleStore } from '../src/main/bibles'
import { Importer } from '../src/main/import'
import { searchSongs, getSong } from '../src/main/songs'

// Written the way Kinnor's bookToChordPro writes a book (words are made up for the test).
const BOOK = `# Seventh-day Adventist Hymnal - 3 songs, 2 with chords

{new_song}
{title: Morning Song Of Test}
{number: 108}
{key: G}
{scripture: Psalm 5:3}
{lyricist: A. Writer}
{composer: B. Tunesmith}
{year: 1850}
{copyright: Public Domain}
{topic: Morning Worship}
{x_midi: https://example.org/tunes/108.mid}

{verse}
[G]First line of [C]verse one
Second line of [D]verse one

{chorus}
[G]This is the re[D]frain
Sung after every [G]verse

{verse}
[G]First line of verse two
Second line of verse two

{verse}
Third verse has no chords
But it has two lines

{new_song}
{title: Evening Song Of Test}
{number: 109}

{verse}
Only words here
No chords at all

{verse: Verse 2}
More words here
Still no chords

{new_song}
{title: Short Praise}
{number: 12a}
{key: D}

{verse}
[D]Praise in the [A]test
`

describe('Kinnor songbook file', () => {
  it('is recognised and gives its name', () => {
    expect(isKinnorBook(BOOK)).toBe(true)
    expect(isKinnorBook('{title: One}\n{verse}\nWords')).toBe(false)
    expect(kinnorBookName(BOOK, 'x.cho')).toBe('Seventh-day Adventist Hymnal')
    expect(kinnorBookName('{new_song}\n{title: A}', 'Our Church Songs.cho')).toBe('Our Church Songs')
  })

  it('gives every song with its number, credits, key, parts and chords', () => {
    const songs = parseKinnorBook(BOOK, 'book.cho')
    expect(songs.map((s) => s.title)).toEqual(['Morning Song Of Test', 'Evening Song Of Test', 'Short Praise'])
    const a = songs[0]
    expect(a.number).toBe('108')
    expect(a.key).toBe('G')
    expect(a.author).toBe('A. Writer, B. Tunesmith')
    expect(a.copyright).toBe('Public Domain')
    expect(a.tags).toBe('seventh-day adventist hymnal, sda 108, morning worship')
    const parts = parseSections(a.lyrics)
    expect(parts.map((p) => p.code)).toEqual(['V1', 'C', 'V2', 'V3'])
    expect(parts[0].lines[0]).toBe('[G]First line of [C]verse one')
    expect(parts[1].lines).toHaveLength(2)
    // The one chorus is sung after every verse.
    expect(a.arrangement).toBe('V1 C V2 C V3 C')
    expect(songs[1].arrangement).toBe('')
    expect(parseSections(songs[1].lyrics).map((p) => p.label)).toEqual(['Verse 1', 'Verse 2'])
    expect(songs[2].tags).toContain('sda 12a')
  })

  it('reads one song shared from Kinnor, where {chorus} starts the chorus', () => {
    const one = '{title: Lone Song}\n{key: C}\n\n{verse}\n[C]Verse words\n\n{chorus}\n[F]Chorus words\n'
    const s = parseChordPro(one, 'lone.cho')
    expect(parseSections(s.lyrics).map((p) => p.code)).toEqual(['V1', 'C'])
    expect(parseSongFile('lone.cho', one).title).toBe('Lone Song')
    expect(parseKinnorSong(one).tags).toBe('')
  })

  it('leaves ordinary ChordPro as it was', () => {
    const s = parseChordPro('{title: Plain}\n{soc}\nChorus line\n{eoc}\nVerse line\n{chorus}\n')
    expect(parseSections(s.lyrics).map((p) => p.code)).toEqual(['C', 'V1'])
  })
})

describe('song numbers', () => {
  it('names books and reads numbers', () => {
    expect(bookShort('Seventh-day Adventist Hymnal')).toBe('SDA')
    expect(bookShort('Celebrations')).toBe('CEL')
    expect(bookShort('Open Hymnal')).toBe('OH')
    expect(isNumberTag('sda 108')).toBe(true)
    expect(isNumberTag('good friday')).toBe(false)
    expect(parseNumberQuery('SDA 108')).toEqual({ book: 'sda', number: '108' })
    expect(parseNumberQuery('108')).toEqual({ book: '', number: '108' })
    expect(parseNumberQuery('grace 108 now')).toBeNull()
    expect(hasNumber('hymnal, sda 108', { book: '', number: '108' })).toBe(true)
    expect(hasNumber('hymnal, sda 1080', { book: '', number: '108' })).toBe(false)
    expect(hasNumber('hymnal, sda 108', { book: 'cel', number: '108' })).toBe(false)
    expect(numberLabel('hymnal, sda 108')).toBe('SDA 108')
    expect(countTags(['hymnal, sda 108', 'hymnal, sda 109']).map((t) => t.tag)).toEqual(['hymnal'])
  })
})

describe('bringing a Kinnor book into the library', () => {
  it('adds every song, finds them by number, and undoes as one import', async () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    const imp = new Importer(d, { list: () => [] } as unknown as BibleStore, fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-kinnor-')))
    const preview = imp.previewSongs([{ name: '/x/Seventh-day Adventist Hymnal.cho', data: new TextEncoder().encode(BOOK) }])
    expect(preview.songs.map((s) => s.status)).toEqual(['new', 'new', 'new'])
    expect(preview.songs[0].title).toBe('108  Morning Song Of Test')
    const batch = await imp.commit(preview.id, preview.songs.map((s) => s.key))
    expect(batch.count).toBe(3)
    expect(searchSongs(d, '108').map((s) => s.title)).toEqual(['Morning Song Of Test'])
    expect(searchSongs(d, 'sda 109')[0].title).toBe('Evening Song Of Test')
    expect(searchSongs(d, 'SDA109')[0].title).toBe('Evening Song Of Test')
    expect(searchSongs(d, '12a')[0].title).toBe('Short Praise')
    expect(searchSongs(d, '#"seventh-day adventist hymnal"')).toHaveLength(3)
    expect(searchSongs(d, 'refrain')[0].title).toBe('Morning Song Of Test')
    const song = getSong(d, searchSongs(d, '108')[0].id)!
    expect(song.key).toBe('G')
    expect(song.arrangement).toBe('V1 C V2 C V3 C')
    // The same book again: every song is marked as already there.
    const again = imp.previewSongs([{ name: 'book.cho', data: new TextEncoder().encode(BOOK) }])
    expect(again.songs.every((s) => s.status === 'duplicate')).toBe(true)
  })
})
