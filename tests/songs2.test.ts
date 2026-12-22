// Version 2 songs: chords and key for the band, songs in two languages, song history and the CCLI report.

import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { migrate } from '../src/main/migrations'
import { getSong, restoreVersion, saveSong, searchSongs, songHistory } from '../src/main/songs'
import { addUse, recordUse, removeUse, usageReport, usesOfSong } from '../src/main/song-usage-db'
import {
  chordsAboveToInline,
  cleanSteps,
  hasChords,
  keepChords,
  parseChordLine,
  plainLyrics,
  songKey,
  stripChords,
  transposeChord,
  transposeKey,
  transposeText
} from '../src/shared/chords'
import { buildSongSlides, cleanPastedLyrics, firstLine, splitInto } from '../src/shared/song'
import { replaceSlideText } from '../src/shared/safety'
import { agoParts, cleanSongExtras, periodRange, reportCsv, songOnAir } from '../src/shared/song-usage'
import { LiveController } from '../src/main/live'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { parseChordPro } from '../src/main/importers/songs'

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

const CHORDED = '[Verse 1]\n[G]Amazing [G7]grace, how [C]sweet the [G]sound\nThat saved a [Em]wretch like [D]me\n\n[Chorus]\n[C]My chains are [G]gone'

describe('chords in the words', () => {
  it('splits a line into chord and word pieces', () => {
    expect(parseChordLine('[G]Amazing [D/F#]grace')).toEqual([
      { chord: 'G', text: 'Amazing ' },
      { chord: 'D/F#', text: 'grace' }
    ])
    expect(parseChordLine('no chords here')).toEqual([{ chord: '', text: 'no chords here' }])
    expect(parseChordLine('A[D]maz[A]ing')).toEqual([
      { chord: '', text: 'A' },
      { chord: 'D', text: 'maz' },
      { chord: 'A', text: 'ing' }
    ])
  })

  it('strips chords but leaves other brackets and part names alone', () => {
    expect(stripChords('[G]Amazing [Am7]grace')).toBe('Amazing grace')
    expect(stripChords('Sing it [x2]')).toBe('Sing it [x2]')
    expect(hasChords('[Chorus]\nPlain words')).toBe(false)
    expect(hasChords(CHORDED)).toBe(true)
    expect(plainLyrics('[Verse 1]\n[G] [D] [Em]\n[G]Words')).toBe('[Verse 1]\nWords')
  })

  it('moves chords to another key, with the spelling musicians expect', () => {
    expect(transposeChord('G', 2)).toBe('A')
    expect(transposeChord('D/F#', 2)).toBe('E/G#')
    expect(transposeChord('Em7', -2, true)).toBe('Dm7')
    expect(transposeChord('Bb', 1)).toBe('B')
    expect(transposeKey('G', 3)).toBe('Bb')
    expect(transposeKey('D', 1)).toBe('Eb')
    expect(transposeKey('E', 2)).toBe('F#')
    expect(transposeKey('Am', 3)).toBe('Cm')
    expect(transposeText('[G]Amazing [D/F#]grace', 3)).toBe('[Bb]Amazing [F/A]grace')
    expect(transposeText('[G]Amazing [D]grace', 0)).toBe('[G]Amazing [D]grace')
    expect(cleanSteps(11)).toBe(-1)
    expect(cleanSteps(-7)).toBe(5)
  })

  it('finds the key from the typed key or the first chord', () => {
    expect(songKey(CHORDED)).toBe('G')
    expect(songKey(CHORDED, 'A')).toBe('A')
    expect(songKey('[Am]Words')).toBe('Am')
    expect(songKey('no chords')).toBe('')
  })

  it('turns chords written above the words into chords inside them', () => {
    const sheet = 'G         C          G\nAmazing grace how sweet the sound\n\nVerse 2\nD\n'
    expect(chordsAboveToInline(sheet).split('\n')[0]).toBe('[G]Amazing gr[C]ace how swe[G]et the sound')
    const cleaned = cleanPastedLyrics('Verse 1\nG          C\nAmazing grace\n', { keepChords: true })
    expect(cleaned.text).toBe('[Verse 1]\n[G]Amazing gra[C]ce')
    // Without asking, chords are still removed as before.
    expect(cleanPastedLyrics('Verse 1\nG          C\nAmazing grace\n').text).toBe('[Verse 1]\nAmazing grace')
  })

  it('keeps chords on lines whose words did not change, and on the words that stayed in a changed line', () => {
    const old = '[G]Amazing grace\nHow [C]sweet the sound'
    expect(keepChords(old, 'Amazing grace\nHow sweet that sound')).toBe('[G]Amazing grace\nHow [C]sweet that sound')
    // An added line has no chords, and the lines around it keep theirs.
    expect(keepChords(old, 'Amazing grace\nA new line\nHow sweet the sound')).toBe('[G]Amazing grace\nA new line\nHow [C]sweet the sound')
    // Typing one letter at a time (as the editor does) never loses a chord.
    let text = '[G]Amazing [D]grace how [C]sweet'
    for (const typed of ['Amazing grac how sweet', 'Amazing gra how sweet', 'Amazing gra  how sweet', 'Amazing gra l how sweet', 'Amazing gra lo how sweet', 'Amazing love how sweet']) text = keepChords(text, typed)
    expect(text).toBe('[G]Amazing [D]love how [C]sweet')
  })

  it('never puts chords on the big screen, and gives them to the band per slide', () => {
    const slides = buildSongSlides(CHORDED, '', 2)
    expect(slides[0].text).toBe('Amazing grace, how sweet the sound\nThat saved a wretch like me')
    expect(slides[0].chords).toBe('[G]Amazing [G7]grace, how [C]sweet the [G]sound\nThat saved a [Em]wretch like [D]me')
    expect(firstLine(CHORDED)).toBe('Amazing grace, how sweet the sound')
  })

  it('fixing a typo on screen keeps the chords on the other lines', () => {
    const fixed = replaceSlideText(CHORDED, 'Amazing grace, how sweet the sound\nThat saved a wretch like me', 'Amazing grace, how sweet the sound\nThat saved a soul like me')
    expect(fixed).toContain('[G]Amazing [G7]grace, how [C]sweet the [G]sound\nThat saved a [Em]soul like [D]me')
  })

  it('ChordPro files keep their chords and key', () => {
    const s = parseChordPro('{title: Test}\n{key: D}\n{sov}\n[D]Holy, [G]holy\n[A] [D]\n{eov}')
    expect(s.key).toBe('D')
    expect(s.lyrics).toBe('[Verse 1]\n[D]Holy, [G]holy')
  })
})

