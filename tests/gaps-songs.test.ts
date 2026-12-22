// Song extras for the band: a capo per song, Nashville number chords, printed chord charts.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { capoKey, capoText, chordsFor, cleanCapo, isNumberChord, nashvilleChord, nashvilleText, parseChordLine } from '../src/shared/chords'
import { chartData, chartFileName, chartHtml, cleanChartOptions, DEFAULT_CHART, type ChartLabels } from '../src/shared/next/more-chart'
import { migrate, SCHEMA_VERSION } from '../src/main/migrations'
import { getSong, saveSong } from '../src/main/songs'
import { buildItem } from '../src/main/items'
import { addServiceItem, createService } from '../src/main/services'
import { ShareEngine } from '../src/main/v2/sync-engine'
import { SHARE_DIR } from '../src/shared/v2/sync'
import { openServiceFile, saveServiceFile } from '../src/main/safety/servicefile'
import { BibleStore } from '../src/main/bibles'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../src/shared/types'
import { ROLE_TABLE } from '../src/shared/later/roles-rules'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-gaps-songs-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }
const GRACE = '[Intro]\n[G] [C] [G]\n\n[Verse 1]\n[G]Amazing [G7]grace, how [C]sweet the [G]sound\nThat [Em]saved a [A7]wretch like [D]me\n\n[Chorus]\n[C]My chains are [G/B]gone, I’ve been set [D]free'

describe('capo', () => {
  it('keeps a fret between 1 and 11, or none', () => {
    expect([0, 2, 11, 12, -1, 2.4, 'x', undefined].map(cleanCapo)).toEqual([0, 2, 11, 0, 0, 2, 0, 0])
  })

  it('names the shapes the guitarist plays', () => {
    expect(capoKey('A', 2)).toBe('G')
    expect(capoKey('Bb', 3)).toBe('G')
    expect(capoKey('F#m', 2)).toBe('Em')
    expect(capoKey('Eb', 1)).toBe('D')
    expect(capoKey('G', 0)).toBe('G')
    // Band plays in A; with a capo on fret 2 the guitar fingers G shapes.
    expect(capoText('[A]Amazing [A7]grace, how [D]sweet the [A/C#]sound', 2, 'A')).toBe('[G]Amazing [G7]grace, how [C]sweet the [G/B]sound')
    // Shapes in a flat key are written with flats.
    expect(capoText('[Ab]Holy [Eb]holy', 3, 'Ab')).toBe('[F]Holy [C]holy')
    expect(capoText('[Bb]Holy [Eb]holy', 5, 'Bb')).toBe('[F]Holy [Bb]holy')
    expect(capoText('No chords here', 2, 'A')).toBe('No chords here')
  })
})

describe('Nashville numbers', () => {
  it('writes each chord as its step in the key', () => {
    const inG = (c: string) => nashvilleChord(c, 'G')
    expect(['G', 'Am7', 'Bm', 'C', 'D7', 'Em', 'D/F#', 'F', 'Csus4', 'Gmaj7', 'C#dim', 'Eb', 'N.C.'].map(inG)).toEqual(['1', '2m7', '3m', '4', '5⁷', '6m', '5/7', 'b7', '4sus4', '1maj7', '#4dim', 'b6', 'N.C.'])
    expect(nashvilleChord('Bb', 'Eb')).toBe('5')
    expect(nashvilleChord('F#', 'B')).toBe('5')
    // A minor key counts from its relative major, as Nashville charts do.
    expect(['Am', 'F', 'C', 'G', 'E7'].map((c) => nashvilleChord(c, 'Am'))).toEqual(['6m', '4', '1', '5', '3⁷'])
    // No key, nothing to count from.
    expect(nashvilleChord('G', '')).toBe('G')
  })

  it('turns a whole song over, leaving part names alone', () => {
    expect(nashvilleText('[Verse 1]\n[G]Amazing [C]grace\n[Chorus]\n[D]My [Em]chains', 'G')).toBe('[Verse 1]\n[1]Amazing [4]grace\n[Chorus]\n[5]My [6m]chains')
    // The key is found from the first chord when none was typed.
    expect(nashvilleText('[D]Holy [A]holy')).toBe('[1]Holy [5]holy')
  })

  it('knows a number chord, so the screens can lay it out over the words', () => {
    expect(['1', '2m7', 'b7', '5/7', '#4dim', '4sus4', '1maj7', '5⁷', '1¹³'].every(isNumberChord)).toBe(true)
    expect(['8', 'Verse', 'x2', 'G', '⁷'].some(isNumberChord)).toBe(false)
    expect(parseChordLine('[1]Amazing [5/7]grace', true)).toEqual([{ chord: '1', text: 'Amazing ' }, { chord: '5/7', text: 'grace' }])
    // Without being told, numbers in brackets stay words (a song may really say "[2]").
    expect(parseChordLine('[1]Amazing')).toEqual([{ chord: '', text: '[1]Amazing' }])
  })

  it('picks what the band reads: names, numbers, or capo shapes', () => {
    const line = '[A]Amazing [D]grace'
    expect(chordsFor(line, { key: 'A' })).toBe(line)
    expect(chordsFor(line, { key: 'A', style: 'numbers' })).toBe('[1]Amazing [4]grace')
    expect(chordsFor(line, { key: 'A', capo: 2 })).toBe('[G]Amazing [C]grace')
    // Numbers are the same with or without a capo.
    expect(chordsFor(line, { key: 'A', style: 'numbers', capo: 2 })).toBe('[1]Amazing [4]grace')
  })
})

