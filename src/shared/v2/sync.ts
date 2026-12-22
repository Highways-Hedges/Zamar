// Version 2 "sync" feature: share songs and lists between church computers
// through a shared folder (Dropbox, OneDrive, Google Drive, iCloud Drive or a
// network share). Shapes and the plain rules; no Electron here.
//
// On disk, under <chosen folder>/Zamar Shared/:
//   manifest.json                 { app: 'Zamar', format: 1 }
//   songs/<uuid>.json             one song (or a note that it was deleted)
//   services/<uuid>.json          one list, its items pointing at songs/media by uuid
//   media/<uuid>.json             a picture/video/sound used by a shared list
//   presentations/<uuid>.json     a slide show used by a shared list
//   files/<hash>.<ext>            the media and slide-picture files themselves
// Each record carries when it changed and which computer changed it; the newest
// wins, and a song's losing words are kept in its history.

import type { ParsedRef } from '../reference'
import type { ItemFx } from '../next/edit-fx'

export const SHARE_FORMAT = 1
export const SHARE_DIR = 'Zamar Shared'
/** Largest record file Zamar will read. */
export const MAX_RECORD_BYTES = 4 * 1024 * 1024
/** Largest media file Zamar will copy. */
export const MAX_FILE_BYTES = 1024 * 1024 * 1024

export type ShareKind = 'song' | 'service' | 'media' | 'presentation'
export const SHARE_KINDS: ShareKind[] = ['media', 'presentation', 'song', 'service']
export const KIND_DIR: Record<ShareKind, string> = { song: 'songs', service: 'services', media: 'media', presentation: 'presentations' }

interface RecordBase {
  kind: ShareKind
  uuid: string
  /** When it last changed: "YYYY-MM-DD HH:MM:SS(.fff)" in UTC, as SQLite writes it. */
  updatedAt: string
  /** Which computer changed it last (its random id). */
  by: string
  /** That computer's name, for "last change from …". */
  byName?: string
  /** Deleted at updatedAt. */
  deleted?: boolean
}

export interface SharedSong extends RecordBase {
  kind: 'song'
  title: string
  author: string
  copyright: string
  ccli: string
  tags: string
  lyrics: string
  arrangement: string
  linesPerSlide: number
  /** Version 2 songs (optional: files from before them lack these). Second-language words. */
  lyrics2?: string
  /** The key the chords are written in. */
  songKey?: string
  /** Semitones to move the chords. */
  transpose?: number
  /** The capo fret for the guitarist (0: none). Left out by a Zamar from before it. */
  capo?: number
  /** The song's own word effects (null: none). Left out by a Zamar from before these travelled; then each computer keeps its own. */
  fx?: ItemFx | null
}

export type SharedItemRef =
  | { kind: 'song'; song: string }
  | { kind: 'bible'; bibleId: string; ref: ParsedRef; parallelBibleId?: string; fx?: ItemFx }
  | { kind: 'media'; media: string }
  | { kind: 'presentation'; presentation: string }
  /** A typed slide or announcement: self-contained, so it travels whole. */
  | { kind: 'text'; title: string; slides: string[]; fx?: ItemFx }

export interface SharedService extends RecordBase {
  kind: 'service'
  name: string
  date: string
  items: { title: string; ref: SharedItemRef }[]
}

export interface SharedMedia extends RecordBase {
  kind: 'media'
  file: string
  size: number
  mediaKind: 'image' | 'video' | 'audio'
  name: string
  source: string
  licence: string
  credit: string
  sourceUrl: string
  freeToUse: boolean
  dim: number
  loop: boolean
  sound: boolean
  showCredit: boolean
}

export interface SharedPresentation extends RecordBase {
  kind: 'presentation'
  title: string
  source: string
  mode: 'words' | 'pictures'
  slides: { label: string; text?: string; file?: string }[]
  notes: string[]
  /** Sizes of the slide picture files, by file name. */
  sizes: Record<string, number>
  /** The slide show's own word effects (null: none), as for a song. */
  fx?: ItemFx | null
}

