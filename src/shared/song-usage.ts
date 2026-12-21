// Song history and the CCLI report. Each time a song goes on the big screen during
// a service, Zamar writes down the date. From that it can say when a song was last
// sung and count the uses for the church's CCLI copyright report.
//
// CCLI asks churches to report how often each song was used, by song number, in
// four kinds: Digital (shown on a screen), Print, Record and Translate. Zamar only
// knows about the screen, so it fills in Digital; a song shown in two languages
// also counts as a translation use.

export interface SongUseEntry {
  id: number
  songId: number
  /** Local date and time, "YYYY-MM-DD HH:MM". */
  usedAt: string
  serviceName: string
}

export interface SongUseRow {
  songId: number
  title: string
  author: string
  copyright: string
  ccli: string
  /** Times shown on the screen in the period. */
  digital: number
  /** Times it was shown with a second language. */
  translated: number
  firstUsed: string
  lastUsed: string
}

export interface SongUseReport {
  from: string
  to: string
  rows: SongUseRow[]
  /** Uses in the period. */
  total: number
  /** Songs in the report with no CCLI song number typed in. */
  missingNumbers: number
}

/** How songs show and are counted (saved with the library). */
export interface SongExtraSettings {
  /** Where a song's second language goes: under each line, all together under the first language, or not shown. */
  second: 'lines' | 'block' | 'off'
  /** Write down each song that goes on the big screen, for the history and CCLI report. */
  record: boolean
}

export const DEFAULT_SONG_EXTRAS: SongExtraSettings = { second: 'lines', record: true }

export function cleanSongExtras(v: unknown): SongExtraSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<SongExtraSettings>
  return {
    second: o.second === 'block' || o.second === 'off' ? o.second : 'lines',
    record: o.record !== false
  }
}

/** A song shown again within this many hours counts as the same use (a rehearsal, or going back to it). */
export const SAME_USE_HOURS = 4

export type ReportPeriod = 'month' | 'quarter' | 'half' | 'year' | 'lastYear' | 'all'

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** First and last day (inclusive) of a period, ending today. */
export function periodRange(p: ReportPeriod, today = new Date()): { from: string; to: string } {
  const to = isoDate(today)
  const back = (months: number) => {
    const d = new Date(today.getFullYear(), today.getMonth() - months, today.getDate() + 1)
    return isoDate(d)
  }
  switch (p) {
    case 'month':
      return { from: back(1), to }
    case 'quarter':
      return { from: back(3), to }
    case 'half':
      return { from: back(6), to }
    case 'year':
      return { from: `${today.getFullYear()}-01-01`, to }
    case 'lastYear':
      return { from: `${today.getFullYear() - 1}-01-01`, to: `${today.getFullYear() - 1}-12-31` }
    default:
      return { from: '2000-01-01', to }
  }
}

function csvCell(v: string | number): string {
  const s = String(v)
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s
}

/** The report as a spreadsheet file (CSV), in the columns CCLI's reporting page asks for. */
export function reportCsv(r: SongUseReport): string {
  const head = ['Song title', 'CCLI song number', 'Authors', 'Copyright', 'Digital (shown on screen)', 'Translate', 'Print', 'Record', 'First used', 'Last used']
  const lines = [head.map(csvCell).join(',')]
  for (const row of r.rows) {
    lines.push(
      [row.title, row.ccli, row.author, row.copyright, row.digital, row.translated, 0, 0, row.firstUsed.slice(0, 10), row.lastUsed.slice(0, 10)].map(csvCell).join(',')
    )
  }
  // A byte-order mark so Excel reads accented names correctly.
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}

/** The report as plain text for pasting into an email. */
export function reportText(r: SongUseReport): string {
  const out = [`Songs used ${r.from} to ${r.to}`, '']
  for (const row of r.rows) out.push(`${row.title}${row.ccli ? ` (CCLI ${row.ccli})` : ''}: ${row.digital}`)
  out.push('', `Total: ${r.total}`)
  return out.join('\n')
}

/** Whole days between two dates, for "last sung 3 weeks ago". */
export function daysSince(usedAt: string, now = new Date()): number {
  const d = new Date(usedAt.slice(0, 10) + 'T00:00:00')
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((today.getTime() - d.getTime()) / 86400000))
}

/** A short "how long ago": the word key and the number for it. */
export function agoParts(usedAt: string, now = new Date()): { key: 'use.today' | 'use.days' | 'use.weeks' | 'use.months' | 'use.years'; n: number } {
  const days = daysSince(usedAt, now)
  if (days === 0) return { key: 'use.today', n: 0 }
  if (days < 14) return { key: 'use.days', n: days }
  if (days < 63) return { key: 'use.weeks', n: Math.round(days / 7) }
  if (days < 730) return { key: 'use.months', n: Math.max(2, Math.round(days / 30.4)) }
  return { key: 'use.years', n: Math.round(days / 365) }
}

/**
 * Which song, if any, to write down after the screen changed. `s` must be what the
 * room sees (LiveController.onAir()). Practice never counts: while rehearsing the
 * room keeps the slide it had, and a state marked as rehearsal is ignored outright.
 * Returns the song to count (or null) and the new "last counted" key (undefined = keep it).
 */
export function songOnAir(
  s: { item: { ref: { kind: string; songId?: number } } | null; black: boolean; logo: boolean; rehearse?: boolean },
  lastKey: string,
  projectorOn: boolean
): { songId: number | null; key?: string } {
  if (s.rehearse) return { songId: null }
  const ref = s.item?.ref
  if (!ref || ref.kind !== 'song' || typeof ref.songId !== 'number') return { songId: null, key: '' }
  // Only what the room actually sees counts: not a blank screen, and not with the big screen off.
  if (s.black || s.logo || !projectorOn) return { songId: null }
  const key = String(ref.songId)
  if (key === lastKey) return { songId: null }
  return { songId: ref.songId, key }
}

export interface SongUseApi {
  /** Uses of every song between two dates (inclusive), most used first. */
  report(from: string, to: string): Promise<SongUseReport>
  /** Every recorded use of one song, newest first. */
  forSong(songId: number): Promise<SongUseEntry[]>
  /** Take back one use written down by mistake. */
  remove(entryId: number): Promise<void>
  /** Write down a use by hand, e.g. a song sung without the screen. */
  add(songId: number, date: string): Promise<void>
  /** Save the report as a spreadsheet file; returns where, or null when cancelled. */
  saveCsv(from: string, to: string): Promise<string | null>
  /** Copy the report as text. */
  copy(from: string, to: string): Promise<void>
  /** Open CCLI's reporting page in the web browser. */
  openCcli(): Promise<void>
  settings(): Promise<SongExtraSettings>
  setSettings(patch: Partial<SongExtraSettings>): Promise<SongExtraSettings>
}

export const CCLI_REPORTING_URL = 'https://reporting.ccli.com/'
