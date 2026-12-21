// Song importers: OpenLyrics XML, ChordPro, CCLI SongSelect (.txt and .usr), plain text.

import { cleanPastedLyrics, parseHeader, parseSections, sectionsToText, type Section } from '../../shared/song'
import { hasChords, stripChords } from '../../shared/chords'
import { baseName, decodeEntities, emptySong, tidySpaces, type ParsedSong } from './common'

// ---------------------------------------------------------------- OpenLyrics

const OL_KIND: Record<string, [string, string]> = {
  v: ['V', 'Verse'],
  c: ['C', 'Chorus'],
  p: ['P', 'Pre-Chorus'],
  b: ['B', 'Bridge'],
  e: ['E', 'Ending'],
  i: ['I', 'Intro'],
  o: ['N', 'Interlude']
}

/** "v1" -> Verse 1, "c" -> Chorus, "c2" -> Chorus 2, "v1a" -> Verse 1 (part a). */
export function openLyricsLabel(name: string): string {
  const m = name.trim().toLowerCase().match(/^([a-z])(\d*)([a-z]?)$/)
  if (!m) return name
  const [, k, num] = m
  const kind = OL_KIND[k] ?? OL_KIND.v
  const n = num ? parseInt(num, 10) : 1
  return kind[0] === 'V' ? `${kind[1]} ${n}` : n > 1 ? `${kind[1]} ${n}` : kind[1]
}

function inner(xml: string, tag: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, 'gi')
  return [...xml.matchAll(re)].map((m) => m[2])
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<comment>[\s\S]*?<\/comment>/gi, '').replace(/<[^>]+>/g, ''))
}

export function parseOpenLyrics(xml: string): ParsedSong {
  const song = emptySong()
  if (!/<song[\s>]/i.test(xml)) throw new Error('This is not an OpenLyrics song file.')
  const props = inner(xml, 'properties')[0] ?? ''
  song.title = tidySpaces(stripTags(inner(props, 'title')[0] ?? ''))
  song.author = inner(props, 'author').map((a) => tidySpaces(stripTags(a))).filter(Boolean).join(', ')
  song.copyright = tidySpaces(stripTags(inner(props, 'copyright')[0] ?? ''))
  song.ccli = tidySpaces(stripTags(inner(props, 'ccliNo')[0] ?? ''))
  const order = tidySpaces(stripTags(inner(props, 'verseOrder')[0] ?? ''))

  const sections: Section[] = []
  const lyrics = inner(xml, 'lyrics')[0] ?? ''
  for (const m of lyrics.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi)) {
    const name = m[1].match(/name\s*=\s*["']([^"']+)["']/i)?.[1] ?? 'v1'
    const label = openLyricsLabel(name)
    const lines: string[] = []
    for (const block of inner(m[2], 'lines')) {
      const text = stripTags(block.replace(/<br\s*\/?>/gi, '\n'))
      for (const l of text.split('\n')) if (l.trim()) lines.push(l.replace(/\s+/g, ' ').trim())
    }
    const existing = sections.find((s) => s.label === label)
    if (existing) existing.lines.push(...lines)
    else sections.push({ code: '', label, lines })
  }
  song.lyrics = sectionsToText(sections)
  // Map the verse order through the same labels to our section codes.
  if (order) {
    const codes = parseSections(song.lyrics)
    const byLabel = new Map(codes.map((s) => [s.label, s.code]))
    const arr: string[] = []
    let prevLabel = ''
    for (const t of order.split(/\s+/)) {
      const label = openLyricsLabel(t)
      const code = byLabel.get(label)
      // "v1a v1b" are two parts of one section, which we keep together.
      const isPart = /^[a-z]\d*[a-z]$/i.test(t)
      if (code && !(isPart && label === prevLabel)) arr.push(code)
      prevLabel = label
    }
    song.arrangement = arr.join(' ')
  }
  if (!song.title) song.title = parseSections(song.lyrics)[0]?.lines[0] ?? 'Untitled song'
  return song
}

// ---------------------------------------------------------------- ChordPro

export function parseChordPro(text: string, fileName = ''): ParsedSong {
  const song = emptySong()
  const out: string[] = []
  let inChorus = false
  let pendingLabel: string | null = null
  const authors: string[] = []

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (line.startsWith('#')) continue
    const d = line.match(/^\{\s*([\w_-]+)\s*(?::\s*(.*?))?\s*\}$/)
    if (d) {
      const key = d[1].toLowerCase()
      const val = (d[2] ?? '').trim()
      switch (key) {
        case 'title':
        case 't':
          song.title = val
          break
        case 'artist':
        case 'composer':
        case 'lyricist':
        case 'subtitle':
        case 'st':
          if (val && !authors.includes(val)) authors.push(val)
          break
        case 'copyright':
          song.copyright = val
          break
        case 'ccli':
        case 'ccli_number':
          song.ccli = val
          break
        case 'key':
          // The key the chords are written in, for the band.
          song.key = val.slice(0, 8)
          break
        case 'start_of_chorus':
        case 'soc':
          out.push('', `[${val || 'Chorus'}]`)
          inChorus = true
          break
        case 'end_of_chorus':
        case 'eoc':
          inChorus = false
          out.push('')
          break
        case 'start_of_verse':
        case 'sov':
          out.push('', `[${val || 'Verse'}]`)
          break
        case 'start_of_bridge':
        case 'sob':
          out.push('', `[${val || 'Bridge'}]`)
          break
        case 'comment':
        case 'c':
        case 'comment_italic':
        case 'ci':
        case 'comment_box':
        case 'cb':
          if (parseHeader(val)) pendingLabel = val
          break
        case 'chorus':
          // {chorus} repeats the chorus: our arrangement handles repeats, so skip.
          break
        default:
          break
      }
      continue
    }
    // Chords stay in the words for the band ([G]Amazing grace); a line of chords alone is not words.
    const lyric = stripChords(raw).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
    if (!lyric) {
      if (!inChorus) out.push('')
      continue
    }
    if (pendingLabel) {
      out.push('', `[${pendingLabel}]`)
      pendingLabel = null
    }
    out.push(hasChords(raw) ? raw.replace(/\s+/g, ' ').trim() : lyric)
  }
  song.author = authors.join(', ')
  song.lyrics = sectionsToText(parseSections(out.join('\n')))
  if (!song.title) song.title = baseName(fileName) || parseSections(song.lyrics)[0]?.lines[0] || 'Untitled song'
  return song
}

