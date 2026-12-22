// ProPresenter 7 songs (.pro) and bundles (.proBundle, a zip with a .pro file
// and its media). A ProPresenter 7 file is a protocol buffer. Zamar has no
// copy of ProPresenter's schema, so it walks the raw fields and uses the few
// field numbers that have stayed the same across versions:
//   Presentation: 3 name, 10 selected arrangement, 11 arrangements, 12 cue groups, 13 cues, 14 CCLI
//   CueGroup: 1 group (2 = name), 2 cue ids        Cue: 1 id
//   Arrangement: 2 name, 3 group ids               UUID: 1 string
// Words are found by looking for RTF text ("{\rtf") anywhere inside a cue,
// so changes deeper in the schema do not matter.

import { unzipSync } from 'fflate'
import { parseSections, sectionsToText, type Section } from '../../shared/song'
import { baseName, emptySong, tidySpaces, type ParsedSong } from './common'
import { rtfToText } from './apps'

// ---------------------------------------------------------------- protobuf wire format

export interface PbField {
  field: number
  wire: number
  /** Varints and fixed numbers. */
  num?: number
  /** Length-delimited bytes. */
  bytes?: Uint8Array
}

function readVarint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0
  let mul = 1
  for (let i = 0; i < 10; i++) {
    if (pos >= buf.length) throw new Error('truncated varint')
    const b = buf[pos++]
    result += (b & 0x7f) * mul
    mul *= 128
    if (!(b & 0x80)) return [result, pos]
  }
  throw new Error('bad varint')
}

/** Every top-level field of a protobuf message. Throws when the bytes are not a message. */
export function pbFields(buf: Uint8Array): PbField[] {
  const out: PbField[] = []
  let pos = 0
  while (pos < buf.length) {
    const [key, p] = readVarint(buf, pos)
    pos = p
    const field = Math.floor(key / 8)
    const wire = key & 7
    if (field < 1 || field > 536870911) throw new Error('bad field number')
    if (wire === 0) {
      const [v, q] = readVarint(buf, pos)
      out.push({ field, wire, num: v })
      pos = q
    } else if (wire === 1) {
      if (pos + 8 > buf.length) throw new Error('truncated fixed64')
      out.push({ field, wire, num: new DataView(buf.buffer, buf.byteOffset + pos, 8).getFloat64(0, true) })
      pos += 8
    } else if (wire === 2) {
      const [len, q] = readVarint(buf, pos)
      if (q + len > buf.length) throw new Error('truncated bytes')
      out.push({ field, wire, bytes: buf.subarray(q, q + len) })
      pos = q + len
    } else if (wire === 5) {
      if (pos + 4 > buf.length) throw new Error('truncated fixed32')
      out.push({ field, wire, num: new DataView(buf.buffer, buf.byteOffset + pos, 4).getUint32(0, true) })
      pos += 4
    } else throw new Error('unsupported wire type')
  }
  return out
}

export function tryFields(buf: Uint8Array | undefined): PbField[] | null {
  if (!buf || !buf.length) return null
  try {
    return pbFields(buf)
  } catch {
    return null
  }
}

const utf8 = new TextDecoder('utf-8')

export function str(f: PbField | undefined): string {
  return f?.bytes ? utf8.decode(f.bytes) : ''
}

export function first(fields: PbField[] | null, n: number): PbField | undefined {
  return fields?.find((f) => f.field === n && f.wire === 2)
}

export function all(fields: PbField[] | null, n: number): PbField[] {
  return fields ? fields.filter((f) => f.field === n && f.wire === 2) : []
}

/** A UUID message ({1: "XXXXXXXX-..."}) or a bare string. */
export function uuidOf(f: PbField | undefined): string {
  if (!f?.bytes) return ''
  const inner = tryFields(f.bytes)
  const s = inner && inner.length === 1 ? str(first(inner, 1)) : ''
  return (s || utf8.decode(f.bytes)).trim().toUpperCase()
}

const RTF_START = [0x7b, 0x5c, 0x72, 0x74, 0x66] // {\rtf