export type SharedRecord = SharedSong | SharedService | SharedMedia | SharedPresentation

// ---------------------------------------------------------------- status

export type ShareState = 'off' | 'ok' | 'working' | 'paused' | 'error'

export interface ShareStatus {
  on: boolean
  folder: string | null
  state: ShareState
  /** What is wrong or waiting, as a word key ending (e.g. 'missing', 'newer'). */
  note: '' | 'missing' | 'newer' | 'readonly' | 'waitingLive'
  /** Last time a round finished without trouble (ms since 1970), or 0. */
  lastShared: number
  counts: { songs: number; services: number; media: number }
  /** Changes brought in by the last round that changed anything. */
  received: number
  /** Files that could not be read (half-copied, damaged or from a newer Zamar). */
  problems: string[]
  computerName: string
}

/** What the main window may ask of this feature (window.zamar.v2.sync). */
export interface SyncApi {
  status(): Promise<ShareStatus>
  /** Choose the shared folder (a folder picker). Returns the status. */
  choose(): Promise<ShareStatus>
  /** Stop sharing (nothing is deleted anywhere). */
  turnOff(): Promise<ShareStatus>
  /** Share now instead of waiting. */
  now(): Promise<ShareStatus>
  onStatus(cb: (s: ShareStatus) => void): () => void
  /** Songs or lists changed because of another computer: reload them. */
  onChanged(cb: () => void): () => void
}

// ---------------------------------------------------------------- times and winners

/** SQLite's "YYYY-MM-DD HH:MM:SS(.fff)" (UTC) as milliseconds; NaN when not a time. */
export function timeMs(s: string | null | undefined): number {
  const m = (s ?? '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z?$/)
  if (!m) return NaN
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], m[7] ? +m[7].padEnd(3, '0') : 0)
}

export interface Version {
  updatedAt: string
  by: string
  deleted?: boolean
}

/** Positive when a is newer than b; ties broken by computer id so every computer picks the same winner. */
export function compareVersions(a: Version, b: Version): number {
  const d = timeMs(a.updatedAt) - timeMs(b.updatedAt)
  if (d) return d
  if (a.by !== b.by) return a.by > b.by ? 1 : -1
  // Same time, same computer: a deletion beats an edit.
  return (a.deleted ? 1 : 0) - (b.deleted ? 1 : 0)
}

export type Decision = 'push' | 'pull' | 'none'

/**
 * What to do with one record. local: this computer's version (deleted when a
 * deletion is remembered); remote: the shared folder's.
 */
export function decide(local: Version | null, remote: Version | null): Decision {
  if (!local && !remote) return 'none'
  if (!remote) return 'push'
  if (!local) return remote.deleted ? 'none' : 'pull'
  const c = compareVersions(local, remote)
  if (c > 0) return 'push'
  if (c < 0) return local.deleted && remote.deleted ? 'none' : 'pull'
  return 'none'
}

// ---------------------------------------------------------------- files

const UUID = /^[0-9a-f]{32}$/

/**
 * Which record a file in a kind's folder holds. "<uuid>.json" is the record itself;
 * other names starting with the uuid are copies made by a cloud folder when two
 * computers changed it at once ("… (Bob's conflicted copy …).json", "…-DESKTOP-1.json",
 * "… (1).json", "….sync-conflict-….json"). Temporary files are ignored.
 */
export function recordFile(name: string): { uuid: string; copy: boolean } | null {
  if (name.startsWith('.') || name.startsWith('~')) return null
  const m = name.match(/^([0-9a-f]{32})(.*)\.json$/i)
  if (!m) return null
  return { uuid: m[1].toLowerCase(), copy: m[2] !== '' }
}

/** A shared media file name: the first 32 hex digits of its SHA-256, then its extension. */
export function validFileName(name: unknown): name is string {
  return typeof name === 'string' && /^[0-9a-f]{32}\.[a-z0-9]{1,8}$/.test(name)
}

