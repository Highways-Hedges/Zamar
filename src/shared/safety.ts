// Sunday safety: the lock, the check before the service, the countdown and
// message on the big screen, the portable service file and lost-file finder.
// Types and the logic that needs no computer access, so it can be tested.

import type { ItemRef, Theme, LogoSettings, SongInput, MediaInfo, PresentationMode, PresentationSlide } from './types'
import type { ItemFx } from './next/edit-fx'
import type { SafetyWordKey } from './words06'
import { keepChords, stripChords } from './chords'
import type { V1bSafetyWordKey } from './words-v1b-safety'

// ---------------------------------------------------------------- Sunday lock

export interface LockState {
  locked: boolean
  /** A PIN is needed to unlock. */
  hasPin: boolean
  /** Turn the lock on by itself when Zamar starts on a Sunday. */
  autoSunday: boolean
}

/** The text of the error a blocked action is refused with. */
export const LOCKED_ERROR = 'zamar-locked'

/** What a changing action's name ends with, e.g. songs:save or presentations:remove. */
const CHANGES = /:(remove\w*|delete\w*|save\w*|update\w*|set\w*|commit|undo|restore|crop|pick\w*|clear\w*|rename|background|create\w*|import\w*|choose\w*)$/

/** Always allowed, even when locked: running the service itself. */
const ALWAYS = /^(live|displays|safety|app|outputs|stage|remote):|^(settings:setMode|media:pick|finder:save|finder:saveAi|services:create|import:pick)$/

/** Is this action refused while the Sunday lock is on? New screens are covered by their names. */
export function blockedWhenLocked(channel: string): boolean {
  if (ALWAYS.test(channel)) return false
  return CHANGES.test(channel)
}

export function isLockedError(e: unknown): boolean {
  return String(e instanceof Error ? e.message : e).includes(LOCKED_ERROR)
}

/** A PIN is 4 to 8 digits. */
export function validPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin)
}

// ---------------------------------------------------------------- countdown, timer, message

export interface Countdown {
  /** When it reaches zero, in milliseconds since 1970. */
  endsAt: number
  /** Words above the numbers, e.g. "Service starts in". */
  label: string
  /** Fill the big screen, or sit small in the top right corner over the slides. */
  place: 'full' | 'corner'
  /** Full screen only: a picture or moving background behind the numbers (a file in the media folder). Version 2 starter countdowns. */
  background?: string
}

export interface Banner {
  text: string
  place: 'top' | 'bottom'
  /** When to take it off by itself, or null to leave it until hidden. */
  until: number | null
  /** 'stage' = only the singers' screen sees it, not the room. Left out = everyone. */
  to?: 'all' | 'stage'
}

/** A timer only the person at the computer sees (and the singers' screen), e.g. for the sermon. */
export interface TalkTimer {
  startedAt: number
  /** Planned length in milliseconds. */
  length: number
}

export interface OverlayState {
  countdown: Countdown | null
  banner: Banner | null
  timer: TalkTimer | null
}

export const EMPTY_OVERLAY: OverlayState = { countdown: null, banner: null, timer: null }

/** 3723 seconds -> "1:02:03"; 75 -> "1:15". Never negative. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

/** The next time the clock shows hh:mm, from now. "10:30" at 10:31 means tomorrow. */
export function nextClockTime(hhmm: string, now: Date): number | null {
  const m = hhmm.trim().match(/^(\d{1,2})[:.](\d{2})$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  const d = new Date(now)
  d.setHours(h, min, 0, 0)
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1)
  return d.getTime()
}

/** Drop what has run out. Returns the same object when nothing changed. */
export function pruneOverlay(o: OverlayState, now: number): OverlayState {
  const countdownOver = o.countdown && o.countdown.endsAt + COUNTDOWN_HOLD <= now
  const bannerOver = o.banner && o.banner.until !== null && o.banner.until <= now
  if (!countdownOver && !bannerOver) return o
  return { ...o, countdown: countdownOver ? null : o.countdown, banner: bannerOver ? null : o.banner }
}

/** How long a finished countdown stays on 0:00 before it leaves the screen. */
export const COUNTDOWN_HOLD = 2000

/** When the overlay next needs pruning, or null. */
export function nextOverlayChange(o: OverlayState): number | null {
  const times = [o.countdown ? o.countdown.endsAt + COUNTDOWN_HOLD : null, o.banner?.until ?? null].filter((t): t is number => t !== null)
  return times.length ? Math.min(...times) : null
}

