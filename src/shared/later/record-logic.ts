// Recording and streaming from inside Zamar: the shapes both sides share and
// every decision that needs no computer access, so it can be tested.

// ---------------------------------------------------------------- settings

/** What goes into the video: the big screen as it is, or a camera with the words along the bottom. */
export type RecordSource = 'slides' | 'camera'
export type RecordQuality = '720p' | '1080p'
export type StreamService = 'youtube' | 'facebook' | 'custom'

/** The sound: none, the computer's usual input, or one chosen input (its device id). */
export const SOUND_NONE = 'none'
export const SOUND_DEFAULT = 'default'

export interface RecordSettings {
  source: RecordSource
  /** The camera's device id, and its name for finding it again when the id changes. */
  cameraId: string
  cameraLabel: string
  /** SOUND_NONE, SOUND_DEFAULT or a device id. */
  soundId: string
  soundLabel: string
  quality: RecordQuality
  /** Where videos are saved; '' means the computer's Videos folder / Zamar Recordings. */
  folder: string
  service: StreamService
  /** Only for 'custom': the server address. */
  customUrl: string
}

export const DEFAULT_RECORD: RecordSettings = {
  source: 'slides',
  cameraId: '',
  cameraLabel: '',
  soundId: SOUND_DEFAULT,
  soundLabel: '',
  quality: '720p',
  folder: '',
  service: 'youtube',
  customUrl: ''
}

/** Settings as stored may be old, partial or hand-edited: keep only what makes sense. */
export function cleanRecordSettings(raw: unknown): RecordSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof RecordSettings, unknown>>
  const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '')
  return {
    source: r.source === 'camera' ? 'camera' : 'slides',
    cameraId: str(r.cameraId),
    cameraLabel: str(r.cameraLabel, 200),
    soundId: typeof r.soundId === 'string' && r.soundId ? r.soundId.slice(0, 500) : SOUND_DEFAULT,
    soundLabel: str(r.soundLabel, 200),
    quality: r.quality === '1080p' ? '1080p' : '720p',
    folder: str(r.folder, 1000),
    service: r.service === 'facebook' || r.service === 'custom' ? r.service : 'youtube',
    customUrl: str(r.customUrl, 1000).trim()
  }
}

export interface VideoSize {
  width: number
  height: number
  fps: number
}

export function videoSize(q: RecordQuality): VideoSize {
  return q === '1080p' ? { width: 1920, height: 1080, fps: 30 } : { width: 1280, height: 720, fps: 30 }
}

/**
 * Bits per second. The file gets more than the internet: it is kept, and the
 * internet upload at a small church is often the weak link. The stream numbers
 * sit inside YouTube's and Facebook's recommendations for 30 frames a second.
 */
export function bitrates(q: RecordQuality, target: 'file' | 'stream'): { video: number; audio: number } {
  if (target === 'file') return q === '1080p' ? { video: 8_000_000, audio: 160_000 } : { video: 5_000_000, audio: 160_000 }
  return q === '1080p' ? { video: 4_500_000, audio: 128_000 } : { video: 2_500_000, audio: 128_000 }
}

// ---------------------------------------------------------------- file names

const two = (n: number) => String(n).padStart(2, '0')

/** "Zamar 2026-12-27 10-30.mp4"; a second file the same minute gets " (2)", and so on. */
export function recordingName(when: Date, ext: string, taken: (name: string) => boolean = () => false): string {
  const base = `Zamar ${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())} ${two(when.getHours())}-${two(when.getMinutes())}`
  const dot = ext.replace(/^\.?/, '.')
  let name = base + dot
  for (let n = 2; taken(name) && n < 1000; n++) name = `${base} (${n})${dot}`
  return name
}

// ---------------------------------------------------------------- video formats

/**
 * For the saved file: MP4 with H.264 plays everywhere (phones, Windows, Macs,
 * editing programs, YouTube upload). AAC sound is best; Opus inside MP4 still
 * plays in VLC, browsers and recent Windows and macOS. WebM is the last resort.
 */
export const FILE_TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1,opus',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm'
]

/**
 * For the stream: H.264 inside Matroska lets ffmpeg pass the picture on
 * untouched (no second encode); otherwise ffmpeg turns VP8/VP9 into H.264.
 */
export const STREAM_TYPES = ['video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']

/** The first type in `wanted` the recorder says it can make, or null. */
export function pickMime(wanted: string[], supported: (type: string) => boolean): string | null {
  for (const t of wanted) {
    try {
      if (supported(t)) return t
    } catch {
      // a type the browser cannot even parse
    }
  }
  return null
}

