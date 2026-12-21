// Spotting Bible references in what the preacher says.
// The speech-to-text gives plain words ("turn with me to John three sixteen") or
// digits ("John 3:16"), so this turns number words into numbers, finds book names
// (with spoken variants like "First Corinthians", "Psalms", "Revelations") and
// reads the numbers after them. Every hit gets a score from 0 to 1 so ordinary
// talk ("my son John is 3 years old") stays below what is shown to the operator.
// No computer access here, so it is tested in tests/later-listen.test.ts.

import { BOOKS, BOOK_BY_CODE } from '../books'
import type { ParsedRef } from '../reference'

export interface Spot {
  ref: ParsedRef
  /** 0 to 1: how sure we are the preacher meant this passage. */
  score: number
  /** 'said': a book and numbers were heard; 'relative': "verse 18" or "the next verse" after an earlier one. */
  how: 'said' | 'relative'
  /** Word positions in the spoken text, [start, end). */
  start: number
  end: number
}

export interface SpotOptions {
  /** Book names from the operator's Bible (for Bibles in other languages). */
  extraNames?: { code: string; name: string }[]
  /** Books the Bible contains (default all 66). */
  availableBooks?: string[]
  chapterCount?: (book: string) => number
  /** Verses in a chapter; 0 or missing means unknown (anything up to 176 is allowed). */
  verseCount?: (book: string, chapter: number) => number
  /** The last passage suggested or shown, for "the next verse" and "verse 18". */
  last?: ParsedRef | null
}

// ---------------------------------------------------------------- words to tokens

export interface Token {
  /** The word as heard, lower case, without punctuation. */
  w: string
  /** Its value when it is a number ("sixteen", "16", "one hundred and nineteen"). */
  n?: number
  /** 1, 2 or 3 for "first", "2nd", "third". */
  ord?: number
  /** A ':' or '.' between two numbers ("3:16"). */
  colon?: boolean
  /** A '-' between two numbers ("16-18"). */
  dash?: boolean
}

const ONES: Record<string, number> = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 }
const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const ORDINALS: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, ii: 2, iii: 3 }