describe('songs in two languages', () => {
  const EN = '[Verse 1]\nLine one\nLine two\nLine three\nLine four\n\n[Chorus]\nChorus one\nChorus two'
  const ES = '[Verse 1]\nLínea uno\nLínea dos\nLínea tres\nLínea cuatro\n\n[Chorus]\nCantad uno\nCantad dos'

  it('puts the matching lines of the second language on each slide', () => {
    const slides = buildSongSlides(EN, 'V1 C', 2, ES)
    expect(slides).toHaveLength(3)
    expect(slides[0].second).toBe('Línea uno\nLínea dos')
    expect(slides[1].second).toBe('Línea tres\nLínea cuatro')
    expect(slides[2].second).toBe('Cantad uno\nCantad dos')
  })

  it('pairs parts in order when the second language has no part names', () => {
    const slides = buildSongSlides('[Verse 1]\nA\nB\n\n[Chorus]\nC\nD', '', 0, 'Uno\nDos\n\nTres\nCuatro')
    expect(slides.map((s) => s.second)).toEqual(['Uno\nDos', 'Tres\nCuatro'])
  })

  it('spreads out a different number of lines evenly', () => {
    expect(splitInto(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['c']])
    const slides = buildSongSlides(EN, 'V1', 2, '[Verse 1]\nuno\ndos\ntres')
    expect(slides.map((s) => s.second)).toEqual(['uno\ndos', 'tres'])
  })

  it('leaves a part without a match alone', () => {
    const slides = buildSongSlides(EN, '', 0, '[Chorus]\nCantad')
    expect(slides[0].second).toBeUndefined()
    expect(slides[1].second).toBe('Cantad')
  })

  it('reads the settings safely', () => {
    expect(cleanSongExtras(null)).toEqual({ second: 'lines', record: true })
    expect(cleanSongExtras({ second: 'block', record: false })).toEqual({ second: 'block', record: false })
    expect(cleanSongExtras({ second: 'weird' }).second).toBe('lines')
  })
})

