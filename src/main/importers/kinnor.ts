// Songbooks from Kinnor, the songbook app for phones: one ChordPro file (.cho) that
// holds a whole book, each song after a {new_song} line with its number, title, key,
// credits and chords. A single song shared from Kinnor is written the same way,
// without the {new_song} line.
//
// Kinnor marks the parts of a song with {verse}, {chorus}, {bridge}, {prechorus},
// {intro}, {ending} and {tag} (or the start_of_ forms). Unlike plain ChordPro,
// {chorus} here starts the chorus instead of repeating it.
//
// Zamar keeps the book and the number as tags ("sda hymnal", "sda 108"), so they
// travel with the song everywhere tags do, and a search for "108" or "sda 108" finds it.

import { parseSections, sectionsToText } from '../../shared/song'
import { hasChords, stripChords } from '../../shared/chords'
import { bookShort, numberTag } from '../../shared/songbook'
import { baseName, emptySong, type ParsedSong } from './common'

const NEW_SONG = /^\{\s*(?:new_song|ns)\s*\}\s*$/im
const KINNOR_PART = /^\{\s*(?:verse|bridge|prechorus|pre_chorus|intro|ending|number|new_song|ns)\s*(?::[^}]*)?\}\s*$/im

/** A file that holds a whole Kinnor book. */
export function isKinnorBook(text: string): boolean {
  return NEW_SONG.test(text)
}

/** A ChordPro file written the way Kinnor writes songs. */
export function isKinnorSong(text: string): boolean {
  return KINNOR_PART.test(text)
}

type Kind = 'verse' | 'chorus' | 'bridge' | 'prechorus' | 'intro' | 'ending' | 'tag'

const STARTS: Record<string, Kind> = {
  verse: 'verse',
  start_of_verse: 'verse',
  sov: 'verse',
  chorus: 'chorus',
  start_of_chorus: 'chorus',
  soc: 'chorus',
  bridge: 'bridge',
  start_of_bridge: 'bridge',
  sob: 'bridge',
  prechorus: 'prechorus',
  pre_chorus: 'prechorus',
  start_of_prechorus: 'prechorus',
  intro: 'intro',
  ending: 'ending',
  tag: 'tag'
}

const HEADER: Record<Kind, string> = {
  verse: 'Verse',
  chorus: 'Chorus',
  bridge: 'Bridge',
  prechorus: 'Pre-Chorus',
  intro: 'Intro',
  ending: 'Ending',
  tag: 'Tag'
}

function cleanTag(s: string): string {
  return s.replace(/[,;#\n"]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** One song in Kinnor's ChordPro. book is the name of the book it came in, when it came in one. */
export function parseKinnorSong(text: string, book = '', fileName = ''): ParsedSong {
  const song = emptySong()
  const meta: Record<string, string> = {}
  const blocks: { kind: Kind; label: string; lines: string[] }[] = []
  let kind: Kind = 'verse'
  let label = ''
  let lines: string[] = []
  const flush = (): void => {
    if (lines.length) blocks.push({ kind, label, lines })
    lines = []
    label = ''
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    const d = line.match(/^\{\s*([a-zA-Z_]+)\s*(?::\s*(.*?))?\s*\}$/)
    if (d) {
      const name = d[1].toLowerCase()
      const val = (d[2] ?? '').trim()
      if (STARTS[name]) {
        flush()
        kind = STARTS[name]
        label = val
      } else if (name.startsWith('end_of') || ['eov', 'eoc', 'eob'].includes(name)) {
        flush()
        kind = 'verse'
      } else if (val) meta[name === 't' ? 'title' : name] = val
      continue
    }
    if (!line) {
      flush()
      continue
    }
    if (line.startsWith('#')) continue
    // Chords stay in the words for the band; a line of chords alone is not words.
    const words = stripChords(raw).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
    if (!words) continue
    lines.push(hasChords(raw) ? raw.replace(/\s+/g, ' ').trim() : words)
  }
  flush()

  const out: string[] = []
  for (const b of blocks) {
    // Kinnor's own name for the part is kept when it is a plain one ("Verse 3", "Refrain").
    const own = b.label && isHeader(b.label) ? b.label : ''
    out.push(`[${own || HEADER[b.kind]}]`, ...b.lines, '')
  }
  const sections = parseSections(out.join('\n'))
  song.lyrics = sectionsToText(sections)

  // A hymn with one chorus is sung verse, chorus, verse, chorus: Kinnor shows it that way too.
  const codes = sections.map((s) => s.code)
  const choruses = codes.filter((c) => /^C\d*(-\d+)?$/.test(c))
  const verses = codes.filter((c) => /^V\d/.test(c))
  if (choruses.length === 1 && verses.length > 1) {
    const order: string[] = []
    const rest = codes.filter((c) => c !== choruses[0])
    rest.forEach((c, i) => {
      order.push(c)
      const leadsOn = rest[i + 1]?.startsWith('P')
      if ((c.startsWith('V') && !leadsOn) || c.startsWith('P')) order.push(choruses[0])
    })
    song.arrangement = order.join(' ')
  }

  song.title = (meta.title ?? '').trim() || baseName(fileName) || sections[0]?.lines[0]?.replace(/\[[^\]]*\]/g, '') || 'Untitled song'
  const people = [meta.lyricist, meta.composer, meta.artist, meta.translator].map((p) => (p ?? '').trim()).filter(Boolean)
  song.author = [...new Set(people)].join(', ')
  song.copyright = meta.copyright ?? ''
  song.ccli = meta.ccli ?? meta.ccli_number ?? ''
  if (meta.key) song.key = meta.key.slice(0, 8)

  const tags: string[] = []
  const bookName = cleanTag(book)
  if (bookName) tags.push(bookName)
  const number = cleanTag(meta.number ?? '')
  if (number) {
    song.number = number
    tags.push(numberTag(bookShort(bookName), number))
  }
  const topic = cleanTag(meta.topic ?? '')
  if (topic) tags.push(topic)
  song.tags = [...new Set(tags.map((t) => t.toLowerCase()))].join(', ')
  return song
}

function isHeader(label: string): boolean {
  const s = parseSections(`[${label}]\nx`)
  return s.length === 1 && s[0].lines.length === 1
}

/** The book's name: Kinnor writes "# Name - 695 songs, 600 with chords" on the first line. */
export function kinnorBookName(text: string, fileName = ''): string {
  const first = text.replace(/^\uFEFF/, '').split('\n', 1)[0].trim()
  const m = first.match(/^#\s*(.+?)\s+-\s+\d+\s+songs?\b/i)
  return (m?.[1] ?? baseName(fileName)).trim()
}

/** Every song of a Kinnor book file, in the book's order. */
export function parseKinnorBook(text: string, fileName = ''): ParsedSong[] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const book = kinnorBookName(clean, fileName)
  const parts = clean.split(/^\{\s*(?:new_song|ns)\s*\}[ \t]*$/im).slice(1)
  return parts.filter((p) => p.trim()).map((p) => parseKinnorSong(p, book))
}
