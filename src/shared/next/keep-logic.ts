// Piece D, "Safety and files": types shared by the main process and the window,
// and the parts that need no computer access so they can be tested.

// ---------------------------------------------------------------- the check on a timer

export interface ServiceTime {
  /** 0 is Sunday, 6 is Saturday. */
  day: number
  /** 24-hour "HH:MM". */
  time: string
}

export interface CheckSchedule {
  on: boolean
  times: ServiceTime[]
  /** The service the check last ran for (see dueCheck), so it runs once for each. */
  lastRun: string
}

export const DEFAULT_SCHEDULE: CheckSchedule = { on: false, times: [{ day: 0, time: '10:00' }], lastRun: '' }
/** How long before the service the check runs. */
export const CHECK_MINUTES_BEFORE = 30
export const MAX_SERVICE_TIMES = 12

const pad = (n: number) => String(n).padStart(2, '0')

/** "9:5" or "09:05" -> "09:05"; anything that is not a time of day -> null. */
export function cleanTime(time: unknown): string | null {
  const m = String(time ?? '')
    .trim()
    .match(/^(\d{1,2}):(\d{1,2})$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h < 24 && min < 60 ? `${pad(h)}:${pad(min)}` : null
}

/** Whatever was saved (or sent by the window) as a tidy schedule: no doubles, in week order. */
export function cleanSchedule(raw: unknown): CheckSchedule {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CheckSchedule>
  const seen = new Set<string>()
  const times: ServiceTime[] = []
  for (const t of Array.isArray(r.times) ? r.times : DEFAULT_SCHEDULE.times) {
    const day = Number(t?.day)
    const time = cleanTime(t?.time)
    if (!Number.isInteger(day) || day < 0 || day > 6 || !time || seen.has(`${day} ${time}`)) continue
    seen.add(`${day} ${time}`)
    times.push({ day, time })
  }
  times.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))
  return { on: !!r.on, times: times.slice(0, MAX_SERVICE_TIMES), lastRun: typeof r.lastRun === 'string' ? r.lastRun : '' }
}

export interface DueCheck {
  /** Names this one service, e.g. "2026-12-27 10:00". */
  key: string
  /** When the service starts, in milliseconds since 1970. */
  serviceAt: number
}

/**
 * The service whose check should run now: one that starts within the next
 * half hour and has not been checked yet. Times are the computer's own clock.
 * A service just after midnight is found from the evening before.
 */
export function dueCheck(s: CheckSchedule, now: Date, minutesBefore = CHECK_MINUTES_BEFORE): DueCheck | null {
  if (!s.on) return null
  let best: DueCheck | null = null
  for (const add of [0, 1]) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add)
    for (const t of s.times) {
      if (t.day !== day.getDay()) continue
      const [h, m] = t.time.split(':').map(Number)
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime()
      const left = start - now.getTime()
      if (left <= 0 || left > minutesBefore * 60_000) continue
      const key = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())} ${t.time}`
      if (key === s.lastRun) continue
      if (!best || start < best.serviceAt) best = { key, serviceAt: start }
    }
  }
  return best
}

// ---------------------------------------------------------------- old videos

/** Files that very often will not play until they are made into an MP4 (the same list the check uses). */
export const OLD_VIDEO_FORMATS = ['wmv', 'avi', 'flv', 'mpg', 'mpeg', 'vob', 'mkv', '3gp', 'asf', 'divx', 'mts', 'm2ts']

export function isOldVideo(file: string): boolean {
  const m = file.toLowerCase().match(/\.([a-z0-9]+)$/)
  return !!m && OLD_VIDEO_FORMATS.includes(m[1])
}

/** What to convert: a video in the list of pictures and videos, one in today's list, or the moving background. */
export type ConvertTarget = { kind: 'media'; mediaId: number } | { kind: 'serviceItem'; serviceItemId: number } | { kind: 'background' }

export const targetKey = (t: ConvertTarget): string => (t.kind === 'media' ? `m${t.mediaId}` : t.kind === 'serviceItem' ? `s${t.serviceItemId}` : 'bg')

/**
 * What ffmpeg is asked to do: H.264 picture and AAC sound in an MP4, which
 * every computer plays. Never larger than 1080p wide, sides kept even (H.264
 * needs that), and the index at the front so it starts at once.
 */
export function convertArgs(input: string, output: string): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    input,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-vf',
    "scale=w='trunc(min(1920,iw)/2)*2':h=-2",
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    '-progress',
    'pipe:1',
    '-nostats',
    output
  ]
}

/** The video's length in seconds from what ffmpeg prints when it opens a file ("Duration: 00:03:25.40"). */
export function durationFrom(text: string): number | null {
  const m = text.match(/Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/)
  if (!m) return null
  const s = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  return s > 0 ? s : null
}

/** How far along (0 to 1) from ffmpeg's progress lines ("out_time_us=12500000"); null when the lines say nothing. */
export function progressFrom(text: string, duration: number | null): number | null {
  if (!duration) return null
  const all = [...text.matchAll(/out_time_(?:us|ms)=(\d+)/g)]
  if (!all.length) return null
  // Both names count in millionths of a second (an old ffmpeg quirk).
  const seconds = Number(all[all.length - 1][1]) / 1_000_000
  return Math.max(0, Math.min(1, seconds / duration))
}

const SOUND_FILES = ['mp3', 'wav', 'wma', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'aiff', 'aif']

/**
 * Does this line of the check get a "Convert to MP4" button? Yes for a video
 * this computer cannot play or shows no picture for; not for sound files.
 * `ext` is how the check names the file's kind, e.g. ".WMV".
 */
export function convertibleLine(key: string, ext: unknown): boolean {
  if (key !== 'check.videoCodec' && key !== 'check.videoNoPicture') return false
  return !SOUND_FILES.includes(String(ext ?? '').replace(/^\./, '').toLowerCase())
}

export interface OldVideo {
  target: ConvertTarget
  name: string
  /** ".WMV" */
  ext: string
  bytes: number
}

export interface ConvertProgress {
  key: string
  /** 0 to 1, or null while the length is not known yet. */
  progress: number | null
}

export type ConvertResult =
  | { ok: true; file: string; bytes: number }
  | { ok: false; reason: 'noTool' | 'missing' | 'busy' | 'space' | 'cancelled' | 'failed'; detail?: string }

/** The progress key while videos are being added (see "keep2:convert:add"). */
export const ADD_KEY = 'add'
/** The progress key of a video being converted while a PowerPoint file is brought in. */
export const IMPORT_KEY = 'import'

export type AddVideosResult =
  | { ok: true; added: number; failed: { name: string; reason: string; detail?: string }[] }
  | { ok: false; reason: 'noTool' | 'busy' | 'cancelled' }

// ---------------------------------------------------------------- backups

export interface DriveInfo {
  /** Where it is, e.g. "E:\\" or "/Volumes/CHURCH". */
  path: string
  /** The name to show, e.g. "CHURCH (E:)". */
  name: string
  freeBytes: number
}

export interface BackupSizes {
  /** Songs, lists and settings. */
  dataBytes: number
  /** Pictures, videos and sound files. */
  mediaBytes: number
  mediaFiles: number
}

export type UsbCopyResult =
  | { ok: true; folder: string; files: number; bytes: number }
  | { ok: false; reason: 'cancelled' | 'space' | 'notWritable' | 'failed'; detail?: string }

export interface UsbProgress {
  done: number
  total: number
}

export type UsbUseResult = { ok: true; file: string; mediaAdded: number } | { ok: false; reason: 'cancelled' | 'broken' | 'newer' }

/** A backup made with "Back up now" (kept apart from the daily ones, which tidy themselves). */
export const MANUAL_PREFIX = 'zamar-manual-'
export const USB_PREFIX = 'zamar-from-usb-'
/** How many "Back up now" copies are kept. */
export const MANUAL_KEEP = 10
/** The folder made on the USB stick. */
export const USB_FOLDER = 'Zamar backups'

/** 2026-12-22-0931 (with seconds when asked: two backups in one minute must not share a name). */
export function timeStamp(d = new Date(), seconds = false): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${seconds ? pad(d.getSeconds()) : ''}`
}