// ---------------------------------------------------------------- CCLI SongSelect

export function isSongSelectText(text: string): boolean {
  return /CCLI Song\s*#/i.test(text) || /SongSelect/i.test(text)
}

export function parseSongSelectText(text: string): ParsedSong {
  const song = emptySong()
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  // Footer starts at "CCLI Song #".
  let footerAt = lines.findIndex((l) => /^\s*CCLI Song\s*#/i.test(l))
  if (footerAt < 0) footerAt = lines.length
  const footer = lines.slice(footerAt)
  const body = lines.slice(0, footerAt)
  // Title is the first non-empty line.
  const ti = body.findIndex((l) => l.trim())
  song.title = ti >= 0 ? body[ti].trim() : ''
  const lyricLines = body.slice(ti + 1)
  song.ccli = footer[0]?.match(/#\s*(\d+)/)?.[1] ?? ''
  for (const f of footer.slice(1)) {
    const t = f.trim()
    if (!t) continue
    if (/^(©|\(c\)|copyright)/i.test(t)) song.copyright = t.replace(/^\(c\)/i, '©')
    else if (/for use solely|ccli license|all rights reserved|www\.ccli/i.test(t)) continue
    else if (!song.author) song.author = t.split('|').map((a) => a.trim()).filter(Boolean).join(', ')
  }
  song.lyrics = sectionsToText(parseSections(lyricLines.join('\n')))
  return song
}

export function parseSongSelectUsr(text: string): ParsedSong {
  const song = emptySong()
  const get = (key: string) => text.match(new RegExp(`^${key}=(.*)$`, 'mi'))?.[1]?.trim() ?? ''
  song.title = get('Title')
  song.author = get('Author').split('|').map((a) => a.trim()).filter(Boolean).join(', ')
  song.copyright = get('Copyright').replace(/\|/g, ', ')
  const section = text.match(/^\[S\s*A?(\d+)\]/m)
  song.ccli = section?.[1] ?? ''
  const fields = get('Fields').split('/t')
  const words = get('Words').split('/t')
  const sections: Section[] = []
  fields.forEach((f, i) => {
    const label = f.trim() || `Verse ${i + 1}`
    const lines = (words[i] ?? '').split('/n').map((l) => l.trim()).filter(Boolean)
    if (lines.length) sections.push({ code: '', label, lines })
  })
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  if (!song.title) throw new Error('This SongSelect file has no title.')
  return song
}

// ---------------------------------------------------------------- plain text and paste

export function parsePlainText(text: string, fileName = ''): ParsedSong {
  const song = emptySong()
  if (isSongSelectText(text)) return parseSongSelectText(text)
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const firstIdx = lines.findIndex((l) => l.trim())
  let rest = lines
  // A short first line followed by a blank line is the title, unless it is a section header.
  if (
    firstIdx >= 0 &&
    lines[firstIdx].trim().length < 70 &&
    !lines[firstIdx + 1]?.trim() &&
    !parseHeader(lines[firstIdx])
  ) {
    song.title = lines[firstIdx].trim().replace(/\s+lyrics$/i, '')
    rest = lines.slice(firstIdx + 1)
  }
  const cleaned = cleanPastedLyrics(rest.join('\n'))
  song.lyrics = cleaned.text
  song.copyright = cleaned.copyright ?? ''
  if (!song.title) song.title = baseName(fileName) || parseSections(song.lyrics)[0]?.lines[0] || 'Untitled song'
  return song
}

/** Pick the importer from the file name and content. */
export function parseSongFile(fileName: string, text: string): ParsedSong {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  if (ext === 'usr') return parseSongSelectUsr(text)
  if (ext === 'xml' || /^\s*(<\?xml[^>]*>\s*)?<song[\s>]/i.test(text)) return parseOpenLyrics(text)
  if (['cho', 'chordpro', 'crd', 'pro', 'chopro'].includes(ext) || /^\s*\{\s*(title|t)\s*:/im.test(text)) {
    return parseChordPro(text, fileName)
  }
  if (ext === 'txt' || ext === '' || ext === 'text') return parsePlainText(text, fileName)
  throw new Error('Zamar cannot read this kind of file yet.')
}

export const SONG_EXTENSIONS = ['xml', 'cho', 'chordpro', 'crd', 'pro', 'chopro', 'txt', 'usr', 'zip']