/** Split spoken text into lower-case words, keeping ':' and '-' between numbers as their own marks. */
export function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014\u2012\u2212]/g, '-')
    // "3:16", "3.16", "3,16" between digits: a chapter and verse mark.
    .replace(/(\d)\s*[:.]\s*(?=\d)/g, '$1 : ')
    .replace(/(\d)\s*-\s*(?=\d)/g, '$1 - ')
    // "twenty-three" is two words.
    .replace(/([a-z])-(?=[a-z])/g, '$1 ')
    .replace(/[^a-z0-9:\-' ]+/g, ' ')
    .replace(/'s\b/g, '')
    .replace(/'/g, '')
    .split(/\s+/)
    .filter(Boolean)
}

/** Turn number words into numbers: "one hundred and nineteen" is 119, "three sixteen" stays 3 and 16. */
export function tokenize(text: string): Token[] {
  const ws = words(text)
  const out: Token[] = []
  let i = 0
  const small = (k: number): { n: number; len: number } | null => {
    // A number below 100: "twenty three", "sixteen", "7", "nine".
    const w = ws[k]
    if (w === undefined) return null
    if (/^\d+$/.test(w)) return { n: parseInt(w, 10), len: 1 }
    if (w in TEENS) return { n: TEENS[w], len: 1 }
    if (w in TENS) {
      const next = ws[k + 1]
      if (next !== undefined && next in ONES && ONES[next] > 0) return { n: TENS[w] + ONES[next], len: 2 }
      return { n: TENS[w], len: 1 }
    }
    if (w in ONES && w !== 'oh') return { n: ONES[w], len: 1 }
    return null
  }
  while (i < ws.length) {
    const w = ws[i]
    if (w === ':') {
      out.push({ w, colon: true })
      i++
      continue
    }
    if (w === '-') {
      out.push({ w, dash: true })
      i++
      continue
    }
    if (w in ORDINALS) {
      out.push({ w, ord: ORDINALS[w] })
      i++
      continue
    }
    // "a hundred and nineteen", "one hundred nineteen", "hundred and ten"
    let hundreds: number | null = null
    let k = i
    if ((w === 'a' || w === 'one') && ws[i + 1] === 'hundred') {
      hundreds = 100
      k = i + 2
    } else if (w === 'hundred') {
      hundreds = 100
      k = i + 1
    }
    if (hundreds !== null) {
      let n = hundreds
      let j = k
      if (ws[j] === 'and') j++
      const rest = small(j)
      if (rest && rest.n < 100 && !/^\d+$/.test(ws[j])) {
        n += rest.n
        k = j + rest.len
      }
      out.push({ w: ws.slice(i, k).join(' '), n })
      i = k
      continue
    }
    const s = small(i)
    if (s) {
      out.push({ w: ws.slice(i, i + s.len).join(' '), n: s.n })
      i += s.len
      continue
    }
    out.push({ w })
    i++
  }
  return out
}

// ---------------------------------------------------------------- book names as spoken

interface BookPhrase {
  code: string
  words: string[]
  /** The book needs "first/second/third" in front (e.g. "Corinthians"): this is the code for each. */
  numbered?: Record<number, string>
}

/** How people say books aloud, and what speech-to-text writes for them. */
const SPOKEN: Record<string, string[]> = {
  PSA: ['psalm', 'psalms', 'the psalms', 'psalter'],
  SNG: ['song of solomon', 'song of songs', 'songs of solomon', 'song of songs', 'canticles'],
  REV: ['revelation', 'revelations', 'the revelation', 'the book of revelation'],
  PHP: ['philippians', 'phillipians', 'philipians', 'phillippians', 'philippines'],
  ECC: ['ecclesiastes', 'ecclesiastics'],
  ACT: ['acts', 'acts of the apostles', 'the acts'],
  ZEC: ['zechariah', 'zachariah', 'zacharias'],
  HAB: ['habakkuk', 'habakuk', 'habbakuk'],
  MAT: ['matthew', 'mathew'],
  DEU: ['deuteronomy'],
  EZK: ['ezekiel'],
  LAM: ['lamentations'],
  PHM: ['philemon'],
  JDG: ['judges'],
  NUM: ['numbers'],
  OBA: ['obadiah'],
  HOS: ['hosea'],
  MAL: ['malachi'],
  ZEP: ['zephaniah'],
  NEH: ['nehemiah'],
  ISA: ['isaiah'],
  JER: ['jeremiah']
}

/** Books whose name is also an everyday word or a person's name: a lone number after them is weak evidence. */
const NAME_LIKE = new Set([
  'JHN', 'MRK', 'LUK', 'MAT', 'JAS', 'JUD', 'JOB', 'RUT', 'AMO', 'TIT', 'DAN', 'JOL', 'JON', 'MIC', 'EST', 'EZR', 'ACT', 'NUM', 'JDG', 'PHM',
  'NAM', 'HOS', 'HAG'
])
/** Books in two or three parts that share a name ("Kings", "John"): with no ordinal, the first is meant. */
const NUMBERED: Record<string, Record<number, string>> = {}

function phrases(opts: SpotOptions): BookPhrase[] {
  const out: BookPhrase[] = []
  const avail = opts.availableBooks ? new Set(opts.availableBooks) : null
  const ok = (code: string) => !avail || avail.has(code)
  for (const b of BOOKS) {
    const m = b.name.match(/^([1-3]) (.+)$/)
    if (m) {
      const base = m[2].toLowerCase()
      ;(NUMBERED[base] ??= {})[Number(m[1])] = b.code
      continue
    }
    if (!ok(b.code)) continue
    const names = new Set([b.name.toLowerCase(), ...(SPOKEN[b.code] ?? [])])
    for (const n of names) out.push({ code: b.code, words: n.split(' ') })
  }
  for (const [base, codes] of Object.entries(NUMBERED)) {
    const avail1 = Object.fromEntries(Object.entries(codes).filter(([, c]) => ok(c)))
    if (!Object.keys(avail1).length) continue
    const variants = [base]
    if (base === 'corinthians') variants.push('corinthian')
    if (base === 'thessalonians') variants.push('thessalonian')
    for (const v of variants) {
      // "John" is a book of its own too: it is matched with an ordinal only.
      out.push({ code: base === 'john' ? 'JHN' : avail1[1] ?? Object.values(avail1)[0], words: v.split(' '), numbered: avail1 })
    }
  }
  for (const e of opts.extraNames ?? []) {
    const ws = words(e.name)
    if (!ws.length) continue
    // "1 Juan": a leading digit is an ordinal.
    if (/^[1-3]$/.test(ws[0]) && ws.length > 1) out.push({ code: e.code, words: ['#' + ws[0], ...ws.slice(1)] })
    else out.push({ code: e.code, words: ws })
  }
  // Longest first, so "song of songs" wins over a shorter name.
  return out.sort((a, b) => b.words.length - a.words.length)
}

// ---------------------------------------------------------------- reading the numbers

const RANGE = new Set(['through', 'thru', 'to', 'till', 'until', 'unto'])
/** Words before a book that make a reference much more likely. */
const STRONG_CUE = /^(turn|turning|open|opened|look|read|reading|says|written|book|gospel|letter|epistle|bibles?|scripture|passage|text)$/
/** Things counted in everyday talk: "John 3 years" is not John chapter 3. */
const COUNTED =
  /^(years?|months?|weeks?|days?|hours?|minutes?|seconds?|times?|people|kids|children|sons?|daughters?|brothers?|sisters?|friends?|percent|dollars?|pounds?|euros?|miles?|feet|inches|o'?clock|am|pm|of|or|more|less|other|others|old|things|ways|points|steps|o)$/

const MAX_VERSE = 176

function chapterCount(book: string, opts: SpotOptions): number {
  return opts.chapterCount?.(book) || BOOK_BY_CODE[book]?.chapters || 150
}

function verseCount(book: string, ch: number, opts: SpotOptions): number {
  return opts.verseCount?.(book, ch) || MAX_VERSE
}

function validChapter(book: string, ch: number, opts: SpotOptions): boolean {
  return Number.isInteger(ch) && ch >= 1 && ch <= chapterCount(book, opts)
}

function validVerse(book: string, ch: number, v: number, opts: SpotOptions): boolean {
  return Number.isInteger(v) && v >= 1 && v <= verseCount(book, ch, opts)
}

interface Numbers {
  chapter: number
  verseStart?: number
  verseEnd?: number
  /** "chapter" was said. */
  saidChapter: boolean
  /** A verse was given ("verse", ':' or a second number). */
  saidVerse: boolean
  end: number
}

/** Read "[chapter] 3 [verse|:] 16 [through|to|-|and] 18" starting at token k. */
function readNumbers(t: Token[], k: number): Numbers | null {
  let saidChapter = false
  if (t[k]?.w === 'chapter' || t[k]?.w === 'chapters') {
    saidChapter = true
    k++
  }
  const c = t[k]
  if (c?.n === undefined) return null
  const out: Numbers = { chapter: c.n, saidChapter, saidVerse: false, end: k + 1 }
  let j = k + 1
  let sawVerseWord = false
  if (t[j]?.colon) j++
  else {
    if (t[j]?.w === 'and' && /^verses?$/.test(t[j + 1]?.w ?? '')) j++
    if (/^(verses?|v|vs)$/.test(t[j]?.w ?? '')) {
      sawVerseWord = true
      j++
    }
  }
  const v = t[j]
  if (v?.n === undefined) return out
  out.verseStart = v.n
  out.saidVerse = true
  out.end = j + 1
  // A range: "through 18", "to 18", "- 18", "and 17" (and only for the next verse).
  const r = t[j + 1]
  const e = t[j + 2]
  if (r && e?.n !== undefined && (RANGE.has(r.w) || r.dash || (r.w === 'and' && e.n === v.n + 1)) && e.n > v.n) {
    out.verseEnd = e.n
    out.end = j + 3
  }
  void sawVerseWord
  return out
}

function matchBook(t: Token[], i: number, list: BookPhrase[]): { phrase: BookPhrase; len: number; ord?: number } | null {
  for (const p of list) {
    let ord: number | undefined
    let k = i
    const ws = p.words
    let m = 0
    if (ws[0].startsWith('#')) {
      // An other-language numbered book ("1 Juan"): the ordinal must be said.
      const want = Number(ws[0].slice(1))
      const tk = t[k]
      if (!tk || (tk.ord ?? tk.n) !== want) continue
      ord = want
      k++
      m = 1
    }
    let ok = true
    for (; m < ws.length; m++, k++) {
      if (t[k]?.w !== ws[m]) {
        ok = false
        break
      }
    }
    if (ok) return { phrase: p, len: k - i, ord }
  }
  return null
}

function ordinalAt(tk: Token | undefined): number | undefined {
  if (!tk) return undefined
  if (tk.ord) return tk.ord
  if (tk.n !== undefined && tk.n >= 1 && tk.n <= 3 && /^(1|2|3|one|two|three)$/.test(tk.w)) return tk.n
  return undefined
}

/** Find every reference in spoken text, in the order they were said. */
export function spotReferences(text: string, opts: SpotOptions = {}): Spot[] {
  return spotTokens(tokenize(text), opts)
}

export function spotTokens(t: Token[], opts: SpotOptions = {}): Spot[] {
  const list = phrases(opts)
  const out: Spot[] = []
  let last: ParsedRef | null = opts.last ?? null
  let i = 0
  while (i < t.length) {
    const found = findAt(t, i, list, opts, last)
    if (found) {
      out.push(found)
      last = found.ref
      i = found.end
    } else i++
  }
  return out
}

function findAt(t: Token[], i: number, list: BookPhrase[], opts: SpotOptions, last: ParsedRef | null): Spot | null {
  // "First Corinthians 13", "1 John 4:8", "second Kings 5"
  const ord = ordinalAt(t[i])
  const start = i
  let book: string | undefined
  let k = i
  /** Weak evidence for a book: a person's name ("John"), or a numbered book with no "first/second". */
  let weak = false
  let missingOrdinal = false
  if (ord !== undefined) {
    const m = matchBook(t, i + 1, list.filter((p) => p.numbered))
    if (m?.phrase.numbered?.[ord]) {
      book = m.phrase.numbered[ord]
      k = i + 1 + m.len
    }
  }
  if (!book) {
    const m = matchBook(t, i, list)
    if (m) {
      // "John" alone is the Gospel; "Corinthians" alone is the first letter.
      book = m.phrase.code
      k = i + m.len
      missingOrdinal = !!m.phrase.numbered && m.ord === undefined && book !== 'JHN'
      weak = missingOrdinal || (NAME_LIKE.has(book) && m.ord === undefined)
    }
  }
  if (book) {
    let nums = readNumbers(t, k)
    // "Third John verse four", "Philemon verse 6": one-chapter books have only verses.
    if (!nums && chapterCount(book, opts) === 1 && /^verses?$/.test(t[k]?.w ?? '') && t[k + 1]?.n !== undefined) {
      const v = readNumbers(t, k + 1)
      if (v) nums = { chapter: 1, verseStart: v.chapter, saidChapter: false, saidVerse: true, end: v.end }
    }
    if (!nums) return null
    const s = build(book, nums, t, start, opts, weak)
    // "Corinthians 13:4" with no "first" or "second": maybe a word was missed.
    return s && missingOrdinal ? { ...s, score: Math.min(s.score, 0.8) } : s
  }

  // "chapter 8 of Romans", "chapter 3 verse 16 in John"
  if (t[i]?.w === 'chapter') {
    const nums = readNumbers(t, i)
    if (nums && /^(of|in)$/.test(t[nums.end]?.w ?? '')) {
      const after = nums.end + 1
      const o = ordinalAt(t[after])
      let m = o !== undefined ? matchBook(t, after + 1, list) : null
      let code = m?.phrase.numbered?.[o!]
      let len = m ? m.len + 1 : 0
      if (!code) {
        m = matchBook(t, after, list)
        code = m?.phrase.code
        len = m?.len ?? 0
      }
      if (code && t[after + len]?.n === undefined) {
        const s = build(code, { ...nums, end: after + len }, t, i, opts, false)
        if (s) return { ...s, score: Math.max(s.score, nums.saidVerse ? 0.95 : 0.85) }
      }
    }
    // "chapter 4 verse 2" with no book: the book said last.
    if (last && nums?.saidVerse && t[i - 1]?.n === undefined) {
      const s = build(last.book, nums, t, i, opts, false)
      if (s) return { ...s, how: 'relative', score: 0.7 }
    }
    return null
  }

  if (!last) return null
  // "the next verse"
  if (t[i]?.w === 'next' && /^verses?$/.test(t[i + 1]?.w ?? '')) {
    const v = (last.verseEnd ?? last.verseStart ?? 0) + 1
    const ch = last.chapterEnd ?? last.chapter
    if (last.verseStart === undefined || !validVerse(last.book, ch, v, opts)) return null
    if (opts.verseCount && !opts.verseCount(last.book, ch)) return null
    return { ref: { book: last.book, chapter: ch, verseStart: v }, score: 0.75, how: 'relative', start: t[i - 1]?.w === 'the' ? i - 1 : i, end: i + 2 }
  }
  // "verse 18", "verses 18 to 20": the chapter said last. Not after a number ("chapter 3 verse 4" is read above).
  if (/^verses?$/.test(t[i]?.w ?? '') && t[i + 1]?.n !== undefined && t[i - 1]?.n === undefined && !t[i - 1]?.colon) {
    const v = t[i + 1].n!
    const ch = last.chapterEnd ?? last.chapter
    if (!validVerse(last.book, ch, v, opts)) return null
    const ref: ParsedRef = { book: last.book, chapter: ch, verseStart: v }
    let end = i + 2
    const r = t[i + 2]
    const e = t[i + 3]
    if (r && e?.n !== undefined && (RANGE.has(r.w) || r.dash || (r.w === 'and' && e.n === v + 1)) && e.n > v) {
      ref.verseEnd = Math.min(e.n, verseCount(last.book, ch, opts))
      end = i + 4
    }
    return { ref, score: 0.6, how: 'relative', start: i, end }
  }
  return null
}

function build(book: string, nums: Numbers, t: Token[], start: number, opts: SpotOptions, weak: boolean): Spot | null {
  let { chapter, verseStart, verseEnd } = nums
  let saidVerse = nums.saidVerse
  const oneChapter = chapterCount(book, opts) === 1
  if (oneChapter && !nums.saidChapter && verseStart === undefined && chapter > 1) {
    // "Jude 24": a one-chapter book's number is the verse.
    verseStart = chapter
    chapter = 1
    saidVerse = true
  }
  if (!validChapter(book, chapter, opts)) {
    // "Psalm 1 19" said as "one nineteen" means Psalm 119.
    if (verseStart !== undefined && verseStart < 100 && verseEnd === undefined) {
      const joined = Number(`${chapter}${verseStart}`)
      if (validChapter(book, joined, opts)) return finish(book, { chapter: joined }, false, nums, t, start, opts, weak)
    }
    return null
  }
  if (verseStart !== undefined && !validVerse(book, chapter, verseStart, opts)) {
    const joined = Number(`${chapter}${verseStart}`)
    if (!nums.saidChapter && verseEnd === undefined && verseStart < 100 && validChapter(book, joined, opts))
      return finish(book, { chapter: joined }, false, nums, t, start, opts, weak)
    // The second number was something else ("John 3 50 people"): keep the chapter, weakly.
    verseStart = undefined
    verseEnd = undefined
    saidVerse = false
  }
  if (verseEnd !== undefined && verseStart !== undefined) verseEnd = Math.min(verseEnd, verseCount(book, chapter, opts))
  const ref: ParsedRef = { book, chapter }
  if (verseStart !== undefined) ref.verseStart = verseStart
  if (verseEnd !== undefined && verseEnd !== verseStart) ref.verseEnd = verseEnd
  return finish(book, ref, saidVerse, nums, t, start, opts, weak)
}

function finish(book: string, ref: Omit<ParsedRef, 'book'>, saidVerse: boolean, nums: Numbers, t: Token[], start: number, opts: SpotOptions, weak: boolean): Spot | null {
  const full: ParsedRef = { book, ...ref }
  const end = nums.end
  let score: number
  if (saidVerse) score = 0.95
  else if (nums.saidChapter) score = 0.85
  else {
    // A book and a lone number: "Psalm 23" is clear, "John 3" might be a person.
    if (COUNTED.test(t[end]?.w ?? '')) return null
    score = book === 'PSA' ? 0.85 : weak ? 0.35 : 0.6
    // "turn to", "open your Bibles to", "the book of", "reading from": said just before the book.
    const near = t.slice(Math.max(0, start - 4), start).map((x) => x.w)
    if (near.some((w) => STRONG_CUE.test(w))) score += 0.3
    else if (/^(in|to)$/.test(near[near.length - 1] ?? '')) score += 0.1
    score = Math.min(score, 0.85)
  }
  void opts
  return { ref: full, score, how: 'said', start, end }
}

// ---------------------------------------------------------------- how sure is sure enough

export type Sensitivity = 'careful' | 'normal' | 'eager'

/** The lowest score shown for each sensitivity. */
export const SENSITIVITY_MIN: Record<Sensitivity, number> = { careful: 0.8, normal: 0.58, eager: 0.45 }

/** A key for a passage, to notice the same one heard twice. */
export function refKey(r: ParsedRef): string {
  return `${r.book}.${r.chapter}.${r.verseStart ?? ''}.${r.chapterEnd ?? ''}.${r.verseEnd ?? ''}`
}
