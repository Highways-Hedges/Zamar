// Song text: sections, arrangement, slide splitting and paste-and-clean.
//
// Lyrics are stored as plain text with section headers in square brackets:
//
//   [Verse 1]
//   Amazing grace! How sweet the sound
//   That saved a wretch like me!
//
//   [Chorus]
//   ...
//
// Chords for the band may sit inside the words, ChordPro style: [G]Amazing [C]grace
// (see chords.ts). A song can also carry its words in a second language, written
// with the same part names; each slide then shows the matching lines of both.

import { chordsAboveToInline, hasChords, plainLyrics, stripChords } from './chords'

export interface Section {
  /** Short code used in arrangements: V1, C, C2, B, P, T, E, I */
  code: string
  label: string
  lines: string[]
}

export interface SongSlide {
  /** Section code, e.g. V1 */
  code: string
  label: string
  text: string
  /** 1-based index inside its section, and how many slides the section has. */
  part: number
  parts: number
  /** The same lines with their chords, when the song has chords. */
  chords?: string
  /** The matching lines in the song's second language, when it has one. */
  second?: string
}

const SECTION_WORDS: [RegExp, string, string][] = [
  // English first, then the words Spanish, Portuguese, French, Italian and German song sheets use.
  [/^(verse|vers|v|strophe|couplet|estrofa|stanza|verso|estrofe|strofa)$/i, 'V', 'Verse'],
  [/^(chorus|refrain|ch|c|coro|refrão|refrao|ref|estribillo|ritornello|kehrvers)$/i, 'C', 'Chorus'],
  [/^(pre-?chorus|prechorus|pre|p|lift|channel|pre-?coro|pr[eé]-?refr[aã]o|pre-?estribillo|pr[eé]-?refrain)$/i, 'P', 'Pre-Chorus'],
  [/^(bridge|b|br|puente|ponte|pont|brücke)$/i, 'B', 'Bridge'],
  [/^(tag|t|vamp)$/i, 'T', 'Tag'],
  [/^(ending|end|outro|coda|e)$/i, 'E', 'Ending'],
  [/^(intro|i)$/i, 'I', 'Intro'],
  [/^(interlude|instrumental)$/i, 'N', 'Interlude']
]

/** Recognise a header line like "Verse 1", "[Chorus]", "CHORUS 2:", "Refrain", "V1". */
export function parseHeader(line: string): { kind: string; label: string; num?: number } | null {
  let t = line.trim()
  const bracket = t.match(/^[[({](.+)[\])}]$/)
  if (bracket) t = bracket[1].trim()
  t = t.replace(/[:.]$/, '').trim()
  if (!t || t.length > 24) return null
  const m = t.match(/^([\p{L}-]+?)\s*(\d+)?$/u)
  if (!m) return null
  const word = m[1]
  const num = m[2] ? parseInt(m[2], 10) : undefined
  // Single letters only count with a number or in brackets, to avoid eating lyric lines like "I".
  if (word.length === 1 && num === undefined && !bracket) return null
  for (const [re, kind, label] of SECTION_WORDS) {
    if (re.test(word)) return { kind, label, num }
  }
  return null
}

export function parseSections(text: string): Section[] {
  const sections: Section[] = []
  const counters: Record<string, number> = {}
  let current: Section | null = null
  let explicit = false

  const start = (kind: string, label: string, num?: number): Section => {
    let n = num
    if (n === undefined) {
      n = (counters[kind] ?? 0) + 1
    }
    counters[kind] = Math.max(counters[kind] ?? 0, n)
    // Verses are always numbered; other kinds only from the second one.
    const code = kind === 'V' ? `V${n}` : n > 1 ? `${kind}${n}` : kind
    const full = kind === 'V' || n > 1 ? `${label} ${n}` : label
    let unique = code
    let k = 2
    while (sections.some((s) => s.code === unique)) unique = `${code}-${k++}`
    const s: Section = { code: unique, label: full, lines: [] }
    sections.push(s)
    return s
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '')
    const header = parseHeader(line)
    if (header) {
      current = start(header.kind, header.label, header.num)
      explicit = true
      continue
    }
    if (!line.trim()) {
      // A blank line ends a section that had no header; with a header it ends the block
      // only if the next non-blank line starts a new header or we were auto-numbering.
      if (current && !explicit && current.lines.length) current = null
      else if (current && explicit && current.lines.length) {
        current = null
        explicit = false
      }
      continue
    }
    if (!current) {
      current = start('V', 'Verse')
      explicit = false
    }
    current.lines.push(line.trim())
  }
  return sections.filter((s) => s.lines.length > 0)
}