const isStr = (v: unknown, max = 200_000): v is string => typeof v === 'string' && v.length <= max
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** Own effects are tidied (cleanItemFx) when they are brought in; here only their shape and size are checked. */
const fxOk = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 40_000)

function validRef(r: unknown): r is SharedItemRef {
  if (!r || typeof r !== 'object') return false
  const x = r as Record<string, unknown>
  switch (x.kind) {
    case 'song':
      return isStr(x.song) && UUID.test(x.song)
    case 'media':
      return isStr(x.media) && UUID.test(x.media)
    case 'presentation':
      return isStr(x.presentation) && UUID.test(x.presentation)
    case 'text':
      return isStr(x.title, 200) && Array.isArray(x.slides) && x.slides.length > 0 && x.slides.length <= 50 && x.slides.every((t) => isStr(t, 2000)) && fxOk(x.fx)
    case 'bible': {
      const ref = x.ref as Record<string, unknown> | undefined
      return isStr(x.bibleId, 200) && !!ref && isStr(ref.book, 10) && isNum(ref.chapter) && fxOk(x.fx)
    }
    default:
      return false
  }
}

/** Check a record read from the shared folder. Never trust a file: anything odd is refused. */
export function validateRecord(kind: ShareKind, uuid: string, v: unknown): SharedRecord | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  if (r.kind !== kind || r.uuid !== uuid || !UUID.test(uuid)) return null
  if (!isStr(r.updatedAt, 40) || Number.isNaN(timeMs(r.updatedAt)) || !isStr(r.by, 100) || !r.by) return null
  if (r.byName !== undefined && !isStr(r.byName, 200)) return null
  if (r.deleted === true) return { kind, uuid, updatedAt: r.updatedAt, by: r.by, byName: r.byName as string | undefined, deleted: true } as SharedRecord
  switch (kind) {
    case 'song':
      if (![r.title, r.author, r.copyright, r.ccli, r.tags, r.arrangement].every((x) => isStr(x, 2000)) || !isStr(r.lyrics, 500_000) || !isNum(r.linesPerSlide)) return null
      if ((r.lyrics2 !== undefined && !isStr(r.lyrics2, 500_000)) || (r.songKey !== undefined && !isStr(r.songKey, 10)) || (r.transpose !== undefined && !isNum(r.transpose))) return null
      if (!fxOk(r.fx) || (r.capo !== undefined && !isNum(r.capo))) return null
      return r as unknown as SharedSong
    case 'service':
      if (!isStr(r.name, 500) || !isStr(r.date, 40) || !Array.isArray(r.items) || r.items.length > 2000) return null
      if (!r.items.every((i) => i && typeof i === 'object' && isStr((i as { title?: unknown }).title, 1000) && validRef((i as { ref?: unknown }).ref))) return null
      return r as unknown as SharedService
    case 'media':
      if (!validFileName(r.file) || !isNum(r.size) || r.size < 0 || r.size > MAX_FILE_BYTES) return null
      if (!['image', 'video', 'audio'].includes(r.mediaKind as string) || !isStr(r.name, 1000)) return null
      if (![r.source, r.licence, r.credit, r.sourceUrl].every((x) => isStr(x, 4000)) || !isNum(r.dim)) return null
      return r as unknown as SharedMedia
    case 'presentation': {
      if (!isStr(r.title, 1000) || !isStr(r.source, 1000) || (r.mode !== 'words' && r.mode !== 'pictures')) return null
      if (!Array.isArray(r.slides) || r.slides.length > 5000 || !Array.isArray(r.notes)) return null
      const slidesOk = r.slides.every(
        (s) => s && typeof s === 'object' && isStr((s as { label?: unknown }).label, 500) && ((s as { file?: unknown }).file === undefined || validFileName((s as { file?: unknown }).file))
      )
      if (!slidesOk || !r.sizes || typeof r.sizes !== 'object' || !fxOk(r.fx)) return null
      return r as unknown as SharedPresentation
    }
  }
  return null
}
