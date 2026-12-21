// Version 2 "pco" feature: bring in a plan from Planning Center Services.
// Shapes and plain logic shared by the main process, the windows and the
// tests. No Electron here.
//
// Planning Center's API is JSON:API (https://api.planningcenteronline.com/services/v2):
//   service_types → plans (filter=future, order=sort_date) → items?include=song,arrangement
// Items are 'song', 'header', 'media' or 'item'. Songs carry ccli_number, author and
// copyright; arrangements carry lyrics (section labels in capitals, e.g. "VERSE 1",
// "CHORUS") and a sequence (["Verse 1", "Chorus", ...]).

import type { ParsedRef } from '../reference'
import { BOOKS } from '../books'
import { parseReference } from '../reference'
import { isChordLine, parseHeader, parseSections, sectionsToText } from '../song'

// ---------------------------------------------------------------- JSON:API shapes

export interface JsonApiResource {
  type: string
  id: string
  attributes?: Record<string, unknown>
  relationships?: Record<string, { data?: { type: string; id: string } | { type: string; id: string }[] | null }>
}

export interface JsonApiDocument {
  data: JsonApiResource | JsonApiResource[]
  included?: JsonApiResource[]
  links?: { next?: string | null }
  meta?: { total_count?: number; count?: number }
}

// ---------------------------------------------------------------- what the window sees

export interface PcoStatus {
  /** A token is saved. */
  connected: boolean
  /** The church's name in Planning Center, once known. */
  organization: string
  /** The Application ID, partly hidden. */
  appIdHint: string
  /** False when this computer cannot lock the secret away (it is kept in plain text). */
  encrypted: boolean
  /** The service type chosen last time. */
  lastServiceTypeId: string | null
  /** Test pictures only: fake Planning Center data is in use. */
  fixtures: boolean
}

export interface PcoServiceType {
  id: string
  name: string
}

export interface PcoPlan {
  id: string
  serviceTypeId: string
  title: string
  /** As Planning Center writes it, e.g. "December 28, 2026". */
  dates: string
  /** ISO date-time used for sorting; its date part is the plan's day. */
  sortDate: string
  seriesTitle: string
  itemsCount: number
  /** The plan is in the past (shown only when there are no future plans). */
  past: boolean
  /** This plan was brought in before, into this list. */
  serviceId: number | null
}

export type PcoItemAction =
  /** Use a song that is already in the library. */
  | 'song-match'
  /** Make a new song from Planning Center's words. */
  | 'song-new'
  /** Make a new song, but Planning Center has no words for it. */
  | 'song-nowords'
  /** Show Bible verses. */
  | 'bible'
  /** A typed slide with the item's title and notes (e.g. announcements). */
  | 'text'
  /** Leave out. */
  | 'skip'

export type PcoSkipReason = 'header' | 'media' | 'item' | 'nobible' | 'empty'

export interface PcoPreviewItem {
  /** Position in the plan; also the key used to choose items. */
  key: number
  /** The plan item's title. */
  title: string
  itemType: string
  action: PcoItemAction
  /** song-match: the library song. */
  songId?: number
  songTitle?: string
  /** How the match was made. */
  matchedBy?: 'ccli' | 'title'
  /** song-new: a sample of the sections, e.g. "V1 C V2 C B". */
  sections?: string
  ccli?: string
  author?: string
  /** bible: one entry per reference found. */
  verses?: { label: string; ref: ParsedRef }[]
  skip?: PcoSkipReason
  /** Ticked when the preview opens. */
  chosen: boolean
}

export interface PcoPreview {
  id: string
  planId: string
  serviceTypeId: string
  /** Name of the list it will make, e.g. "Sunday 28 Dec – Morning Service". */
  listName: string
  /** The plan's day, YYYY-MM-DD (the list's date), or ''. */
  date: string
  /** The list this plan went into last time, if it still exists: it will be updated, not copied. */
  replaces: { id: number; name: string } | null
  bibleId: string | null
  bibleName: string
  items: PcoPreviewItem[]
}