/** Without sound the recorder must be asked for a type without the sound codec. */
export function withoutSound(mime: string): string {
  const m = /^([^;]+);\s*codecs=(.*)$/.exec(mime)
  if (!m) return mime
  const video = m[2].split(',').map((c) => c.trim().replace(/"/g, '')).filter((c) => !/^(opus|mp4a|aac|vorbis|pcm)/i.test(c))
  return video.length ? `${m[1]};codecs=${video.join(',')}` : m[1]
}

export function extensionFor(mime: string): 'mp4' | 'webm' | 'mkv' {
  if (mime.startsWith('video/mp4')) return 'mp4'
  if (mime.startsWith('video/x-matroska')) return 'mkv'
  return 'webm'
}

/** Does the picture inside this type already use H.264? */
export function isH264(mime: string): boolean {
  return /avc1|h264/i.test(mime)
}

// ---------------------------------------------------------------- streaming addresses

export const SERVICE_URLS: Record<Exclude<StreamService, 'custom'>, string> = {
  // RTMPS (encrypted) on both: Facebook accepts nothing else, YouTube supports it.
  youtube: 'rtmps://a.rtmps.youtube.com:443/live2',
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp'
}

/** A server address is rtmp:// or rtmps:// with a host. */
export function validStreamUrl(url: string): boolean {
  const u = url.trim()
  if (!/^rtmps?:\/\/[^\s/]+/i.test(u) || /\s/.test(u)) return false
  try {
    const parsed = new URL(u.replace(/^rtmps?:/i, 'http:'))
    return !!parsed.hostname
  } catch {
    return false
  }
}

/** A stream key is a run of letters, digits and a few signs, with no spaces. */
export function cleanStreamKey(key: string): string {
  return key.trim().replace(/^\/+/, '')
}

export function validStreamKey(key: string): boolean {
  return /^[A-Za-z0-9\-_.?=&%:]{4,300}$/.test(cleanStreamKey(key))
}

/** Never show a whole saved key: only its last 4 signs. */
export function maskKey(key: string): string {
  const k = cleanStreamKey(key)
  if (!k) return ''
  return '••••••••' + (k.length > 8 ? k.slice(-4) : '')
}

/** The full address ffmpeg sends to, or null when something is missing or wrong. */
export function streamTarget(service: StreamService, customUrl: string, key: string): string | null {
  const k = cleanStreamKey(key)
  if (!validStreamKey(k)) return null
  const base = service === 'custom' ? customUrl.trim() : SERVICE_URLS[service]
  if (!validStreamUrl(base)) return null
  return base.replace(/\/+$/, '') + '/' + k
}

/** For messages and logs: the address with the key hidden. */
export function hideKeyIn(text: string, key: string): string {
  const k = cleanStreamKey(key)
  return k ? text.split(k).join(maskKey(k)) : text
}

// ---------------------------------------------------------------- ffmpeg

export interface FfmpegPlan {
  /** The full rtmp(s):// address, key included. */
  target: string
  /** The type the recorder makes; decides whether the picture can be passed on as it is. */
  mime: string
  /** False when "no sound" was chosen: a silent track is added, as YouTube and Facebook want sound. */
  sound: boolean
  quality: RecordQuality
}

/**
 * ffmpeg reads what the recorder makes from its input and sends it to the server.
 * H.264 is passed on untouched (the recorder already puts a key picture every
 * 2 seconds); anything else is turned into H.264 quickly. Sound always becomes
 * AAC, which RTMP needs.
 */
export function ffmpegArgs(plan: FfmpegPlan): string[] {
  const { fps } = videoSize(plan.quality)
  const rate = bitrates(plan.quality, 'stream')
  const args = ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-fflags', '+genpts', '-thread_queue_size', '512', '-i', 'pipe:0']
  if (!plan.sound) args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000')
  args.push('-map', '0:v:0', '-map', plan.sound ? '0:a:0' : '1:a:0')
  if (isH264(plan.mime)) args.push('-c:v', 'copy')
  else {
    const k = Math.round(rate.video / 1000)
    args.push(
      '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p',
      '-r', String(fps), '-g', String(fps * 2), '-keyint_min', String(fps * 2), '-sc_threshold', '0',
      '-b:v', `${k}k`, '-maxrate', `${k}k`, '-bufsize', `${k * 2}k`
    )
  }
  args.push('-c:a', 'aac', '-b:a', `${Math.round(rate.audio / 1000)}k`, '-ar', '48000', '-ac', '2')
  if (!plan.sound) args.push('-shortest')
  args.push('-f', 'flv', '-flvflags', 'no_duration_filesize', plan.target)
  return args
}

/** Seconds to wait before trying again after the connection dropped: 2, 4, 8, 16, then every 30. */
export function reconnectDelay(attempt: number): number {
  if (attempt < 1) return 0
  return Math.min(30, 2 ** attempt)
}

/** After this many tries in a row, the message also says to check the internet and the key. */
export const TRIES_BEFORE_ADVICE = 3

// ---------------------------------------------------------------- the streaming tool (ffmpeg)

export interface ToolBuild {
  url: string
  /** The size of the download, in bytes. */
  size: number
  /** sha256 of the download, checked before it is used. */
  sha256: string
  /** The download is gzipped. */
  gzip: boolean
}

/**
 * Static ffmpeg 7.0 builds from the ffmpeg-static project's GitHub release b6.1.1
 * (https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1), the same
 * files the ffmpeg-static npm package installs. They come from the usual
 * places: John Van Sickle's builds for Linux, Gyan's for Windows,
 * evermeet / osxexperts for macOS. The project publishes no checksums, so the
 * sizes and sha256 below were measured from the downloads when this was written
 * (2026-12-21); a file that does not match is thrown away.
 */
const RELEASE = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/'
export const TOOL_BUILDS: Record<string, ToolBuild> = {
  'win32-x64': { url: RELEASE + 'ffmpeg-win32-x64.gz', size: 29581307, sha256: '8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77', gzip: true },
  'darwin-x64': { url: RELEASE + 'ffmpeg-darwin-x64.gz', size: 25296431, sha256: '929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106', gzip: true },
  'darwin-arm64': { url: RELEASE + 'ffmpeg-darwin-arm64.gz', size: 19246198, sha256: '8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa', gzip: true },
  'linux-x64': { url: RELEASE + 'ffmpeg-linux-x64.gz', size: 29354986, sha256: 'bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa', gzip: true },
  'linux-arm64': { url: RELEASE + 'ffmpeg-linux-arm64.gz', size: 25568691, sha256: '754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0', gzip: true }
}

/** The build for this computer. Windows on ARM runs the x64 build (Windows translates it). */
export function toolBuild(platform: string, arch: string): ToolBuild | null {
  if (platform === 'win32' && arch === 'arm64') return TOOL_BUILDS['win32-x64']
  return TOOL_BUILDS[`${platform}-${arch}`] ?? null
}

export function toolFileName(platform: string): string {
  return platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
}

// ---------------------------------------------------------------- disk space

export type DiskLevel = 'ok' | 'low' | 'critical'

/** Below this, recording does not start (and stops by itself, keeping the file). */
export const DISK_STOP_BYTES = 300 * 1024 * 1024
/** Warn when less than this much recording time is left. */
export const DISK_WARN_SECONDS = 30 * 60

/** How much recording time the free space holds at this rate (bits per second). */
export function secondsLeft(freeBytes: number, bitsPerSecond: number): number {
  const usable = Math.max(0, freeBytes - DISK_STOP_BYTES)
  return bitsPerSecond > 0 ? usable / (bitsPerSecond / 8) : Infinity
}

/** 'critical' = not enough to go on; 'low' = under half an hour left. */
export function diskLevel(freeBytes: number | null, bitsPerSecond: number): DiskLevel {
  if (freeBytes === null) return 'ok'
  if (freeBytes < DISK_STOP_BYTES) return 'critical'
  return secondsLeft(freeBytes, bitsPerSecond) < DISK_WARN_SECONDS ? 'low' : 'ok'
}

/** 1536 -> "1.5 KB"; 3_500_000_000 -> "3.3 GB". */
export function sizeText(bytes: number): string {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB']
  let n = Math.max(0, bytes)
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return i === 0 ? `${Math.round(n)} ${units[0]}` : `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`
}

/** 75 -> "1:15", 3723 -> "1:02:03". */
export function elapsedText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

/** "about 2 hours" style estimate in minutes, for the space-left note. */
export function minutesLeft(freeBytes: number, bitsPerSecond: number): number {
  return Math.floor(secondsLeft(freeBytes, bitsPerSecond) / 60)
}

// ---------------------------------------------------------------- what the screens are told

export type StreamState = 'off' | 'starting' | 'live' | 'reconnecting'

export interface RecordStatus {
  recording: {
    startedAt: number
    file: string
    bytes: number
    disk: DiskLevel
    /** Minutes of space left, when known. */
    minutesLeft: number | null
  } | null
  stream: {
    state: StreamState
    startedAt: number
    /** Tries in a row that failed. */
    tries: number
    /** Why the last try failed, with the key hidden. */
    error: string
  } | null
  /** Is everything needed for going online in place (tool downloaded, key saved)? */
  streamReady: boolean
  /** A message about the last thing that went wrong, or ''. */
  problem: string
  /** Where it goes online, for the button's words. */
  service: StreamService
  /** The recordings folder, for "the video is saved in …". */
  folder: string
}

export interface ToolStatus {
  /** The streaming tool is on this computer. */
  ready: boolean
  /** There is a build for this computer. */
  available: boolean
  /** 0 to 1 while downloading, else null. */
  progress: number | null
  error: string
  /** The download's size in bytes, for the button. */
  size: number
}

export interface StreamKeyStatus {
  hasKey: boolean
  /** e.g. "••••••••abcd". */
  masked: string
}

/** What the settings screen needs in one go. */
export interface RecordSetup {
  settings: RecordSettings
  /** The folder videos go to (the default filled in). */
  folder: string
  key: StreamKeyStatus
  tool: ToolStatus
  /** Free space in the folder's drive, when known. */
  freeBytes: number | null
}

/** Messages from the main process to the hidden recorder page. */
export interface RecorderJob {
  source: RecordSource
  width: number
  height: number
  fps: number
  cameraId: string
  cameraLabel: string
  soundId: string
  soundLabel: string
  /** Where the slides picture comes from (a media source id for the hidden copy of the big screen). */
  slidesSourceId: string
}

export interface RecorderStart {
  target: 'file' | 'stream'
  mimeTypes: string[]
  videoBits: number
  audioBits: number
}
