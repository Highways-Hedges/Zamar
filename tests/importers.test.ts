import { plainLyrics } from '../src/shared/chords'
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { parseChordPro, parseOpenLyrics, parseSongFile, parseSongSelectText, parseSongSelectUsr } from '../src/main/importers/songs'
import { parseBibleFiles, parseOsis, parseZefania } from '../src/main/importers/bibles'
import { decodeText } from '../src/main/importers/common'

const fx = (f: string) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8')
const fxb = (f: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', f)))

describe('song importers', () => {
  it('OpenLyrics', () => {
    const s = parseOpenLyrics(fx('amazing.xml'))
    expect(s.title).toBe('Amazing Grace')
    expect(s.author).toBe('John Newton')
    expect(s.lyrics).toContain('[Verse 1]\nAmazing grace! How [G]sweet the sound\nThat saved a wretch like me!')
    expect(s.lyrics).toContain('[Chorus]\nPraise & glory')
    expect(s.lyrics).toContain("[Verse 2]\n’Twas grace that taught\nmy heart to fear,\nAnd grace my fears relieved;")
    expect(s.arrangement).toBe('V1 C V2 C')
  })
  it('ChordPro', () => {
    const s = parseChordPro(fx('song.cho'))
    expect(s.title).toBe('Holy, Holy, Holy')
    expect(s.author).toBe('Reginald Heber')
    // Chords stay in the words for the band; without them the words are unchanged.
    expect(s.lyrics).toContain('[D]Holy, holy, [Bm]holy! Lord God Al[G]mighty!')
    expect(plainLyrics(s.lyrics)).toBe(
      '[Verse 1]\nHoly, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\n\n[Chorus]\nHoly, holy, holy! Merciful and mighty!\nGod in three Persons, blessèd Trinity!\n\n[Verse 2]\nHoly, holy, holy! All the saints adore Thee,'
    )
  })
  it('SongSelect text', () => {
    const s = parseSongSelectText(fx('songselect.txt'))
    expect(s.title).toBe('Example Song')
    expect(s.ccli).toBe('1234567')
    expect(s.author).toBe('Jane Writer, John Composer')
    expect(s.copyright).toMatch(/^© 2020 Example Music/)
    expect(s.lyrics).toBe('[Verse 1]\nLine one of verse\nLine two of verse\n\n[Chorus]\nChorus line one\nChorus line two')
  })
  it('SongSelect usr', () => {
    const s = parseSongSelectUsr(fx('old.usr'))
    expect(s.title).toBe('Old Format Song')
    expect(s.ccli).toBe('7654321')
    expect(s.lyrics).toBe('[Verse 1]\nFirst line\nSecond line\n\n[Chorus]\nChorus line')
  })
  it('picks the importer from the file', () => {
    expect(parseSongFile('x.txt', fx('songselect.txt')).ccli).toBe('1234567')
    expect(parseSongFile('Blessed Assurance.txt', 'Blessed assurance, Jesus is mine\nOh what a foretaste').title).toBe('Blessed Assurance')
    expect(parseSongFile('a.xml', fx('amazing.xml')).title).toBe('Amazing Grace')
  })
  it('decodes Windows-1252 text', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café')
  })
})

describe('Bible importers', () => {
  it('OSIS with milestones, notes and titles', () => {
    const b = parseOsis(fx('osis.xml'))
    expect(b.meta.name).toBe('Test Bible')
    expect(b.meta.copyright).toBe('Public domain')
    expect(b.books.map((x) => x.code)).toEqual(['GEN', 'JHN'])
    const jn = b.books[1]
    expect(jn.verses[0]).toEqual({ chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only Son.' })
    expect(jn.verses[1].text).toBe('For God sent not his Son.')
  })
  it('Zefania', () => {
    const b = parseZefania(fx('zefania.xml'))
    expect(b.meta).toMatchObject({ name: 'Biblia de Prueba', abbreviation: 'BDP', language: 'spa', copyright: 'Dominio público' })
    expect(b.books[0].name).toBe('Juan')
    expect(b.books[0].verses[0].text).toBe('Porque de tal manera amó Dios al mundo, que ha dado a su Hijo.')
  })
  it('USFM in a zip', () => {
    const zip = zipSync({ 'eng/43JHN.usfm': fxb('43JHN.usfm'), 'eng/readme.txt': strToU8('hello') })
    const b = parseBibleFiles([{ name: 'bible.zip', data: zip }])
    const jn = b.books[0]
    expect(jn.code).toBe('JHN')
    expect(jn.verses).toEqual([
      { chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only born Son.' },
      { chapter: 3, verse: 17, text: 'For God didn’t send his Son into the world.' },
      { chapter: 4, verse: 1, text: 'Therefore when the Lord knew.' }
    ])
  })
})