/** Which manual backups to remove so only the newest few stay. */
export function manualToRemove(files: string[], keep = MANUAL_KEEP): string[] {
  return files
    .filter((f) => f.startsWith(MANUAL_PREFIX) && f.endsWith('.db'))
    .sort()
    .reverse()
    .slice(keep)
}

/** The removable drives from what Windows PowerShell printed (JSON of Win32_LogicalDisk rows; one row comes without [ ]). */
export function parseWindowsDrives(json: string): DriveInfo[] {
  let rows: unknown
  try {
    rows = JSON.parse(json.trim() || '[]')
  } catch {
    return []
  }
  const list = Array.isArray(rows) ? rows : [rows]
  const out: DriveInfo[] = []
  for (const r of list as { DeviceID?: unknown; VolumeName?: unknown; FreeSpace?: unknown }[]) {
    if (!r || typeof r.DeviceID !== 'string' || !/^[A-Za-z]:$/.test(r.DeviceID)) continue
    const label = typeof r.VolumeName === 'string' && r.VolumeName.trim() ? r.VolumeName.trim() : ''
    out.push({ path: r.DeviceID + '\\', name: label ? `${label} (${r.DeviceID})` : r.DeviceID, freeBytes: Number(r.FreeSpace) || 0 })
  }
  return out
}

// ---------------------------------------------------------------- bring back one song

export interface BackupSong {
  id: number
  title: string
  author: string
  /** gone: not in Zamar any more. changed: the words or details are different now. */
  state: 'gone' | 'changed'
  /** The first lines of the words, to recognise it by. */
  firstLines: string
}

export interface BackupSongList {
  songs: BackupSong[]
  /** Songs that are the same in the backup as now (not listed). */
  same: number
}

export type SongRestoreResult = { ok: true; how: 'added' | 'replaced'; id: number; title: string } | { ok: false; reason: 'missing' | 'broken' | 'gone' }

/** The song's details that count when deciding whether it has changed since the backup. */
export const SONG_FIELDS = ['title', 'author', 'copyright', 'ccli', 'tags', 'lyrics', 'arrangement', 'lines_per_slide', 'lyrics2', 'song_key', 'transpose'] as const

export function firstLinesOf(lyrics: string, lines = 2): string {
  return lyrics
    .split(/\r?\n/)
    .map((l) => l.replace(/\[[^\]]*\]/g, '').trim())
    .filter((l) => l && !/^(verse|chorus|bridge|pre-?chorus|intro|outro|ending|tag|v|c|b)\s*\d*:?$/i.test(l))
    .slice(0, lines)
    .join(' / ')
}
