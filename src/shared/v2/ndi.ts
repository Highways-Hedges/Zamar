// Version 2 "ndi" feature: shapes and plain logic shared by the main process,
// the windows and the tests. No Electron here.
//
// Two things live in this feature:
// 1. NDI out: the big screen (and a words-only, see-through copy) sent as NDI
//    sources on the church network, for video switchers, vMix, OBS and so on.
// 2. A live camera behind the words on the big screen.
// NDI in is deliberately not built: NDI Tools' free "Webcam Input" turns any NDI
// source into a camera, which part 2 then uses.

// ---- settings

/** The two NDI sources Zamar can send. */
export type NdiSourceId = 'slides' | 'words'

export const NDI_SOURCES: NdiSourceId[] = ['slides', 'words']

/** The names receivers see (vMix, OBS, NDI Studio Monitor…). NDI adds the computer's name in front. */
export const NDI_SOURCE_NAMES: Record<NdiSourceId, string> = { slides: 'Zamar – Slides', words: 'Zamar – Words' }

export interface NdiOutSettings {
  slides: boolean
  words: boolean
}

export const DEFAULT_NDI_OUT: NdiOutSettings = { slides: false, words: false }

export function cleanNdiOut(v: unknown): NdiOutSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<NdiOutSettings>
  return { slides: o.slides === true, words: o.words === true }
}

/** A camera behind the words on the big screen. */
export interface CameraSettings {
  /** Shown now. */
  on: boolean
  /** The camera's id as the windows see it; empty when none was chosen. */
  deviceId: string
  /** The camera's name, used to find it again if its id changes (e.g. plugged into another port). */
  label: string
  /** How much the picture is darkened behind the words, 0 to 80. */
  dim: number
}

export const DEFAULT_CAMERA: CameraSettings = { on: false, deviceId: '', label: '', dim: 35 }

export function cleanCamera(v: unknown): CameraSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<CameraSettings>
  const deviceId = typeof o.deviceId === 'string' ? o.deviceId.slice(0, 512) : ''
  const dim = Math.round(Number(o.dim))
  return {
    on: o.on === true && !!deviceId,
    deviceId,
    label: typeof o.label === 'string' ? o.label.slice(0, 200) : '',
    dim: Number.isFinite(dim) ? Math.max(0, Math.min(80, dim)) : DEFAULT_CAMERA.dim
  }
}

/** Added to the big screen's frame while the camera is on. */
export interface CameraFrame {
  deviceId: string
  label: string
  dim: number
}

export function cameraFrame(c: CameraSettings): CameraFrame | null {
  return c.on && c.deviceId ? { deviceId: c.deviceId, label: c.label, dim: c.dim } : null
}

/** What the big screen reports about the camera: showing it, or it could not be opened. */
export type CameraState = 'off' | 'ok' | 'failed'

// ---- status

export type NdiRuntime = 'unknown' | 'found' | 'missing' | 'failed'

export interface NdiSourceStatus {
  on: boolean
  /** Frames are going out. */
  sending: boolean
  /** Receivers taking this source now, or -1 when not known. */
  receivers: number
}

export interface NdiStatus {
  out: NdiOutSettings
  /** Is NDI (the free NDI Tools or NDI Runtime) on this computer? */
  runtime: NdiRuntime
  /** The NDI version, once it has been loaded. */
  version: string
  /** Why NDI could not start, for support. */
  error: string
  sources: Record<NdiSourceId, NdiSourceStatus>
  camera: CameraSettings
  cameraState: CameraState
}

/** Where to get NDI for free (NDI Tools includes the runtime Zamar needs). */
export const NDI_DOWNLOAD_URL = 'https://ndi.video/tools/'

// ---- finding the NDI runtime

export interface FindEnv {
  platform: string
  arch: string
  env: Record<string, string | undefined>
  exists(path: string): boolean
}

const join = (platform: string, dir: string, file: string) => {
  const sep = platform === 'win32' ? '\\' : '/'
  return dir.endsWith('/') || dir.endsWith('\\') ? dir + file : dir + sep + file
}

/** Every place the NDI runtime library may be, best first (as the NDI SDK and OBS's NDI plugin look). */
export function ndiLibraryCandidates(f: Omit<FindEnv, 'exists'>): string[] {
  const out: string[] = []
  const override = f.env.ZAMAR_NDI_LIB
  if (override) out.push(override)
  const envDirs = ['NDI_RUNTIME_DIR_V6', 'NDI_RUNTIME_DIR_V5'].map((k) => f.env[k]).filter((d): d is string => !!d)
  if (f.platform === 'win32') {
    const files = f.arch === 'arm64' ? ['Processing.NDI.Lib.arm64.dll'] : f.arch === 'ia32' ? ['Processing.NDI.Lib.x86.dll'] : ['Processing.NDI.Lib.x64.dll']
    const pf = f.env.ProgramFiles || 'C:\\Program Files'
    const dirs = [...envDirs, `${pf}\\NDI\\NDI 6 Runtime\\v6`, `${pf}\\NDI\\NDI 6 Tools\\Runtime`, `${pf}\\NDI\\NDI 5 Runtime\\v5`, `${pf}\\NDI\\NDI 5 Tools\\Runtime`]
    for (const d of dirs) for (const file of files) out.push(join('win32', d, file))
  } else if (f.platform === 'darwin') {
    const dirs = [...envDirs, '/usr/local/lib', '/Library/NDI SDK for Apple/lib/macOS', '/Library/NDI Advanced SDK for Apple/lib/macOS', '/opt/homebrew/lib']
    for (const d of dirs) out.push(join('darwin', d, 'libndi.dylib'))
  } else {
    const files = ['libndi.so.6', 'libndi.so.5', 'libndi.so']
    const multiarch = f.arch === 'arm64' ? 'aarch64-linux-gnu' : 'x86_64-linux-gnu'
    const dirs = [...envDirs, '/usr/lib', '/usr/local/lib', `/usr/lib/${multiarch}`, '/opt/ndi/lib']
    for (const d of dirs) for (const file of files) out.push(join('linux', d, file))
  }
  return [...new Set(out)]
}

