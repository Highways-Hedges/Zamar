// Forgiving Bible reference parser.
// Understands "jn316", "John 3:16", "jn 3 16", "1 cor 13", "ps23", "Rom 8:28-30",
// "Gen 1:1-2:3", "Joh 3,16", "I Samuel 17" and the Bible's own book names.

import { BOOKS, BOOK_BY_CODE, normalizeBookName } from './books'

export interface ParsedRef {
  book: string
  chapter: number
  /** Missing means the whole chapter. */
  verseStart?: number
  chapterEnd?: number
  verseEnd?: number
}

export interface ParseOptions {
  /** Book names from the selected Bible, e.g. local-language names. */
  extraNames?: { code: string; name: string }[]
  /** Books the selected Bible actually contains (defaults to all 66). */
  availableBooks?: string[]
  chapterCount?: (book: string) => number
  verseCount?: (book: string, chapter: number) => number
}

interface Candidate {
  code: string
  key: string
}

function bookCandidates(opts: ParseOptions): Candidate[] {
  const out: Candidate[] = []
  for (const b of BOOKS) {
    out.push({ code: b.code, key: normalizeBookName(b.name) })
    for (const a of b.aliases) out.push({ code: b.code, key: a })
    out.push({ code: b.code, key: b.code.toLowerCase() })
  }
  for (const e of opts.extraNames ?? []) {
    const key = normalizeBookName(e.name)
    if (key) out.push({ code: e.code, key })
  }
  if (opts.availableBooks) {
    const avail = new Set(opts.availableBooks)
    return out.filter((c) => avail.has(c.code))
  }
  return out
}

export function resolveBook(rawName: string, opts: ParseOptions = {}): string | undefined {
  const key = normalizeBookName(rawName)
  if (!key) return undefined
  const cands = bookCandidates(opts)
  const exact = cands.find((c) => c.key === key)
  if (exact) return exact.code
  const prefixed = cands.filter((c) => c.key.startsWith(key))
  if (prefixed.length === 0) return undefined
  // Prefer the shortest full name, then canonical order.
  prefixed.sort((a, b) => a.key.length - b.key.length || BOOK_BY_CODE[a.code]?.num - BOOK_BY_CODE[b.code]?.num)
  return prefixed[0].code
}

const MAX_VERSE = 176

function chapters(book: string, opts: ParseOptions): number {
  return opts.chapterCount?.(book) ?? BOOK_BY_CODE[book]?.chapters ?? 150
}

function verses(book: string, ch: number, opts: ParseOptions): number {
  return opts.verseCount?.(book, ch) ?? MAX_VERSE
}

/** Split a run of digits like "316" into chapter 3 verse 16 using the book's shape. */
function splitDigits(digits: string, book: string, opts: ParseOptions): { chapter: number; verse?: number } | null {
  const whole = parseInt(digits, 10)
  const maxCh = chapters(book, opts)
  if (whole >= 1 && whole <= maxCh) return { chapter: whole }
  // Books with one chapter (Jude, Philemon...): a lone number is a verse.
  if (maxCh === 1 && whole >= 1 && whole <= verses(book, 1, opts)) return { chapter: 1, verse: whole }
  // Only guess a chapter/verse split for three or more digits ("316"), not "22".
  if (digits.length < 3) return null
  for (let i = 1; i < digits.length; i++) {
    const ch = parseInt(digits.slice(0, i), 10)
    const v = parseInt(digits.slice(i), 10)
    if (digits[i] === '0') continue
    if (ch >= 1 && ch <= maxCh && v >= 1 && v <= verses(book, ch, opts)) return { chapter: ch, verse: v }
  }
  return null
}