export function cleanOverlay(raw: unknown): OverlayState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<OverlayState>
  const c = o.countdown
  const b = o.banner
  const t = o.timer
  return {
    countdown:
      c && Number.isFinite(c.endsAt)
        ? {
            endsAt: Number(c.endsAt),
            label: String(c.label ?? '').slice(0, 80),
            place: c.place === 'corner' ? 'corner' : 'full',
            ...(typeof c.background === 'string' && /^[\w.-]+$/.test(c.background) ? { background: c.background } : {})
          }
        : null,
    banner:
      b && String(b.text ?? '').trim()
        ? { text: String(b.text).trim().slice(0, 240), place: b.place === 'top' ? 'top' : 'bottom', until: b.until != null && Number.isFinite(b.until) ? Number(b.until) : null, ...(b.to === 'stage' ? { to: 'stage' as const } : {}) }
        : null,
    timer: t && Number.isFinite(t.startedAt) && Number.isFinite(t.length) ? { startedAt: Number(t.startedAt), length: Math.max(0, Number(t.length)) } : null
  }
}

/** What the room sees: a message meant only for the singers' screen is left out. */
export function roomOverlay(o: OverlayState): OverlayState {
  return o.banner?.to === 'stage' ? { ...o, banner: null } : o
}

// ---------------------------------------------------------------- check before the service

export type CheckLevel = 'ok' | 'warn' | 'problem'

/** What the button beside a line does. */
export type CheckFix = 'screen' | 'lost' | 'lock' | 'item' | 'removeItem'

export interface CheckLine {
  level: CheckLevel
  key: SafetyWordKey | V1bSafetyWordKey
  vars?: Record<string, string | number>
  fix?: CheckFix
  /** The item in today's list this line is about. */
  serviceItemId?: number
}

export interface CheckItemFacts {
  serviceItemId: number
  title: string
  kind: ItemRef['kind'] | string
  /** The song, Bible passage or picture can still be found. */
  exists: boolean
  /** For Bible passages: the Bible is not on this computer. */
  bibleMissing?: string
  slides: number
  /** Its file is not in the media folder. */
  fileMissing?: boolean
  /** Most lines on one slide, and the longest line, for songs. */
  maxLines?: number
  maxLineLength?: number
}

export interface CheckFacts {
  screens: number
  projectorOn: boolean
  items: CheckItemFacts[]
  backgroundMissing: boolean
  logoMissing: boolean
  /** Entries in the picture list whose file is gone (whether or not they are in today's list). */
  lostMedia: number
  /** Free space in the Zamar folder's drive, in megabytes; null when unknown. */
  freeMb: number | null
  backupToday: boolean
  onBattery: boolean
  locked: boolean
}

export const LOW_DISK_MB = 500
export const MANY_LINES = 6
export const LONG_LINE = 48

/** Turn what was found into lines for the person, worst first inside each group. */
export function runChecks(f: CheckFacts): CheckLine[] {
  const out: CheckLine[] = []
  // the big screen
  if (f.projectorOn) out.push({ level: 'ok', key: 'check.screenOk' })
  else if (f.screens < 2) out.push({ level: 'problem', key: 'check.screenNone', fix: 'screen' })
  else out.push({ level: 'problem', key: 'check.screenOff', fix: 'screen' })
  // today's list
  if (!f.items.length) out.push({ level: 'warn', key: 'check.listEmpty' })
  let good = 0
  for (const it of f.items) {
    const vars = { title: it.title }
    const about = { serviceItemId: it.serviceItemId, vars }
    if (it.bibleMissing) out.push({ level: 'problem', key: 'check.bibleMissing', ...about, vars: { ...vars, bible: it.bibleMissing }, fix: 'removeItem' })
    else if (!it.exists) out.push({ level: 'problem', key: 'check.itemGone', ...about, fix: 'removeItem' })
    else if (it.fileMissing) out.push({ level: 'problem', key: 'check.fileGone', ...about, fix: 'lost' })
    else if (!it.slides) out.push({ level: 'problem', key: 'check.noSlides', ...about, fix: 'item' })
    else if ((it.maxLines ?? 0) > MANY_LINES || (it.maxLineLength ?? 0) > LONG_LINE) out.push({ level: 'warn', key: 'check.smallWords', ...about, fix: 'item' })
    else good++
  }
  if (f.items.length && good === f.items.length) out.push({ level: 'ok', key: 'check.itemsOk', vars: { n: good } })
  // the look
  if (f.backgroundMissing) out.push({ level: 'problem', key: 'check.backgroundGone', fix: 'lost' })
  if (f.logoMissing) out.push({ level: 'warn', key: 'check.logoGone', fix: 'lost' })
  // Lost files already named above (they are in today's list) are not counted twice.
  const others = f.lostMedia - f.items.filter((it) => it.fileMissing).length
  if (others > 0) out.push({ level: 'warn', key: 'check.lostMedia', vars: { n: others }, fix: 'lost' })
  // the computer
  if (f.onBattery) out.push({ level: 'warn', key: 'check.battery' })
  else out.push({ level: 'ok', key: 'check.power' })
  if (f.freeMb !== null && f.freeMb < LOW_DISK_MB) out.push({ level: 'warn', key: 'check.diskLow', vars: { mb: Math.round(f.freeMb) } })
  out.push(f.backupToday ? { level: 'ok', key: 'check.backupOk' } : { level: 'warn', key: 'check.backupNone' })
  if (!f.locked) out.push({ level: 'warn', key: 'check.lockOff', fix: 'lock' })
  else out.push({ level: 'ok', key: 'check.lockOn' })
  return out
}