export interface PcoResult {
  serviceId: number
  name: string
  /** Songs and verses put in the list. */
  added: number
  newSongs: number
  /** Titles of new songs that still need their words. */
  needWords: string[]
  replaced: boolean
}

export type PcoErrorCode = 'auth' | 'forbidden' | 'rate' | 'offline' | 'server' | 'notfound' | 'notconnected' | 'bad'

/** What the main window may ask of this feature (window.zamar.v2.pco). */
export interface PcoApi {
  status(): Promise<PcoStatus>
  /** Save a personal access token after checking it works. Returns the status, or throws a PcoErrorCode message. */
  connect(appId: string, secret: string): Promise<PcoStatus>
  disconnect(): Promise<PcoStatus>
  serviceTypes(): Promise<PcoServiceType[]>
  plans(serviceTypeId: string): Promise<PcoPlan[]>
  preview(serviceTypeId: string, planId: string, bibleId: string | null): Promise<PcoPreview>
  commit(previewId: string, chosen: number[]): Promise<PcoResult>
}

/** Errors cross to the window as "pco:<code>" so it can pick the right words. */
export function pcoError(code: PcoErrorCode): Error {
  return new Error(`pco:${code}`)
}

export function pcoErrorCode(e: unknown): PcoErrorCode | null {
  const m = String(e instanceof Error ? e.message : e).match(/pco:(\w+)/)
  return (m?.[1] as PcoErrorCode) ?? null
}

// ---------------------------------------------------------------- words from Planning Center

const NOISE = [
  /^\s*\{\{?.*\}\}?\s*$/, // {note} and {{chord chart only}}
  /^\s*(COLUMN_BREAK|PAGE_BREAK)\s*$/i,
  /^\s*(TRANSPOSE|REDEFINE)\s+KEY\b/i,
  /^\s*REPEAT\b.*$/ // "REPEAT CHORUS" in capitals: an instruction, not words
]

/**
 * Turn Planning Center lyrics (or a chord chart) into Zamar's song text:
 * "[Verse 1]\nline\nline\n\n[Chorus]\n...". Chords, notes, breaks and tags are dropped.
 */
export function pcoLyricsToZamar(text: string): string {
  const out: string[] = []
  for (const raw of (text ?? '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n')) {
    let line = raw
      .replace(/<\/?(b|strong|i|em|u|t)>/gi, '')
      .replace(/\{\{[^}]*\}\}/g, '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/\s+$/, '')
    if (NOISE.some((re) => re.test(line))) continue
    if (line.trim() && isChordLine(line)) continue
    // ChordPro chords inside a line: [G] [Am7/C]
    line = line.replace(/\[[A-G][^\]\s]{0,8}\]/g, '').replace(/\s{2,}/g, ' ').trim()
    if (!line) {
      out.push('')
      continue
    }
    const header = parseHeader(line)
    if (header && line === line.toUpperCase()) {
      out.push(`[${header.kind === 'V' || header.num ? `${header.label} ${header.num ?? ''}`.trim() : header.label}]`)
      continue
    }
    if (header && /^\[.*\]$/.test(line)) {
      out.push(line)
      continue
    }
    out.push(line)
  }
  return sectionsToText(parseSections(out.join('\n')))
}

/** Planning Center's sequence (["Verse 1", "Chorus", "V2", "C"]) as a Zamar arrangement ("V1 C V2 C"). */
export function pcoSequenceToArrangement(sequence: unknown, lyrics: string): string {
  if (!Array.isArray(sequence) || !sequence.length) return ''
  const codes = new Set(parseSections(lyrics).map((s) => s.code.toUpperCase()))
  const out: string[] = []
  for (const entry of sequence) {
    if (typeof entry !== 'string') continue
    const e = entry.trim()
    const h = parseHeader(e) ?? (/^[A-Za-z]\d*$/.test(e) ? parseHeader(`[${e}]`) : null)
    if (!h) continue
    const n = h.num ?? 1
    const code = h.kind === 'V' ? `V${n}` : n > 1 ? `${h.kind}${n}` : h.kind
    if (codes.has(code)) out.push(code)
  }
  return out.join(' ')
}