function startsWithRtf(b: Uint8Array): boolean {
  return b.length > 5 && RTF_START.every((c, i) => b[i] === c)
}

/** RTF blocks anywhere inside a message, in file order. */
export function findRtf(buf: Uint8Array, depth = 0, out: string[] = []): string[] {
  if (depth > 40) return out
  const fields = tryFields(buf)
  if (!fields) return out
  for (const f of fields) {
    if (!f.bytes) continue
    if (startsWithRtf(f.bytes)) out.push(utf8.decode(f.bytes))
    else findRtf(f.bytes, depth + 1, out)
  }
  return out
}

// ---------------------------------------------------------------- ProPresenter 7

export function textLines(rtf: string): string[] {
  return rtfToText(rtf)
    .split(/\r?\n|\u2028|\u2029/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** Is this a ProPresenter 7 file (a protobuf with RTF in it) rather than an older XML one? */
export function looksLikePro7(data: Uint8Array): boolean {
  const head = utf8.decode(data.subarray(0, 200)).trimStart()
  if (head.startsWith('<')) return false
  const fields = tryFields(data)
  return !!fields && fields.some((f) => f.field === 13 && f.wire === 2)
}

/** A ProPresenter 7 song (.pro). */
export function parsePro7(data: Uint8Array, fileName: string): ParsedSong {
  const root = tryFields(data)
  if (!root) throw new Error('This ProPresenter file could not be read. It may be damaged.')
  const song = emptySong()
  song.title = tidySpaces(str(first(root, 3))) || baseName(fileName)

  // CCLI details: 1 author, 2 artist credits, 3 song title, 4 publisher, 5 copyright year, 6 song number.
  const ccli = tryFields(first(root, 14)?.bytes)
  if (ccli) {
    const num = (n: number) => ccli.find((f) => f.field === n && f.wire === 0)?.num
    song.author = tidySpaces(str(first(ccli, 1)) || str(first(ccli, 2)))
    const year = num(5)
    song.copyright = tidySpaces([year ? `© ${year}` : '', str(first(ccli, 4))].filter(Boolean).join(' '))
    const number = num(6)
    song.ccli = number ? String(number) : ''
    const t = tidySpaces(str(first(ccli, 3)))
    if (t && !str(first(root, 3)).trim()) song.title = t
  }

  // Cues: id -> words.
  const cueText = new Map<string, string[]>()
  const cueOrder: string[] = []
  for (const c of all(root, 13)) {
    const fields = tryFields(c.bytes)
    if (!fields) continue
    const id = uuidOf(first(fields, 1)) || `cue-${cueOrder.length}`
    const lines = findRtf(c.bytes!).flatMap(textLines)
    cueText.set(id, lines)
    cueOrder.push(id)
  }

  // Groups (Verse 1, Chorus...): each lists its cues in order.
  const sections: Section[] = []
  const groupIndex = new Map<string, number>()
  const usedCues = new Set<string>()
  const used = new Map<string, number>()
  for (const g of all(root, 12)) {
    const fields = tryFields(g.bytes)
    if (!fields) continue
    const group = tryFields(first(fields, 1)?.bytes)
    const groupId = uuidOf(first(group, 1))
    let label = tidySpaces(str(first(group, 2))) || 'Verse'
    const cues = all(fields, 2).map(uuidOf)
    const lines = cues.flatMap((id) => {
      usedCues.add(id)
      return cueText.get(id) ?? []
    })
    if (!lines.length) continue
    const n = (used.get(label) ?? 0) + 1
    used.set(label, n)
    if (n > 1) label = `${label} (${n})`
    sections.push({ code: '', label, lines })
    if (groupId) groupIndex.set(groupId, sections.length - 1)
  }
  // No groups (or cues outside any group): one section per slide.
  if (!sections.length) {
    let n = 0
    for (const id of cueOrder) {
      const lines = cueText.get(id) ?? []
      if (lines.length && !usedCues.has(id)) sections.push({ code: '', label: `Verse ${++n}`, lines })
    }
  }
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  if (!song.lyrics.trim()) throw new Error('This ProPresenter file has no words.')

  // The chosen arrangement (order of groups), if any.
  const coded = parseSections(song.lyrics)
  const arrangements = all(root, 11).map((a) => tryFields(a.bytes)).filter((a): a is PbField[] => !!a)
  const selected = uuidOf(first(root, 10))
  const arr = arrangements.find((a) => uuidOf(first(a, 1)) === selected) ?? (arrangements.length === 1 ? arrangements[0] : undefined)
  if (arr) {
    const codes = all(arr, 3).map((id) => coded[groupIndex.get(uuidOf(id)) ?? -1]?.code).filter(Boolean)
    if (codes.length && codes.join(' ') !== coded.map((c) => c.code).join(' ')) song.arrangement = codes.join(' ')
  }
  return song
}

/** A ProPresenter bundle (.proBundle): a zip with one or more .pro files and their media. */
export function parseProBundle(data: Uint8Array): ParsedSong[] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(data)
  } catch {
    throw new Error('This ProPresenter bundle could not be opened. It may be damaged.')
  }
  const pros = Object.keys(files).filter((n) => /\.pro$/i.test(n) && !n.startsWith('__MACOSX'))
  if (!pros.length) throw new Error('There is no song inside this ProPresenter bundle.')
  return pros.map((n) => parsePro7(files[n], n))
}

