// The "system" leftovers of version 1: changing keyboard shortcuts, moving the
// Zamar folder, restoring a backup, the quiet "new version" note and the tour.
// Types shared by the main process and the window, and logic that needs no
// computer access so it can be tested.

import type { ShortcutChanges } from './shortcuts'

// ---------------------------------------------------------------- new version note

export const RELEASES_API = 'https://api.github.com/repos/Highways-Hedges/Zamar/releases/latest'
export const RELEASES_PAGE = 'https://github.com/Highways-Hedges/Zamar/releases'
const DAY = 24 * 60 * 60 * 1000

export interface UpdateSettings {
  /** Look for a new version at all. */
  on: boolean
  /** When it last asked GitHub, in milliseconds since 1970; 0 for never. */
  lastCheck: number
  /** The version the person closed the note for, so it stays closed. */
  dismissed: string
  /** The newest version found last time, so the note survives a restart without asking again. */
  latest: NewVersion | null
}

export const DEFAULT_UPDATE_SETTINGS: UpdateSettings = { on: true, lastCheck: 0, dismissed: '', latest: null }

export interface NewVersion {
  version: string
  /** The release page to open in the web browser. Zamar never downloads by itself. */
  url: string
}

export interface UpdateStatus {
  on: boolean
  current: string
  /** A newer version that has not been closed, or null. */
  available: NewVersion | null
}

/** Numbers of a version like "v1.2.3" or "1.2.3-beta.1"; null when it is not one. */
export function parseVersion(v: string): { nums: [number, number, number]; pre: string[] } | null {
  const m = String(v ?? '')
    .trim()
    .match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/)
  if (!m) return null
  return { nums: [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)], pre: m[4] ? m[4].split('.') : [] }
}

/** Below 0 when a is older than b, 0 when the same, above 0 when newer (semantic versioning). */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return 0
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i]
  // 1.2.0-beta comes before 1.2.0.
  if (!x.pre.length || !y.pre.length) return (x.pre.length ? -1 : 0) - (y.pre.length ? -1 : 0)
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i]
    const q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    const pn = /^\d+$/.test(p)
    const qn = /^\d+$/.test(q)
    if (pn && qn && Number(p) !== Number(q)) return Number(p) - Number(q)
    if (pn !== qn) return pn ? -1 : 1
    if (p !== q) return p < q ? -1 : 1
  }
  return 0
}

/** Ask GitHub now? At most once a day, only when on, online, and nothing is on the big screen. */
export function shouldCheckNow(s: Pick<UpdateSettings, 'on' | 'lastCheck'>, now: number, online: boolean, screenBusy: boolean): boolean {
  if (!s.on || !online || screenBusy) return false
  // A clock set backwards counts as "long ago".
  if (s.lastCheck > now) return true
  return now - s.lastCheck >= DAY
}

/** The newer version from GitHub's answer, or null for an older one, a pre-release or a strange answer. */
export function newerRelease(answer: unknown, current: string): NewVersion | null {
  if (!answer || typeof answer !== 'object') return null
  const a = answer as { tag_name?: unknown; html_url?: unknown; prerelease?: unknown; draft?: unknown }
  if (a.prerelease || a.draft || typeof a.tag_name !== 'string') return null
  const v = parseVersion(a.tag_name)
  if (!v || v.pre.length) return null
  const version = v.nums.join('.')
  if (compareVersions(version, current) <= 0) return null
  // Only ever open Zamar's own release pages.
  const url = typeof a.html_url === 'string' && a.html_url.startsWith(RELEASES_PAGE + '/') ? a.html_url : RELEASES_PAGE
  return { version, url }
}

/** The note to show: a newer version that was not closed and is still newer than this one. */
export function availableUpdate(s: UpdateSettings, current: string): NewVersion | null {
  if (!s.on || !s.latest) return null
  if (compareVersions(s.latest.version, current) <= 0) return null
  if (s.dismissed && compareVersions(s.latest.version, s.dismissed) <= 0) return null
  return s.latest
}

// ---------------------------------------------------------------- folder and backups

export interface BackupInfo {
  /** The file name inside the backups folder. */
  file: string
  /** When it was taken, in milliseconds since 1970. */
  takenAt: number
  /** daily, before an update, or the safety copy made before a restore. */
  kind: 'daily' | 'update' | 'restore' | 'other'
  songs: number
  services: number
  bytes: number
}

export interface LibraryInfo {
  root: string
  /** After a move: the old folder, still there until the person removes it. */
  movedFrom: string | null
  /** After a restore: which backup came back, or that it could not. */
  restored: { ok: boolean; file: string } | null
}

export type MoveResult =
  | { ok: true; to: string }
  | { ok: false; reason: 'cancelled' | 'showing' | 'inside' | 'notEmpty' | 'space' | 'copy' | 'verify'; detail?: string }

export type RestoreResult = { ok: true } | { ok: false; reason: 'showing' | 'missing' | 'broken' }

export interface MoveProgress {
  done: number
  total: number
  step: 'copy' | 'verify'
}

// ---------------------------------------------------------------- the window's door

export interface SystemApi {
  shortcuts: {
    get(): Promise<ShortcutChanges>
    set(changes: ShortcutChanges): Promise<ShortcutChanges>
    onChange(cb: (c: ShortcutChanges) => void): () => void
  }
  library: {
    info(): Promise<LibraryInfo>
    /** Choose a folder, copy everything there, check it, switch and restart. */
    move(): Promise<MoveResult>
    onProgress(cb: (p: MoveProgress) => void): () => void
    /** Put the old folder in the recycle bin after a move. */
    removeOld(): Promise<boolean>
    /** Close the note shown after a move or restore. */
    forgetNote(): Promise<void>
  }
  backups: {
    list(): Promise<BackupInfo[]>
    restore(file: string): Promise<RestoreResult>
  }
  updates: {
    get(): Promise<UpdateStatus>
    setOn(on: boolean): Promise<UpdateStatus>
    dismiss(): Promise<UpdateStatus>
    open(): Promise<void>
    onChange(cb: (s: UpdateStatus) => void): () => void
  }
}