// ---------------------------------------------------------------- matching songs

export interface LibrarySongKey {
  id: number
  title: string
  author: string
  ccli: string
}

export function normaliseTitle(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '')
}

const digits = (s: string) => (s ?? '').replace(/\D+/g, '').replace(/^0+/, '')

const authorWords = (s: string) => new Set(normaliseTitle(s).split(' ').filter((w) => w.length > 2))

/** Find the library song for a Planning Center song: CCLI number first, then title (author breaks ties). */
export function matchSong(
  library: LibrarySongKey[],
  want: { title: string; author: string; ccli: string }
): { song: LibrarySongKey; by: 'ccli' | 'title' } | null {
  const ccli = digits(want.ccli)
  if (ccli) {
    const hit = library.find((s) => digits(s.ccli) === ccli)
    if (hit) return { song: hit, by: 'ccli' }
  }
  const title = normaliseTitle(want.title)
  if (!title) return null
  const same = library.filter((s) => normaliseTitle(s.title) === title)
  if (!same.length) return null
  if (same.length === 1) return { song: same[0], by: 'title' }
  const words = authorWords(want.author)
  let best = same[0]
  let bestScore = -1
  for (const s of same) {
    const theirs = authorWords(s.author)
    const score = [...words].filter((w) => theirs.has(w)).length
    if (score > bestScore) {
      best = s
      bestScore = score
    }
  }
  return { song: best, by: 'title' }
}

// ---------------------------------------------------------------- Bible references in free text

const BOOK_WORD = /((?:[1-3]|I{1,3})\s*)?([A-Z][a-z]+\.?(?:\s+of\s+[A-Z][a-z]+)?)\s+(\d{1,3}(?:\s*[:.]\s*\d{1,3})?(?:\s*[-–—]\s*\d{1,3}(?:\s*[:.]\s*\d{1,3})?)?)/g

/** Book names and the usual short forms, lower case, so "Song 3" or "Act 2" in a title is not read as a book. */
const KNOWN = (() => {
  const set = new Set<string>()
  for (const b of BOOKS) {
    const name = b.name.toLowerCase()
    set.add(name)
    set.add(name.replace(/^[1-3]\s*/, ''))
  }
  for (const short of ['gen', 'ex', 'exod', 'lev', 'num', 'deut', 'josh', 'judg', 'sam', 'kgs', 'chr', 'neh', 'esth', 'ps', 'psalm', 'psa', 'prov', 'eccl', 'eccles', 'isa', 'jer', 'lam', 'ezek', 'dan', 'hos', 'obad', 'mic', 'nah', 'hab', 'zeph', 'hag', 'zech', 'mal', 'matt', 'mt', 'mk', 'lk', 'jn', 'rom', 'cor', 'gal', 'eph', 'phil', 'col', 'thess', 'tim', 'tit', 'philem', 'heb', 'jas', 'pet', 'jude', 'rev'])
    set.add(short)
  set.delete('song')
  set.delete('songs')
  return set
})()

/**
 * Bible references in a plan item's title or notes, e.g. "Reading: John 3:16-18; Psalm 23".
 * A bare "Book N" counts only for a full book name; abbreviations need chapter:verse.
 */
export function findBibleRefs(text: string, parse: (s: string) => ParsedRef | null = (s) => parseReference(s)): { text: string; ref: ParsedRef }[] {
  const found: { text: string; ref: ParsedRef }[] = []
  const seen = new Set<string>()
  for (const m of (text ?? '').matchAll(BOOK_WORD)) {
    const word = m[2].replace(/\.$/, '').toLowerCase()
    if (!KNOWN.has(word)) continue
    const hasVerse = /[:.]/.test(m[3])
    const fullName = BOOKS.some((b) => b.name.toLowerCase().replace(/^[1-3]\s*/, '') === word) || word === 'psalm'
    if (!hasVerse && !fullName) continue
    const candidate = `${m[1] ?? ''}${m[2]} ${m[3]}`.replace(/\s+/g, ' ').trim()
    const ref = parse(candidate)
    if (!ref) continue
    const key = JSON.stringify(ref)
    if (seen.has(key)) continue
    seen.add(key)
    found.push({ text: candidate, ref })
  }
  return found
}