export function worstLevel(lines: CheckLine[]): CheckLevel {
  return lines.some((l) => l.level === 'problem') ? 'problem' : lines.some((l) => l.level === 'warn') ? 'warn' : 'ok'
}

// ---------------------------------------------------------------- fix a word on screen

/**
 * Put corrected words for one slide back into the song. The slide's lines are
 * found in the song text and swapped, everywhere they appear (a chorus that is
 * written out twice is fixed twice). Returns null when the lines cannot be found.
 */
export function replaceSlideText(lyrics: string, oldText: string, newText: string): string | null {
  const want = oldText.split('\n').map((l) => l.trim())
  const fresh = newText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!want.length || !want[0] || !fresh.length) return null
  const lines = lyrics.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let found = false
  // Lines may carry the band's chords ([G]Amazing grace): compare the words only,
  // and keep the chords on every line whose words did not change.
  const words = (l: string | undefined) => (l === undefined ? '\u0000' : stripChords(l).trim())
  for (let i = 0; i < lines.length; ) {
    // Lines with only chords are not on the slide: step over them while matching.
    const at: number[] = []
    let j = i
    for (const w of want) {
      while (j < lines.length && lines[j].trim() && !words(lines[j])) j++
      if (words(lines[j]) !== w) break
      at.push(j++)
    }
    if (at.length === want.length && at[0] === i) {
      const old = lines.slice(i, j).join('\n')
      out.push(...keepChords(old, fresh.join('\n')).split('\n'))
      i = j
      found = true
    } else out.push(lines[i++])
  }
  return found ? out.join('\n') : null
}

// ---------------------------------------------------------------- portable service file

export const SERVICE_FILE_EXTENSION = 'zamar'
export const SERVICE_FILE_FORMAT = 'zamar-service'
export const SERVICE_FILE_VERSION = 1

/** An item inside a service file: it points at a song or picture stored in the same file. */
export type PackedRef =
  | { kind: 'song'; song: number }
  | { kind: 'bible'; bibleId: string; abbreviation: string; name: string; ref: Extract<ItemRef, { kind: 'bible' }>['ref']; parallel?: { bibleId: string; abbreviation: string; name: string }; third?: { bibleId: string; abbreviation: string; name: string }; versionsLayout?: 'under' | 'side'; fx?: ItemFx }
  | { kind: 'media'; media: number }
  | { kind: 'presentation'; presentation: number }
  /** Words typed into the list, or a blank slide: they travel inside the file as they are. */
  | { kind: 'text'; title: string; slides: string[]; fx?: ItemFx }

/** A slide show inside a service file. Its slide pictures are inside the file too. */
export interface PackedPresentation {
  title: string
  source: string
  mode: PresentationMode
  slides: PresentationSlide[]
  notes: string[]
}

export type PackedMedia = Omit<MediaInfo, 'id' | 'createdAt'>

export interface ServiceManifest {
  format: typeof SERVICE_FILE_FORMAT
  version: number
  /** The Zamar version that wrote the file. */
  app: string
  name: string
  date: string
  items: { title: string; ref: PackedRef }[]
  songs: SongInput[]
  media: PackedMedia[]
  /** Slide shows from PowerPoint, Keynote or PDF (files from before these existed have none). */
  presentations?: PackedPresentation[]
  /** The look in use when the file was saved. Its picture files are inside the file too. */
  theme?: Theme
  logo?: LogoSettings
  /**
   * Only the verses the list shows, with the Bible's name and copyright, so the
   * list still works on a computer without that Bible. Never whole Bibles.
   */
  bibles?: PackedBible[]
  /** Font files the look uses, where their licence allows it. Stored under fonts/ in the file. */
  fonts?: PackedFont[]
  /** The songs' own word effects, in the order of `songs` (null: none). Files from before these travelled have no such list. */
  songFx?: (ItemFx | null)[]
  /** The slide shows' own word effects, in the order of `presentations`. */
  presentationFx?: (ItemFx | null)[]
}