const LABELS: ChartLabels = { key: 'Key {key}', capo: 'Capo {n}', shapes: '{key} shapes', numbers: 'numbers', order: 'Order', ccli: 'CCLI song number {n}' }

describe('printed chord charts', () => {
  const song = { title: 'Amazing Grace (My Chains Are Gone)', author: 'John Newton', copyright: '© 2006 worshiptogether.com', ccli: '4768151', lyrics: GRACE, arrangement: 'V1 C V1', key: '', transpose: 2, capo: 2 }

  it('lays out the song in the key the band plays', () => {
    const d = chartData(song, DEFAULT_CHART, LABELS)
    expect(d.facts).toEqual(['Key A', 'Capo 2 · G shapes'])
    expect(d.order).toBe('Order: V1 C V1')
    expect(d.footer).toBe('© 2006 worshiptogether.com · CCLI song number 4768151')
    expect(d.sections.map((s) => s.label)).toEqual(['Intro', 'Verse 1', 'Chorus'])
    // A line of chords only is a row of chords.
    expect(d.sections[0].lines[0]).toEqual([{ chord: 'A', text: '' }, { chord: 'D', text: '' }, { chord: 'A', text: '' }])
    expect(d.sections[1].lines[0]).toEqual([
      { chord: 'A', text: 'Amazing ' },
      { chord: 'A7', text: 'grace, how ' },
      { chord: 'D', text: 'sweet the ' },
      { chord: 'A', text: 'sound' }
    ])
    expect(d.sections[1].lines[1][0]).toEqual({ chord: '', text: 'That ' })
    expect(d.sections[2].lines[0][1].chord).toBe('A/C#')
  })

  it('writes capo shapes or numbers when asked', () => {
    const shapes = chartData(song, { ...DEFAULT_CHART, capoShapes: true }, LABELS)
    expect(shapes.sections[1].lines[0].map((p) => p.chord)).toEqual(['G', 'G7', 'C', 'G'])
    expect(shapes.facts).toEqual(['Key A', 'Capo 2 · G shapes'])
    const numbers = chartData(song, { ...DEFAULT_CHART, style: 'numbers', capoShapes: true }, LABELS)
    expect(numbers.sections[1].lines[0].map((p) => p.chord)).toEqual(['1', '1⁷', '4', '1'])
    expect(numbers.sections[2].lines[0].map((p) => p.chord)).toEqual(['4', '1/3', '5'])
    expect(numbers.facts[0]).toBe('Key A · numbers')
    // A song without chords is still a tidy lyric sheet; a capo means nothing there.
    const plain = chartData({ title: 'Plain', lyrics: '[Verse 1]\nJust words', capo: 3 }, DEFAULT_CHART, LABELS)
    expect(plain.facts).toEqual([])
    expect(plain.sections[0].lines).toEqual([[{ chord: '', text: 'Just words' }]])
  })

  it('makes one self-contained page that cannot run anything', () => {
    const html = chartHtml({ ...song, title: 'Grace <script>alert(1)</script> & "Peace"', author: '<b>x</b>' }, { ...DEFAULT_CHART, columns: 2, size: 120 }, LABELS)
    expect(html).toContain('Grace &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Peace&quot;')
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain("default-src 'none'")
    expect(html).not.toMatch(/https?:\/\//)
    expect(html).toContain('class="body two"')
    expect(html).toContain('font-size: 14.4pt')
    expect(html).toContain('<span class="ch">A/C#</span>')
    expect(html.match(/<section>/g)).toHaveLength(3)
  })

  it('tidies the choices and names the file', () => {
    expect(cleanChartOptions({ style: 'weird', columns: 5, size: 900, capoShapes: 1 })).toEqual({ style: 'letters', capoShapes: true, columns: 1, size: 140 })
    expect(cleanChartOptions(null)).toEqual(DEFAULT_CHART)
    expect(chartFileName(song, 'chords')).toBe('Amazing Grace (My Chains Are Gone) - chords (A).pdf')
    expect(chartFileName({ title: 'What/Who: a "song"?', lyrics: 'no chords' }, 'chords')).toBe('What Who a song - chords.pdf')
  })

  it('anyone who may open Zamar may print a chart', () => {
    expect(ROLE_TABLE['edit2:chart:print']).toBe('open')
    expect(ROLE_TABLE['edit2:chart:pdf']).toBe('open')
  })
})

describe('a capo saved with the song', () => {
  const db = () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    return d
  }

  it('is kept, survives an edit that does not mention it, and reaches the singers’ screen', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'Grace', lyrics: GRACE, capo: 2, transpose: 2 })
    expect(s.capo).toBe(2)
    expect(saveSong(d, { ...base, id: s.id, title: 'Grace', lyrics: GRACE + '\n' }).capo).toBe(2)
    expect(saveSong(d, { ...base, id: s.id, title: 'Grace', lyrics: GRACE, capo: 40 }).capo).toBe(0)
    saveSong(d, { ...base, id: s.id, title: 'Grace', lyrics: GRACE, capo: 2 })
    const item = buildItem(d, {} as BibleStore, { kind: 'song', songId: s.id }, DEFAULT_THEME)!
    expect(item).toMatchObject({ key: 'A', capo: 2 })
    // No chords, no capo on screen.
    const plain = saveSong(d, { ...base, title: 'Plain', lyrics: 'words', capo: 2, key: 'G' })
    expect(buildItem(d, {} as BibleStore, { kind: 'song', songId: plain.id }, DEFAULT_THEME)!.capo).toBeUndefined()
  })

  it('comes to a library made before it', () => {
    const d = new DatabaseSync(':memory:')
    migrate(d, undefined, SCHEMA_VERSION - 1)
    d.prepare("INSERT INTO songs(title, lyrics) VALUES ('Old', '[G]old')").run()
    migrate(d)
    expect(getSong(d, 1)!.capo).toBe(0)
  })

  it('travels through the shared folder and inside a service file', async () => {
    const folder = tmp()
    const computer = (id: string) => {
      const root = tmp()
      const d = new DatabaseSync(path.join(root, 'zamar.db'))
      migrate(d)
      fs.mkdirSync(path.join(root, 'media'))
      return { d, root, engine: new ShareEngine({ lib: { db: d, mediaDir: path.join(root, 'media') }, folder, computerId: id, computerName: id }) }
    }
    const a = computer('a')
    const b = computer('b')
    const s = saveSong(a.d, { ...base, title: 'Grace', lyrics: GRACE, capo: 3 })
    await a.engine.round()
    await b.engine.round()
    const there = b.d.prepare("SELECT id FROM songs WHERE title = 'Grace'").get() as { id: number }
    expect(getSong(b.d, there.id)!.capo).toBe(3)
    // A record from an older Zamar (no capo in it) leaves this computer's capo alone.
    const uuid = (a.d.prepare('SELECT uuid FROM songs WHERE id = ?').get(s.id) as { uuid: string }).uuid
    const file = path.join(folder, SHARE_DIR, 'songs', `${uuid}.json`)
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'))
    delete rec.capo
    fs.writeFileSync(file, JSON.stringify({ ...rec, author: 'Newton', updatedAt: '2031-01-01 00:00:00', by: 'old' }))
    await b.engine.round()
    expect(getSong(b.d, there.id)).toMatchObject({ author: 'Newton', capo: 3 })

    // The service file.
    const svc = createService(a.d, 'Sunday')
    addServiceItem(a.d, svc.id, { kind: 'song', songId: s.id }, 'Grace')
    const zamar = path.join(a.root, 'sunday.zamar')
    const bibles = new BibleStore(path.join(a.root, 'b'), path.join(a.root, 'none'))
    saveServiceFile({ db: a.d, bibles, mediaDir: path.join(a.root, 'media'), appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, zamar)
    const c = computer('c')
    openServiceFile({ db: c.d, bibles, mediaDir: path.join(c.root, 'media') }, zamar)
    expect(getSong(c.d, 1)!.capo).toBe(3)
  })
})