export function parseReference(input: string, opts: ParseOptions = {}): ParsedRef | null {
  let s = input
    .normalize('NFC')
    .replace(/[\u2013\u2014\u2012\u2212]/g, '-')
    .trim()
  if (!s) return null
  // Split into book part and number part. A leading 1-3 belongs to the book ("1 cor").
  const m = s.match(/^((?:[1-3]|i{1,3}|first|second|third)?\s*\.?\s*[\p{L}][\p{L}\p{M}.'\s]*?)\s*(\d[\d\s:.,\-v]*)?$/iu)
  if (!m) return null
  const bookPart = m[1]
  let rest = (m[2] ?? '').trim()
  const book = resolveBook(bookPart, opts)
  if (!book) return null
  if (!rest) return { book, chapter: 1 }
  // "3:16-18,20" is a list of verses, which one passage cannot hold. Reading its comma as
  // "chapter 18, verse 20" (the way "3,16" is read) would put hundreds of verses on screen.
  if (rest.includes(',') && /[:.v]/i.test(rest)) return null

  rest = rest
    .toLowerCase()
    .replace(/\s*([:.,\-v])\s*/g, '$1')
    .replace(/[.,v]/g, ':')
    .replace(/\s+/g, ':')
    .replace(/:+/g, ':')
    .replace(/[-:]+$/, '')
  const r = rest.match(/^(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/)
  if (!r) return null
  const [, a, b, c, d] = r
  const maxCh = chapters(book, opts)
  let ref: ParsedRef

  if (b === undefined) {
    const first = splitDigits(a, book, opts)
    if (!first) return null
    if (c === undefined) {
      ref = { book, chapter: first.chapter, verseStart: first.verse }
    } else if (first.verse !== undefined) {
      // "316-18": chapter 3, verses 16 to 18
      ref = d === undefined
        ? { book, chapter: first.chapter, verseStart: first.verse, verseEnd: parseInt(c, 10) }
        : { book, chapter: first.chapter, verseStart: first.verse, chapterEnd: parseInt(c, 10), verseEnd: parseInt(d, 10) }
    } else if (d === undefined) {
      // "3-4": chapters 3 to 4
      ref = { book, chapter: first.chapter, chapterEnd: parseInt(c, 10) }
    } else {
      ref = { book, chapter: first.chapter, verseStart: 1, chapterEnd: parseInt(c, 10), verseEnd: parseInt(d, 10) }
    }
  } else {
    ref = { book, chapter: parseInt(a, 10), verseStart: parseInt(b, 10) }
    if (c !== undefined && d === undefined) ref.verseEnd = parseInt(c, 10)
    if (c !== undefined && d !== undefined) {
      ref.chapterEnd = parseInt(c, 10)
      ref.verseEnd = parseInt(d, 10)
    }
  }

  if (ref.chapter < 1 || ref.chapter > maxCh) return null
  if (ref.chapterEnd !== undefined) {
    if (ref.chapterEnd < ref.chapter) return null
    if (ref.chapterEnd > maxCh) ref.chapterEnd = maxCh
    if (ref.chapterEnd === ref.chapter) delete ref.chapterEnd
  }
  const vmax = verses(book, ref.chapter, opts)
  if (ref.verseStart !== undefined && (ref.verseStart < 1 || ref.verseStart > vmax)) return null
  if (ref.verseEnd !== undefined) {
    const endCh = ref.chapterEnd ?? ref.chapter
    const endMax = verses(book, endCh, opts)
    if (ref.chapterEnd === undefined && ref.verseStart !== undefined && ref.verseEnd < ref.verseStart) return null
    if (ref.verseEnd > endMax) ref.verseEnd = endMax
  }
  return ref
}

export function formatReference(ref: ParsedRef, bookName?: string): string {
  const name = bookName ?? BOOK_BY_CODE[ref.book]?.name ?? ref.book
  let out = `${name} ${ref.chapter}`
  if (ref.verseStart !== undefined) out += `:${ref.verseStart}`
  if (ref.chapterEnd !== undefined) {
    out += ref.verseEnd !== undefined && ref.verseStart !== undefined ? `\u2013${ref.chapterEnd}:${ref.verseEnd}` : `\u2013${ref.chapterEnd}`
  } else if (ref.verseEnd !== undefined && ref.verseEnd !== ref.verseStart) {
    out += `\u2013${ref.verseEnd}`
  }
  return out
}