/** The NDI runtime library on this computer, or null when NDI is not installed. */
export function findNdiLibrary(f: FindEnv): string | null {
  for (const p of ndiLibraryCandidates(f)) {
    try {
      if (f.exists(p)) return p
    } catch {
      // not readable: try the next place
    }
  }
  return null
}

// ---- the NDI C structures (from Processing.NDI.structs.h, NDI 5 and 6)

/** NDI_LIB_FOURCC: four characters packed little-endian. */
export function fourcc(s: string): number {
  return (s.charCodeAt(0) | (s.charCodeAt(1) << 8) | (s.charCodeAt(2) << 16) | (s.charCodeAt(3) << 24)) >>> 0
}

export const FOURCC_BGRA = fourcc('BGRA')
export const FOURCC_BGRX = fourcc('BGRX')
export const FRAME_FORMAT_PROGRESSIVE = 1
/** NDIlib_send_timecode_synthesize: NDI makes the timecode. */
export const TIMECODE_SYNTHESIZE = 9223372036854775807n

/** NDIlib_video_frame_v2_t on a 64-bit computer: field offsets and total size, for checking the FFI layout. */
export const VIDEO_FRAME_V2_LAYOUT = {
  xres: 0,
  yres: 4,
  FourCC: 8,
  frame_rate_N: 12,
  frame_rate_D: 16,
  picture_aspect_ratio: 20,
  frame_format_type: 24,
  timecode: 32,
  p_data: 40,
  line_stride_in_bytes: 48,
  p_metadata: 56,
  timestamp: 64,
  size: 72
} as const

/** NDIlib_send_create_t on a 64-bit computer. */
export const SEND_CREATE_LAYOUT = { p_ndi_name: 0, p_groups: 8, clock_video: 16, clock_audio: 17, size: 24 } as const

/** Bytes in one BGRA frame. */
export function frameBytes(width: number, height: number): number {
  return Math.max(0, Math.floor(width)) * Math.max(0, Math.floor(height)) * 4
}

/**
 * Chromium draws with premultiplied alpha; NDI's BGRA wants straight alpha.
 * Only half-see-through pixels (soft edges and shadows) change. Works in place.
 */
export function unpremultiply(px: Uint8Array): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]
    if (a === 0 || a === 255) continue
    const k = 255 / a
    px[i] = Math.min(255, Math.round(px[i] * k))
    px[i + 1] = Math.min(255, Math.round(px[i + 1] * k))
    px[i + 2] = Math.min(255, Math.round(px[i + 2] * k))
  }
}

// ---- pacing: at most 30 frames a second, never more than one waiting

export interface PacerClock {
  now(): number
  later(fn: () => void, ms: number): unknown
  cancel(handle: unknown): void
}

/**
 * Decides when a newly drawn frame may go out: never while the last one is still
 * being sent (that is what keeps the CPU in check), and never faster than the frame rate.
 * New drawings while waiting replace the waiting one, so only the latest is ever sent.
 */
export class FramePacer {
  private busy = false
  private waiting = false
  private last = -Infinity
  private timer: unknown = null

  constructor(
    private gapMs: number,
    private clock: PacerClock,
    /** Called when a frame should be taken and sent now. */
    private go: () => void
  ) {}

  /** A new picture was drawn. */
  offer(): void {
    this.waiting = true
    this.pump()
  }

  /** The frame that was sent has finished. */
  done(): void {
    this.busy = false
    this.pump()
  }

  get sending(): boolean {
    return this.busy
  }

  stop(): void {
    if (this.timer !== null) this.clock.cancel(this.timer)
    this.timer = null
    this.waiting = false
  }

  private pump(): void {
    if (!this.waiting || this.busy || this.timer !== null) return
    // A few milliseconds early is on time: drawings arrive with a little jitter.
    const slack = Math.min(4, this.gapMs / 8)
    const wait = this.last + this.gapMs - this.clock.now()
    if (wait > slack) {
      this.timer = this.clock.later(() => {
        this.timer = null
        this.pump()
      }, wait - slack)
      return
    }
    this.waiting = false
    this.busy = true
    this.last = this.clock.now()
    try {
      this.go()
    } catch {
      this.busy = false
    }
  }
}

/** Frames per second sent, and how often an unchanged picture is sent again so receivers keep the source. */
export const NDI_FPS = 30
export const NDI_HEARTBEAT_MS = 1000

// ---- the main window's part

/** What the main window may ask of this feature (window.zamar.v2.ndi). */
export interface NdiApi {
  status(): Promise<NdiStatus>
  setOut(patch: Partial<NdiOutSettings>): Promise<NdiStatus>
  /** Look for NDI again, e.g. after installing NDI Tools. */
  recheck(): Promise<NdiStatus>
  setCamera(patch: Partial<CameraSettings>): Promise<NdiStatus>
  /** Open the NDI Tools download page. */
  download(): Promise<void>
  onStatus(cb: (s: NdiStatus) => void): () => void
}