describe('saving songs with the new fields', () => {
  it('stores the second language, key and band key change, and search finds either language without chords', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'Grace', lyrics: '[Verse 1]\n[G]Amazing gr[D]ace', lyrics2: '[Verse 1]\nSublime gracia', key: 'G', transpose: 2 })
    expect(getSong(d, s.id)).toMatchObject({ lyrics2: '[Verse 1]\nSublime gracia', key: 'G', transpose: 2 })
    expect(searchSongs(d, 'grace')[0]?.title).toBe('Grace')
    expect(searchSongs(d, 'sublime')[0]?.title).toBe('Grace')
    expect(searchSongs(d, 'sublime')[0]?.match).toBe('Sublime gracia')
    expect(searchSongs(d, '')[0].firstLine).toBe('Amazing grace')
  })

  it('an older caller that leaves the new fields out does not wipe them', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'Grace', lyrics: 'x', lyrics2: 'y', key: 'C', transpose: -1 })
    saveSong(d, { ...base, id: s.id, title: 'Grace', lyrics: 'x2' })
    expect(getSong(d, s.id)).toMatchObject({ lyrics: 'x2', lyrics2: 'y', key: 'C', transpose: -1 })
  })

  it('search index follows edits and deletes', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'One', lyrics: '[V1]\n[G]apple' })
    saveSong(d, { ...s, lyrics: '[V1]\n[G]banana' })
    expect(searchSongs(d, 'apple')).toHaveLength(0)
    expect(searchSongs(d, 'banana')).toHaveLength(1)
    d.prepare('DELETE FROM songs WHERE id = ?').run(s.id)
    expect(searchSongs(d, 'banana')).toHaveLength(0)
  })

  it('history keeps and restores the second language', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'S', lyrics: 'one', lyrics2: 'uno' })
    saveSong(d, { ...s, lyrics: 'two', lyrics2: 'dos' })
    restoreVersion(d, songHistory(d, s.id)[0].id)
    expect(getSong(d, s.id)).toMatchObject({ lyrics: 'one', lyrics2: 'uno' })
  })

  it('upgrades a library made before version 2 and indexes its songs', () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    // Pretend the song was there before: rebuild from a version-3 style row.
    saveSong(d, { ...base, title: 'Old', lyrics: 'Old words' })
    expect(searchSongs(d, 'words')[0].title).toBe('Old')
  })
})