export interface PackedBible {
  bibleId: string
  name: string
  abbreviation: string
  language: string
  copyright: string
  books: { code: string; name: string; verses: { chapter: number; verse: number; text: string }[] }[]
}

export interface PackedFont {
  family: string
  /** Name inside the file's fonts/ folder. */
  file: string
}

/** Only names Zamar itself gives media files are accepted from a service file. */
export function safeMediaName(name: string): boolean {
  return /^[0-9a-f]{32}\.[a-z0-9]{1,5}$/.test(name)
}

export function checkManifest(raw: unknown): ServiceManifest | 'newer' | null {
  const m = raw as Partial<ServiceManifest> | null
  if (!m || typeof m !== 'object' || m.format !== SERVICE_FILE_FORMAT || typeof m.version !== 'number') return null
  if (m.version > SERVICE_FILE_VERSION) return 'newer'
  if (!Array.isArray(m.items) || !Array.isArray(m.songs) || !Array.isArray(m.media)) return null
  return m as ServiceManifest
}

export interface ServiceSaveResult {
  file: string
  items: number
  /** Titles left out because they could not be found or cannot travel yet. */
  skipped: string[]
  /** Fonts packed into the file. */
  fontsPacked?: string[]
  /** Fonts that stay behind because their licence does not allow it. */
  fontsNotAllowed?: string[]
}

export interface ServiceOpenResult {
  serviceId: number
  name: string
  items: number
  songsAdded: number
  songsMatched: number
  mediaAdded: number
  /** Slide shows added. */
  slidesAdded: number
  /** Bibles the list uses that are not on this computer. */
  biblesMissing: string[]
  /** Bibles not on this computer whose verses came inside the file instead. */
  biblesFromFile?: string[]
  /** Fonts that came inside the file and are now ready to use. */
  fontsAdded?: string[]
  skipped: string[]
  /** The file carries a look (background and logo) that can be used too. */
  hasLook: boolean
  /** Pass back to useLook() to take the file's look. */
  lookToken: string
}

// ---------------------------------------------------------------- lost files

export interface LostFile {
  /** media = an entry in the picture list; the others are the look's own files. */
  role: 'media' | 'background' | 'backgroundVideo' | 'logo' | 'slide'
  mediaId: number | null
  /** For a slide picture: the slide show it belongs to. */
  presentationId?: number
  name: string
  file: string
  kind: 'image' | 'video' | 'audio'
}

export interface RelinkResult {
  found: number
  lookedAt: number
  left: LostFile[]
}

// ---------------------------------------------------------------- the safety part of the app's API

export interface SafetyApi {
  lock: {
    get(): Promise<LockState>
    /** Turn the lock on, optionally setting a new PIN ('' keeps things as they are). */
    lock(newPin?: string): Promise<LockState>
    /** Returns the new state; still locked when the PIN was wrong. */
    unlock(pin?: string): Promise<LockState>
    setAutoSunday(on: boolean): Promise<LockState>
    /** Take the PIN away (needs the current PIN). */
    clearPin(pin: string): Promise<LockState>
    onChange(cb: (s: LockState) => void): () => void
  }
  check(serviceId: number): Promise<CheckLine[]>
  overlay: {
    get(): Promise<OverlayState>
    setCountdown(c: Countdown | null): Promise<OverlayState>
    setBanner(b: Banner | null): Promise<OverlayState>
    setTimer(t: TalkTimer | null): Promise<OverlayState>
    onChange(cb: (o: OverlayState) => void): () => void
  }
  /** Correct the words of the song slide on the big screen. Returns false when it cannot be done here. */
  fixWords(newText: string): Promise<boolean>
  serviceFile: {
    save(serviceId: number): Promise<ServiceSaveResult | null>
    open(): Promise<ServiceOpenResult | null>
    useLook(token: string): Promise<void>
    /** A service file was opened from outside Zamar (double-click). */
    onOpened(cb: (r: ServiceOpenResult) => void): () => void
    /** Files opened before the window was ready. */
    pending(): Promise<ServiceOpenResult[]>
  }
  lost: {
    list(): Promise<LostFile[]>
    /** Choose a folder; Zamar looks through it for the lost files. */
    searchFolder(): Promise<RelinkResult | null>
    /** Choose a new file to use in place of one lost file. */
    replace(lost: LostFile): Promise<LostFile[]>
  }
  /** Songs or pictures changed behind the screens' backs: a word was fixed, lost files came back. */
  onLibraryChanged(cb: () => void): () => void
}