// ---------------------------------------------------------------- names

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Sunday 28 Dec – Morning Service". The date part of sort_date is the church's own day. */
export function planListName(plan: { title: string; sortDate: string; dates: string }, serviceTypeName: string): string {
  const m = (plan.sortDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  let day = plan.dates?.trim() ?? ''
  if (m) {
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    day = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  }
  const title = plan.title?.trim() || serviceTypeName.trim()
  return [day, title].filter(Boolean).join(' – ') || 'Planning Center plan'
}

/** Hide most of an Application ID: "3f9a…c21b". */
export function hideId(id: string): string {
  const s = id.trim()
  return s.length <= 8 ? s.replace(/./g, '•') : `${s.slice(0, 4)}…${s.slice(-4)}`
}

// ---------------------------------------------------------------- JSON:API helpers

export function asList(d: JsonApiDocument): JsonApiResource[] {
  return Array.isArray(d.data) ? d.data : d.data ? [d.data] : []
}

export function attr<T = string>(r: JsonApiResource | undefined, key: string, fallback: T): T {
  const v = r?.attributes?.[key]
  return v === undefined || v === null ? fallback : (v as T)
}

export function relId(r: JsonApiResource, name: string): string | null {
  const d = r.relationships?.[name]?.data
  if (!d || Array.isArray(d)) return null
  return d.id
}

/** What one plan item becomes, without the library or a Bible (the main process adds those). */
export interface PcoPlanItem {
  key: number
  title: string
  itemType: string
  description: string
  song: { title: string; author: string; copyright: string; ccli: string } | null
  lyrics: string
  arrangement: string
}

/** Read the plan items (with included songs and arrangements) into plain shapes. */
export function readPlanItems(pages: JsonApiDocument[]): PcoPlanItem[] {
  const included = new Map<string, JsonApiResource>()
  for (const p of pages) for (const r of p.included ?? []) included.set(`${r.type}:${r.id}`, r)
  const items = pages.flatMap(asList).filter((r) => r.type === 'Item')
  items.sort((a, b) => attr<number>(a, 'sequence', 0) - attr<number>(b, 'sequence', 0))
  return items.map((it, i) => {
    const songId = relId(it, 'song')
    const arrId = relId(it, 'arrangement')
    const song = songId ? included.get(`Song:${songId}`) : undefined
    const arr = arrId ? included.get(`Arrangement:${arrId}`) : undefined
    const rawLyrics = attr(arr, 'lyrics', '') || (attr<boolean>(arr, 'lyrics_enabled', true) ? attr(arr, 'chord_chart', '') : '')
    const lyrics = rawLyrics ? pcoLyricsToZamar(rawLyrics) : ''
    const custom = attr<unknown[]>(it, 'custom_arrangement_sequence', [])
    const sequence = Array.isArray(custom) && custom.length ? custom : attr<unknown[]>(arr, 'sequence', [])
    const itemType: string = attr<string>(it, 'item_type', 'item')
    return {
      key: i,
      title: attr(it, 'title', '').trim(),
      itemType,
      description: attr(it, 'description', ''),
      song:
        itemType === 'song' || song
          ? {
              title: (attr(song, 'title', '') || attr(it, 'title', '')).trim(),
              author: attr(song, 'author', '').trim(),
              copyright: attr(song, 'copyright', '').trim(),
              ccli: String(attr<string | number>(song, 'ccli_number', '') ?? '').trim()
            }
          : null,
      lyrics,
      arrangement: lyrics ? pcoSequenceToArrangement(sequence, lyrics) : ''
    }
  })
}
