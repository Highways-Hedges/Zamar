// A printed chord chart: one song on paper for the band, with the chords over
// the words, in the key the band plays (or as numbers, or as the shapes a
// guitarist plays with a capo). The chart is a small HTML page of its own;
// the main process prints it or saves it as a PDF, and the song editor shows
// the same page as a preview. Pure logic (tests/gaps-songs.test.ts).

import { capoKey, chordsFor, cleanCapo, cleanChordStyle, cleanSteps, hasChords, isChord, isNumberChord, parseChordLine, songKey, stripChords, transposeKey, transposeText, type ChordStyle } from '../chords'
import { parseSections } from '../song'

/** The song as the editor has it (saved or not). */
export interface ChartSong {
  title: string
  author?: string
  copyright?: string
  ccli?: string
  lyrics: string
  arrangement?: string
  /** The key the chords are written in ('' = found from the first chord). */
  key?: string
  /** Half steps the band moves the chords. */
  transpose?: number
  capo?: number
}

export interface ChartOptions {
  style: ChordStyle
  /** With a capo set on the song: write the chord shapes the guitarist plays instead of the sounding chords. */
  capoShapes: boolean
  /** Two columns, for long songs on one page. */
  columns: 1 | 2
  /** Bigger or smaller print: 100 is usual. */
  size: number
}

export const DEFAULT_CHART: ChartOptions = { style: 'letters', capoShapes: false, columns: 1, size: 100 }

export function cleanChartOptions(raw: unknown): ChartOptions {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChartOptions>
  const size = Math.round(Number(r.size) || 100)
  return { style: cleanChordStyle(r.style), capoShapes: !!r.capoShapes, columns: r.columns === 2 ? 2 : 1, size: Math.min(140, Math.max(70, size)) }
}

/** The few words a chart carries besides the song, already in the person's language. */
export interface ChartLabels {
  /** "Key {key}" */
  key: string
  /** "Capo {n}" */
  capo: string
  /** "{key} shapes" */
  shapes: string
  /** "Numbers" */
  numbers: string
  /** "Order" */
  order: string
  /** "CCLI song number {n}" */
  ccli: string
}

export const CHART_LABEL_KEYS = {
  key: 'more.chart.labelKey',
  capo: 'more.chart.labelCapo',
  shapes: 'more.chart.labelShapes',
  numbers: 'more.chart.labelNumbers',
  order: 'more.chart.labelOrder',
  ccli: 'more.chart.labelCcli'
} as const

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m))

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** What the chart shows, before it becomes a page: easy to test and to draw another way. */
export interface ChartData {
  title: string
  author: string
  /** e.g. ["Key A", "Capo 2 · G shapes"] */
  facts: string[]
  order: string
  sections: { label: string; lines: { chord: string; text: string }[][] }[]
  footer: string
}

export function chartData(song: ChartSong, options: ChartOptions, labels: ChartLabels): ChartData {
  const o = cleanChartOptions(options)
  const steps = cleanSteps(song.transpose ?? 0)
  const written = songKey(song.lyrics, song.key)
  const bandKey = written ? transposeKey(written, steps) : ''
  const lyrics = transposeText(song.lyrics, steps, written)
  const capo = hasChords(lyrics) && bandKey ? cleanCapo(song.capo) : 0
  const numbers = o.style === 'numbers' && !!bandKey
  const shapes = capo > 0 && o.capoShapes && !numbers
  const numbered = (name: string) => (numbers ? isNumberChord(name) : isChord(name))
  const sections = parseSections(lyrics).map((s) => ({
    label: s.label,
    lines: s.lines.map((line) => {
      const shown = chordsFor(line, { key: bandKey, style: numbers ? 'numbers' : 'letters', capo: shapes ? capo : 0 })
      const parts = parseChordLine(shown, numbers).filter((p) => !p.chord || numbered(p.chord))
      // A line of chords only (an intro, a turnaround): the chords in a row, no words.
      return stripChords(line).trim() ? parts : parts.filter((p) => p.chord).map((p) => ({ chord: p.chord, text: '' }))
    })
  }))
  const facts: string[] = []
  if (bandKey) facts.push(fill(labels.key, { key: bandKey }) + (numbers ? ` · ${labels.numbers}` : ''))
  if (capo) facts.push(`${fill(labels.capo, { n: capo })} · ${fill(labels.shapes, { key: capoKey(bandKey, capo) })}`)
  const ccli = (song.ccli ?? '').trim()
  return {
    title: song.title.trim(),
    author: (song.author ?? '').trim(),
    facts,
    order: (song.arrangement ?? '').trim() ? `${labels.order}: ${(song.arrangement ?? '').trim().replace(/\s+/g, ' ')}` : '',
    sections,
    footer: [(song.copyright ?? '').trim(), ccli ? fill(labels.ccli, { n: ccli }) : ''].filter(Boolean).join(' · ')
  }
}