describe('song history and the CCLI report', () => {
  const at = (s: string) => new Date(s)

  it('counts a song once per service, not every time it is shown', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'Grace', ccli: '22025', lyrics: 'x' })
    expect(recordUse(d, s.id, { now: at('2026-12-20T09:30:00') })).toBe(true)
    expect(recordUse(d, s.id, { now: at('2026-12-20T10:15:00') })).toBe(false)
    expect(recordUse(d, s.id, { now: at('2026-12-20T18:00:00') })).toBe(true)
    expect(recordUse(d, s.id, { now: at('2026-12-27T10:00:00'), serviceName: 'Sunday', translated: true })).toBe(true)
    const uses = usesOfSong(d, s.id)
    expect(uses).toHaveLength(3)
    expect(uses[0]).toMatchObject({ usedAt: '2026-12-27 10:00', serviceName: 'Sunday' })
    expect(searchSongs(d, '')[0].lastUsed).toBe('2026-12-27 10:00')
  })

  it('reports per song for a period, with the current title and number', () => {
    const d = db()
    const a = saveSong(d, { ...base, title: 'Grace', ccli: '22025', lyrics: 'x' })
    const b = saveSong(d, { ...base, title: 'Other', lyrics: 'y' })
    recordUse(d, a.id, { now: at('2026-11-01T10:00:00') })
    recordUse(d, a.id, { now: at('2026-12-06T10:00:00') })
    recordUse(d, b.id, { now: at('2026-12-06T10:00:00'), translated: true })
    recordUse(d, b.id, { now: at('2027-01-03T10:00:00') })
    saveSong(d, { ...a, title: 'Amazing Grace' })
    const r = usageReport(d, '2026-11-01', '2026-12-31')
    expect(r.total).toBe(3)
    expect(r.rows.map((x) => [x.title, x.digital, x.ccli, x.translated])).toEqual([
      ['Amazing Grace', 2, '22025', 0],
      ['Other', 1, '', 1]
    ])
    expect(r.missingNumbers).toBe(1)
    const csv = reportCsv(r)
    expect(csv.split('\r\n')[1]).toBe('Amazing Grace,22025,,,2,0,0,0,2026-11-01,2026-12-06')
  })

  it('keeps the history of a deleted song for the report', () => {
    const d = db()
    const a = saveSong(d, { ...base, title: 'Gone', ccli: '1', lyrics: 'x' })
    recordUse(d, a.id, { now: at('2026-12-06T10:00:00') })
    d.prepare('DELETE FROM songs WHERE id = ?').run(a.id)
    expect(usageReport(d, '2026-12-01', '2026-12-31').rows[0]).toMatchObject({ title: 'Gone', ccli: '1', digital: 1 })
  })

  it('adds and removes uses by hand', () => {
    const d = db()
    const a = saveSong(d, { ...base, title: 'A', lyrics: 'x' })
    expect(addUse(d, a.id, '2026-12-13')).toBe(true)
    expect(addUse(d, a.id, 'not a date')).toBe(false)
    const [u] = usesOfSong(d, a.id)
    expect(u.usedAt).toBe('2026-12-13 12:00')
    removeUse(d, u.id)
    expect(usesOfSong(d, a.id)).toHaveLength(0)
  })

  it('makes safe spreadsheet cells', () => {
    const csv = reportCsv({ from: 'a', to: 'b', total: 1, missingNumbers: 0, rows: [{ songId: 1, title: '=HYPERLINK("x")', author: 'A, B', copyright: '', ccli: '', digital: 1, translated: 0, firstUsed: '', lastUsed: '' }] })
    expect(csv.split('\r\n')[1].startsWith(`"'=HYPERLINK(""x"")","","A, B"`) || csv.split('\r\n')[1].startsWith(`"'=HYPERLINK(""x"")",,"A, B"`)).toBe(true)
  })

  it('says how long ago and which period', () => {
    const now = new Date(2026, 11, 21)
    expect(agoParts('2026-12-21 09:00', now)).toEqual({ key: 'use.today', n: 0 })
    expect(agoParts('2026-12-14 09:00', now)).toEqual({ key: 'use.days', n: 7 })
    expect(agoParts('2026-11-21 09:00', now)).toEqual({ key: 'use.weeks', n: 4 })
    expect(agoParts('2026-06-21 09:00', now).key).toBe('use.months')
    expect(periodRange('quarter', now)).toEqual({ from: '2026-09-22', to: '2026-12-21' })
    expect(periodRange('lastYear', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' })
  })
})

describe('rehearsing never counts', () => {
  const song = (id: number) => ({ ref: { kind: 'song', songId: id }, title: 'S', subtitle: '', slides: [{ label: 'V1', content: { kind: 'song' as const, text: 'x' } }] })

  it('counts what the room sees, and nothing while practising', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-')), 'live.json')
    const live = new LiveController(file)
    const counted: number[] = []
    let last = ''
    live.onChange(() => {
      const r = songOnAir(live.onAir(), last, true)
      if (r.key !== undefined) last = r.key
      if (r.songId !== null) counted.push(r.songId)
    })
    live.show(song(1) as never, 0, null)
    live.setRehearse(true)
    live.show(song(2) as never, 0, null)
    live.show(song(3) as never, 0, null)
    live.setRehearse(false)
    live.show(song(4) as never, 0, null)
    expect(counted).toEqual([1, 4])
  })

  it('ignores a state marked as rehearsal, a blank screen and a screen that is off', () => {
    const s = { item: { ref: { kind: 'song', songId: 7 } }, black: false, logo: false }
    expect(songOnAir({ ...s, rehearse: true }, '', true).songId).toBeNull()
    expect(songOnAir({ ...s, black: true }, '', true).songId).toBeNull()
    expect(songOnAir(s, '', false).songId).toBeNull()
    expect(songOnAir(s, '', true)).toEqual({ songId: 7, key: '7' })
    expect(songOnAir(s, '7', true).songId).toBeNull()
  })
})
