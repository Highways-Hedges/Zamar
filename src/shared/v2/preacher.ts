// Version 2 "preacher" feature: the preacher's own phone remote and the sermon
// verse list. Shapes and plain logic shared by the main process, the windows
// and the tests. No Electron here.

import { BOOK_BY_CODE } from '../books'
import { formatReference, parseReference, type ParsedRef } from '../reference'
import type { LiveState } from '../types'
import type { RemoteLink } from '../remote'

// ---------------------------------------------------------------- settings and status

/** Saved in the library settings under 'v2.preacher'. */
export interface PreacherSettingsSaved {
  on: boolean
  pin: string
  token: string
  port: number
  /** Let the preacher press Next and Back (only on Bible passages and slide shows). */
  allowSlides: boolean
}

/** Its own port, so the preacher's remote never shares a door with the operator's remote. */
export const DEFAULT_PREACHER_PORT = 4840

export interface PreacherStatus {
  on: boolean
  running: boolean
  problem: '' | 'no-network' | 'port'
  port: number
  pin: string
  links: RemoteLink[]
  /** Preacher phones connected now. */
  phones: number
  allowSlides: boolean
}

// ---------------------------------------------------------------- the verse list

export interface PreacherVerse {
  id: string
  ref: ParsedRef
  label: string
  /** Who put it on the list. */
  from: 'preacher' | 'operator'
}

/** The verse list of the service open in the main window. */
export interface VerseListState {
  serviceId: number | null
  verses: PreacherVerse[]
  /** The verse the preacher tapped to ask for, until the operator shows it or dismisses it. */
  askedId: string | null
}

export interface VerseAddResult {
  added: number
  /** Already on the list. */
  already: number
  /** What was typed but could not be read as a Bible reference. */
  notUnderstood: string[]
}

/** Something the operator should notice: a small note pops up in the main window. */
export type PreacherEvent = { kind: 'sent'; n: number; notUnderstood: number } | { kind: 'ask'; id: string; label: string }

/** What the main window may ask of this feature (window.zamar.v2.preacher). */
export interface PreacherApi {
  status(): Promise<PreacherStatus>
  setOn(on: boolean): Promise<PreacherStatus>
  /** A new PIN and pass key: the preacher's phone must connect again. */
  newCode(): Promise<PreacherStatus>
  setAllowSlides(on: boolean): Promise<PreacherStatus>
  onStatus(cb: (s: PreacherStatus) => void): () => void
  verses(): Promise<VerseListState>
  /** The operator types or pastes a list (e.g. from the preacher's email). */
  addText(text: string): Promise<VerseAddResult>
  remove(id: string): Promise<VerseListState>
  clear(): Promise<VerseListState>
  /** The operator has dealt with the preacher's request. */
  dismissAsk(): Promise<VerseListState>
  onVerses(cb: (s: VerseListState) => void): () => void
  onEvent(cb: (e: PreacherEvent) => void): () => void
}

/** The most verses one service's list keeps. */
export const MAX_VERSES = 60
/** The most characters one paste may hold. */
export const MAX_LIST_TEXT = 4000

// ---------------------------------------------------------------- reading a typed list

export interface ParsedVerseList {
  refs: { text: string; ref: ParsedRef; label: string }[]
  notUnderstood: string[]
}

const VERSIONS = /\s+(kjv|nkjv|niv|esv|nlt|nasb|csb|hcsb|rsv|nrsv|msg|amp|web|asv|net|cev|gnt|gnb|nirv|ylt|bsb|lsb)$/i
/** A piece that starts with a book name (also "1 Cor", "II Kings"), not just numbers. */
const STARTS_WITH_BOOK = /^(?:[1-3]|i{1,3}|first|second|third)?\s*\.?\s*\p{L}{2,}/iu

/** Same as reference.ts, plus a clean label. */
function readOne(text: string): { text: string; ref: ParsedRef; label: string } | null {
  const ref = parseReference(text)
  return ref ? { text, ref, label: formatReference(ref) } : null
}

/**
 * Read a list of Bible references typed or pasted in one box, e.g.
 * "John 3:16; Rom 8:28-30, Ps 23, 1 Cor 13:4-7" or one per line.
 * "Rom 8:28, 31" means Romans 8:28 and Romans 8:31. "Joh 3,16" (no space) is chapter 3 verse 16.
 */
