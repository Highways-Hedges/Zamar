// Turn the words of a slide deck into Zamar content: a song with parts when the
// deck looks like song words, otherwise a plain slide show (for sermons).
// Also reads the words of a Word (.docx) file.

import { unzipSync } from 'fflate'
import { parseHeader, parseSections, sectionsToText, type Section } from '../../shared/song'
import { baseName, child, decodeText, descendants, emptySong, parseXmlTree, type ParsedSong, type XNode } from './common'
import { parsePlainText } from './songs'
import type { Deck } from './pptx'

export type DeckWords =
  | { kind: 'song'; song: ParsedSong }
  | { kind: 'slides'; title: string; slides: { label: string; text: string }[] }

const CREDIT = /(©|\(c\)|copyright|ccli|public domain|words:|music:|words and music|all rights reserved)/i

/** Decide whether the slides are a song, and build it. */
export function deckWords(deck: Deck, fileName: string): DeckWords {
  const shown = deck.slides.filter((s) => !s.hidden)
  const texts = shown.map((s) => s.lines.join('\n').trim())
  const title = deck.title || baseName(fileName)
  const nonEmpty = texts.filter(Boolean)
  const counts = new Map<string, number>()
  for (const t of nonEmpty) counts.set(t, (counts.get(t) ?? 0) + 1)
  const labelled = shown.filter((s) => s.lines.length > 1 && parseHeader(s.lines[0])).length
  const repeated = [...counts.values()].filter((c) => c > 1).length
  const bullets = shown.some((s) => s.shapes.some((sh) => sh.text?.paras.some((p) => p.bullet && p.runs.some((r) => r.text.trim()))))
  const avgLines = nonEmpty.reduce((n, t) => n + t.split('\n').length, 0) / Math.max(1, nonEmpty.length)
  const looksLikeSong = avgLines <= 10 && (labelled >= 1 || (!bullets && repeated >= 1 && nonEmpty.length >= 3))

  if (!looksLikeSong) {
    return {
      kind: 'slides',
      title,
      slides: shown.map((s, i) => ({ label: String(i + 1), text: s.lines.join('\n') }))
    }
  }

  const song = emptySong()
  let start = 0
  // A short first slide that never repeats is the title slide.
  if (texts[0] && texts[0].split('\n').length <= 2 && counts.get(texts[0]) === 1 && !parseHeader(shown[0].lines[0] ?? '')) {
    song.title = shown[0].lines[0]
    if (shown[0].lines[1] && !CREDIT.test(shown[0].lines[1])) song.author = shown[0].lines[1]
    start = 1
  }
  let end = texts.length
  // A last slide with copyright or CCLI words is the credit, not a part to sing.
  if (end - start > 1 && CREDIT.test(texts[end - 1]) && texts[end - 1].split('\n').length <= 4) {
    song.copyright = texts[end - 1].split('\n').join(' · ')
    end--
  }

  const sections: Section[] = []
  const order: number[] = []
  const byText = new Map<string, number>()
  let verse = 0
  let maxLines = 1
  const chorusTexts = new Set([...counts.entries()].filter(([, c]) => c > 1).map(([t]) => t))
  let choruses = 0
  for (let i = start; i < end; i++) {
    let lines = shown[i].lines.slice()
    if (!lines.length) continue
    const head = lines.length > 1 ? parseHeader(lines[0]) : null
    if (head) lines = lines.slice(1)
    const key = lines.join('\n')
    const known = byText.get(key)
    if (known !== undefined) {
      order.push(known)
      continue
    }
    let label: string
    if (head) label = head.num ? `${head.label} ${head.num}` : head.label
    else if (chorusTexts.has(texts[i])) label = ++choruses > 1 ? `Chorus ${choruses}` : 'Chorus'
    else label = `Verse ${++verse}`
    // Slides with the same label belong to one part (a verse split over two slides).
    const same = head ? sections.findIndex((s) => s.label === label) : -1
    if (same >= 0 && order[order.length - 1] === same) {
      sections[same].lines.push(...lines)
      byText.set(key, same)
      maxLines = Math.max(maxLines, lines.length)
      continue
    }
    sections.push({ code: '', label, lines })
    byText.set(key, sections.length - 1)
    order.push(sections.length - 1)
    maxLines = Math.max(maxLines, lines.length)
  }
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  const coded = parseSections(song.lyrics)
  const arrangement = order.map((i) => coded[i]?.code).filter(Boolean)
  const plain = coded.map((s) => s.code)
  song.arrangement = arrangement.join(' ') === plain.join(' ') ? '' : arrangement.join(' ')
  song.linesPerSlide = Math.min(8, Math.max(2, maxLines))
  if (!song.title) song.title = title || coded[0]?.lines[0] || 'Untitled song'
  return { kind: 'song', song }
}

// ---------------------------------------------------------------- Word

function paragraphText(p: XNode): string {
  let out = ''
  const walk = (n: XNode) => {
    for (const c of n.children) {
      if (c.name === 't') out += c.text
      else if (c.name === 'tab') out += ' '
      else if (c.name === 'br' || c.name === 'cr') out += '\n'
      else if (c.name !== 'rPr' && c.name !== 'pPr' && c.name !== 'del' && c.name !== 'instrText') walk(c)
    }
  }
  walk(p)
  return out
}

/** The text of a Word (.docx) file, one line per paragraph. */
export function docxText(data: Uint8Array): string {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(data)
  } catch {
    throw new Error('This Word file could not be opened. Old .doc files are not supported: save it as .docx first.')
  }
  const doc = files['word/document.xml']
  if (!doc) throw new Error('This is not a Word (.docx) file.')
  const body = child(parseXmlTree(decodeText(doc)), 'body')
  const lines: string[] = []
  const walk = (n: XNode | undefined) => {
    for (const c of n?.children ?? []) {
      if (c.name === 'p') lines.push(paragraphText(c))
      else if (c.name === 'tbl') for (const p of descendants(c, 'p')) lines.push(paragraphText(p))
      else if (c.name === 'sdt') walk(child(c, 'sdtContent'))
    }
  }
  walk(body)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
}

export function parseDocxSong(data: Uint8Array, fileName: string): ParsedSong {
  const text = docxText(data)
  if (!text.trim()) throw new Error('This Word file has no words in it.')
  return parsePlainText(text, fileName)
}