export function parseArrangement(arr: string | null | undefined, sections: Section[]): Section[] {
  const byCode = new Map(sections.map((s) => [s.code.toUpperCase(), s]))
  const tokens = (arr ?? '').split(/[\s,]+/).filter(Boolean)
  const out: Section[] = []
  for (const t of tokens) {
    const s = byCode.get(t.toUpperCase())
    if (s) out.push(s)
  }
  return out.length ? out : sections
}

/** Split lines into groups of `perSlide` (0 = whole section), avoiding a lonely last line. */
export function chunkLines(lines: string[], perSlide: number): string[][] {
  if (perSlide <= 0 || lines.length <= perSlide) return [lines]
  const count = Math.ceil(lines.length / perSlide)
  const out: string[][] = []
  // Spread lines evenly so 5 lines at 4 per slide become 3 + 2, not 4 + 1.
  const base = Math.floor(lines.length / count)
  let extra = lines.length % count
  let i = 0
  for (let c = 0; c < count; c++) {
    const size = base + (extra > 0 ? 1 : 0)
    if (extra > 0) extra--
    out.push(lines.slice(i, i + size))
    i += size
  }
  return out
}

/** Split lines into exactly `count` groups, as evenly as possible (for a second language). */
export function splitInto(lines: string[], count: number): string[][] {
  if (count <= 1) return [lines]
  const out: string[][] = []
  let i = 0
  for (let c = 0; c < count; c++) {
    const size = Math.round(((c + 1) * lines.length) / count) - Math.round((c * lines.length) / count)
    out.push(lines.slice(i, i + size))
    i += size
  }
  return out
}

/** The section of the second language that goes with a section of the first. */
function matchSection(main: Section[], second: Section[], s: Section): Section | undefined {
  if (!second.length) return undefined
  const byCode = second.find((x) => x.code.toUpperCase() === s.code.toUpperCase())
  if (byCode) return byCode
  // Without matching part names, pair them in order when both have the same number of parts.
  if (second.length === main.length) return second[main.indexOf(s)]
  return undefined
}

export function buildSongSlides(
  lyrics: string,
  arrangement: string | null | undefined,
  linesPerSlide: number,
  secondLyrics?: string | null
): SongSlide[] {
  const sections = parseSections(lyrics)
  const order = parseArrangement(arrangement, sections)
  const withChords = hasChords(lyrics)
  const seconds = secondLyrics && secondLyrics.trim() ? parseSections(plainLyrics(secondLyrics)) : []
  const slides: SongSlide[] = []
  for (const s of order) {
    // Lines that hold only chords (an intro bar) are not words: leave them out.
    const lines = withChords ? s.lines.filter((l) => stripChords(l).trim()) : s.lines
    if (!lines.length) continue
    const chunks = chunkLines(lines, linesPerSlide)
    const twin = matchSection(sections, seconds, s)
    let twinChunks: string[][] | null = null
    if (twin) {
      // Same number of lines: split exactly as the first language, so line 3 sits under line 3.
      if (twin.lines.length === lines.length) {
        twinChunks = []
        let k = 0
        for (const c of chunks) {
          twinChunks.push(twin.lines.slice(k, k + c.length))
          k += c.length
        }
      } else twinChunks = splitInto(twin.lines, chunks.length)
    }
    chunks.forEach((c, i) => {
      const slide: SongSlide = {
        code: s.code,
        label: s.label,
        text: withChords ? c.map((l) => stripChords(l).trim()).join('\n') : c.join('\n'),
        part: i + 1,
        parts: chunks.length
      }
      if (withChords && c.some((l) => hasChords(l))) slide.chords = c.join('\n')
      const tw = twinChunks?.[i]
      if (tw && tw.length) slide.second = tw.join('\n')
      slides.push(slide)
    })
  }
  return slides
}

export function sectionsToText(sections: Section[]): string {
  return sections.map((s) => `[${s.label}]\n${s.lines.join('\n')}`).join('\n\n')
}

// ---------------------------------------------------------------- paste-and-clean