export function parseVerseList(input: string): ParsedVerseList {
  const out: ParsedVerseList = { refs: [], notUnderstood: [] }
  const text = String(input ?? '')
    .slice(0, MAX_LIST_TEXT)
    .normalize('NFC')
    .replace(/[\u2013\u2014\u2012\u2212]/g, '-')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+(?:and|&|\+)\s+/gi, ';')
    // "John 3:16 Rom 8:28" with no separator: split before the next book name.
    .replace(/(\p{L}\.?\s*\d+(?:[:.]\d+)?(?:-\d+(?:[:.]\d+)?)?)[ \t]+(?=(?:[1-3]\s*)?\p{L}{2,}\s*\.?\s*\d)/gu, '$1;')
  for (const rawPiece of text.split(/[;\n\r|/]+/)) {
    const piece = rawPiece.replace(/^[\s\-•*·>]+/, '').trim()
    if (!piece) continue
    // Commas: either a new reference, more verses of the same chapter, or (with no space) "3,16".
    const parts = piece.split(/(,\s*)/)
    const tokens: string[] = []
    for (let i = 0; i < parts.length; i += 2) {
      const tok = parts[i].trim()
      const sepBefore = i > 0 ? parts[i - 1] : ''
      const prev = tokens[tokens.length - 1]
      if (prev !== undefined && sepBefore === ',' && /^\d/.test(tok) && !prev.includes(':') && /\d$/.test(prev)) tokens[tokens.length - 1] = `${prev}:${tok}`
      else if (tok) tokens.push(tok)
    }
    let last: ParsedRef | null = null
    for (const raw of tokens) {
      const tok = raw.replace(VERSIONS, '').replace(/[.,:]+$/, '').trim()
      if (!tok) continue
      let found: ReturnType<typeof readOne> = null
      if (STARTS_WITH_BOOK.test(tok)) found = readOne(tok)
      else if (last && /^\d+(?:[:.]\d+)?(?:-\d+(?:[:.]\d+)?)?$/.test(tok)) {
        // More of the same book: "Rom 8:28, 31" or "Rom 8:28, 9:1" or "Ps 23, 24".
        const book = BOOK_BY_CODE[last.book]?.name ?? last.book
        const more = /[:.]/.test(tok) || last.verseStart === undefined ? tok : `${last.chapter}:${tok}`
        found = readOne(`${book} ${more}`)
        if (found) found.text = raw
      }
      if (found) {
        out.refs.push(found)
        last = found.ref
      } else out.notUnderstood.push(raw.slice(0, 60))
    }
  }
  return out
}

/** Two references that mean the same verses. */
export function sameRef(a: ParsedRef, b: ParsedRef): boolean {
  return a.book === b.book && a.chapter === b.chapter && a.verseStart === b.verseStart && a.chapterEnd === b.chapterEnd && (a.verseEnd ?? a.verseStart) === (b.verseEnd ?? b.verseStart)
}

/** Check a reference that came back from storage or a window. */
export function cleanRef(raw: unknown): ParsedRef | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const n = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 999 ? v : undefined)
  if (typeof r.book !== 'string' || !BOOK_BY_CODE[r.book] || n(r.chapter) === undefined) return null
  const ref: ParsedRef = { book: r.book, chapter: n(r.chapter)! }
  if (n(r.verseStart) !== undefined) ref.verseStart = n(r.verseStart)
  if (n(r.chapterEnd) !== undefined) ref.chapterEnd = n(r.chapterEnd)
  if (n(r.verseEnd) !== undefined) ref.verseEnd = n(r.verseEnd)
  return ref
}

// ---------------------------------------------------------------- what the preacher may do

/** Why Next and Back work or not on the preacher's phone. */
export type MoveRule = 'ok' | 'off' | 'nothing' | 'hidden' | 'kind'

/**
 * The preacher moves slides only when the operator allows it, and only through a
 * Bible passage or a slide show already on screen: never songs, black or the logo.
 */
export function preacherMayMove(live: LiveState, allowSlides: boolean): MoveRule {
  if (!allowSlides) return 'off'
  if (!live.item || !live.item.slides.length) return 'nothing'
  if (live.black || live.logo) return 'hidden'
  const kind = live.item.ref.kind
  return kind === 'bible' || kind === 'presentation' ? 'ok' : 'kind'
}

/** What the preacher's phone may ask for. Nothing else is accepted. */
export type PreacherCommand =
  | { do: 'next' }
  | { do: 'prev' }
  | { do: 'ask'; id: string }
  | { do: 'remove'; id: string }
  | { do: 'send'; text: string }

export function parsePreacherCommand(body: unknown): PreacherCommand | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const id = (v: unknown) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v)
  switch (b.do) {
    case 'next':
    case 'prev':
      return { do: b.do }
    case 'ask':
    case 'remove':
      return id(b.id) ? { do: b.do, id: b.id as string } : null
    case 'send':
      return typeof b.text === 'string' && b.text.trim() && b.text.length <= MAX_LIST_TEXT ? { do: 'send', text: b.text } : null
    default:
      return null
  }
}

// ---------------------------------------------------------------- the preacher's phone page

export interface PreacherSlide {
  label: string
  text: string
}

/** Everything the preacher's phone draws. */
export interface PreacherView {
  title: string
  current: PreacherSlide | null
  next: PreacherSlide | null
  index: number
  total: number
  screen: 'slide' | 'black' | 'logo' | 'clear' | 'nothing'
  move: MoveRule
  /** Zamar's clock, so the phone can count down even if its own clock is a little off. */
  now: number
  /** The talk timer from Sunday safety, if running. */
  timer: { startedAt: number; length: number } | null
  /** The countdown on the big screen, if running. */
  countdown: { endsAt: number; label: string } | null
  verses: { id: string; label: string; text: string; asked: boolean }[]
  listName: string
}