/** The words of each slide of a ProPresenter 7 file, in file order (empty slides left out). */
export function pro7SlideTexts(data: Uint8Array): string[] {
  const root = tryFields(data)
  if (!root) return []
  return all(root, 13)
    .map((c) => findRtf(c.bytes!).flatMap(textLines).join('\n'))
    .filter(Boolean)
}

export interface Pro7Passage {
  /** e.g. "John 3:16-18". */
  reference: string
  /** e.g. "KJV". */
  version: string
}

/**
 * The Bible passage a ProPresenter 7 file was made from, when it came from
 * ProPresenter's Bible panel. Presentation field 15 is the reference:
 * 2 book name, 3 chapters {1 first, 2 last}, 4 verses {1 first, 2 last},
 * 5 translation name, 6 and 7 its short names.
 */
export function pro7Passage(data: Uint8Array): Pro7Passage | null {
  const root = tryFields(data)
  const ref = tryFields(root ? first(root, 15)?.bytes : undefined)
  if (!ref) return null
  const book = str(first(ref, 2)).trim()
  const range = (n: number): [number, number] => {
    const f = tryFields(first(ref, n)?.bytes) ?? []
    const num = (k: number) => f.find((x) => x.field === k && x.wire === 0)?.num ?? 0
    return [num(1), num(2)]
  }
  const [c1, c2] = range(3)
  const [v1, v2] = range(4)
  if (!book || !c1) return null
  let reference = `${book} ${c1}`
  if (v1) {
    reference += `:${v1}`
    if (c2 > c1 && v2) reference += `-${c2}:${v2}`
    else if (v2 > v1) reference += `-${v2}`
  } else if (c2 > c1) reference += `-${c2}`
  const version = [6, 7, 5].map((n) => str(first(ref, n)).trim()).find(Boolean) ?? ''
  return { reference, version }
}

/** Every piece of text inside a message that passes the test, in file order. */
export function findStrings(buf: Uint8Array, test: (s: string) => boolean, depth = 0, out: string[] = []): string[] {
  if (depth > 40) return out
  const fields = tryFields(buf)
  if (!fields) return out
  for (const f of fields) {
    if (!f.bytes || !f.bytes.length) continue
    if (f.bytes.length < 2000) {
      let s = ''
      try {
        s = new TextDecoder('utf-8', { fatal: true }).decode(f.bytes)
      } catch {
        s = ''
      }
      // Plain text (no control characters) that passes: a string, not a message.
      if (s && !/[\u0000-\u001f]/.test(s) && test(s)) {
        out.push(s)
        continue
      }
    }
    findStrings(f.bytes, test, depth + 1, out)
  }
  return out
}