const CHORD = /^[A-G](?:#|b|♯|♭)?(?:maj|min|m|M|sus|dim|aug|add|°|ø|\+)?\d*(?:(?:sus|add|maj|b|#)\d+)*(?:\/[A-G](?:#|b|♯|♭)?)?$/

export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter((t) => t && t !== '|' && t !== '-' && !/^\(?x\d\)?$/i.test(t))
  if (!tokens.length) return false
  return tokens.every((t) => CHORD.test(t.replace(/[()]/g, '')))
}

const JUNK = [
  /advertis/i, /\bshare\b/i, /\bprint\b/i, /\bembed\b/i, /https?:\/\//i, /www\./i, /\blyrics\b.*\b(site|by|com)\b/i,
  /^\s*\.{3,}\s*$/, /^\s*(copyright|©|ccli|all rights reserved|used by permission|for use solely)/i, /^\s*\|/,
  /^\s*(chords?|tabs?|capo|key of|tempo|bpm|time signature)\b/i, /^\s*(sign in|log in|subscribe|download)\b/i
]

export interface CleanResult {
  text: string
  /** Lines we removed that look like a copyright or author line, so the editor can offer them. */
  copyright?: string
}

export function cleanPastedLyrics(input: string, opts: { keepChords?: boolean } = {}): CleanResult {
  const keep = !!opts.keepChords
  // Chords written above the words become chords inside the words, so they are not lost.
  const source = keep ? chordsAboveToInline(input.replace(/\u00a0/g, ' '), (l) => !!parseHeader(l)) : input
  const lines = source.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n')
  const out: string[] = []
  let copyright: string | undefined
  let first = true

  for (let raw of lines) {
    raw = raw.replace(/\t/g, ' ').replace(/\s+$/, '')
    let line = raw.trim()
    if (!line) {
      out.push('')
      continue
    }
    if (first && /lyrics/i.test(line) && line.length < 90) {
      first = false
      continue
    }
    first = false
    if (/^(©|\(c\)|copyright)/i.test(line) && !copyright) {
      copyright = line.replace(/^(\(c\)|copyright)\s*/i, '© ').replace(/^©\s*©/, '©')
      continue
    }
    if (JUNK.some((re) => re.test(line))) continue
    if (isChordLine(line)) continue
    // Inline chords like [G] or [Am7] or ^C
    if (!keep) line = line.replace(/\[[A-G][^\]\s]{0,8}\]/g, '').replace(/\s{2,}/g, ' ').trim()
    else if (!stripChords(line).trim()) continue
    // Repeat marks
    line = line.replace(/\s*[([]?\s*(x\s?\d|\d\s?x|repeat)\s*[)\]]?\s*$/i, '').trim()
    if (!line) continue
    // "1." or "1" alone: a verse number
    const numOnly = line.match(/^(\d{1,2})[.)]?$/)
    if (numOnly) {
      out.push(`[Verse ${numOnly[1]}]`)
      continue
    }
    // "1. When peace like a river": verse number then lyric
    const numLead = line.match(/^(\d{1,2})[.)]\s+(.+)$/)
    if (numLead) {
      out.push(`[Verse ${numLead[1]}]`, numLead[2])
      continue
    }
    const header = parseHeader(line)
    if (header) {
      const label = header.kind === 'V' || header.num ? `${header.label} ${header.num ?? ''}`.trim() : header.label
      out.push(`[${label}]`)
      continue
    }
    out.push(line)
  }

  // Collapse blank lines, and drop blanks straight after a header.
  const tidy: string[] = []
  for (const l of out) {
    if (!l && (!tidy.length || !tidy[tidy.length - 1] || /^\[.*\]$/.test(tidy[tidy.length - 1]))) continue
    if (/^\[.*\]$/.test(l) && tidy.length && tidy[tidy.length - 1]) tidy.push('')
    tidy.push(l)
  }
  while (tidy.length && !tidy[tidy.length - 1]) tidy.pop()
  // Number verses that came without numbers, through a round trip.
  const sections = parseSections(tidy.join('\n'))
  return { text: sectionsToText(sections), copyright }
}

/** First lyric line, used in search results. */
export function firstLine(lyrics: string): string {
  const s = parseSections(plainLyrics(lyrics))
  return s[0]?.lines[0] ?? ''
}