const CSS = `
@page { margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
html { font-size: 12pt; }
body { margin: 0; padding: 0; color: #000; background: #fff; font-family: "Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, "Noto Sans", sans-serif; line-height: 1.25; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { padding: 0; }
@media screen { body { background: #fff; } .sheet { padding: 22px 26px; } }
h1 { font-size: 1.7em; margin: 0; line-height: 1.15; }
.author { color: #444; margin-top: 2px; }
.facts { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-top: 8px; }
.fact { border: 1.5px solid #000; border-radius: 6px; padding: 1px 9px; font-weight: 700; }
.order { margin-top: 8px; color: #333; font-size: 0.92em; }
.body { margin-top: 14px; }
.body.two { column-count: 2; column-gap: 9mm; }
section { break-inside: avoid; page-break-inside: avoid; margin: 0 0 13px; }
h2 { font-size: 0.82em; text-transform: uppercase; letter-spacing: 0.06em; margin: 0 0 3px; color: #333; border-bottom: 1px solid #bbb; padding-bottom: 1px; }
.line { display: flex; flex-wrap: wrap; align-items: flex-end; margin: 0 0 2px; }
.seg { display: inline-flex; flex-direction: column; white-space: pre; }
.ch { font-weight: 800; font-size: 0.86em; line-height: 1.15; min-height: 1.15em; color: #9a3412; padding-right: 0.45em; }
.tx { min-height: 1.25em; }
.line.only .ch { padding-right: 1.4em; font-size: 0.95em; }
.line.only .tx { display: none; }
.line.plain .ch { display: none; }
footer { margin-top: 14px; font-size: 0.75em; color: #444; border-top: 1px solid #bbb; padding-top: 5px; }
`

/** The chart as one self-contained HTML page (no scripts, nothing fetched). */
export function chartHtml(song: ChartSong, options: ChartOptions, labels: ChartLabels): string {
  const o = cleanChartOptions(options)
  const d = chartData(song, o, labels)
  const line = (parts: { chord: string; text: string }[]) => {
    const only = parts.length > 0 && parts.every((p) => !p.text.trim())
    const plain = parts.every((p) => !p.chord)
    const segs = parts.map((p) => `<span class="seg"><span class="ch">${esc(p.chord) || '&nbsp;'}</span><span class="tx">${esc(p.text) || '&nbsp;'}</span></span>`).join('')
    return `<div class="line${only ? ' only' : plain ? ' plain' : ''}">${segs}</div>`
  }
  const sections = d.sections.map((s) => `<section><h2>${esc(s.label)}</h2>${s.lines.map(line).join('')}</section>`).join('\n')
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(d.title)}</title>
<style>${CSS}html { font-size: ${(12 * o.size) / 100}pt; }</style></head>
<body><div class="sheet">
<h1>${esc(d.title)}</h1>
${d.author ? `<div class="author">${esc(d.author)}</div>` : ''}
${d.facts.length ? `<div class="facts">${d.facts.map((f) => `<span class="fact">${esc(f)}</span>`).join('')}</div>` : ''}
${d.order ? `<div class="order">${esc(d.order)}</div>` : ''}
<div class="body${o.columns === 2 ? ' two' : ''}">
${sections}
</div>
${d.footer ? `<footer>${esc(d.footer)}</footer>` : ''}
</div></body></html>`
}

/** A file name for the chart, safe on every computer: "Amazing Grace - chords (A).pdf". */
export function chartFileName(song: ChartSong, word: string): string {
  const written = songKey(song.lyrics, song.key)
  const key = written ? transposeKey(written, cleanSteps(song.transpose ?? 0)) : ''
  const title = (song.title.trim() || 'Song').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${title} - ${word}${key ? ` (${key})` : ''}.pdf`
}
