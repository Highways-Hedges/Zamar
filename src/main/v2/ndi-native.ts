// The NDI library, reached through koffi (a foreign-function bridge with ready-made
// binaries, so nothing is compiled on the church computer). Zamar does not ship NDI:
// it uses the copy that NDI Tools or the NDI Runtime installed. Used only inside the
// NDI worker thread, so a slow send never holds up the main process.

import type * as Koffi from 'koffi'
import { FOURCC_BGRA, FOURCC_BGRX, FRAME_FORMAT_PROGRESSIVE, NDI_FPS, TIMECODE_SYNTHESIZE } from '../../shared/v2/ndi'

type KoffiModule = typeof Koffi

export interface NdiSender {
  /** Send one frame (BGRA, top row first). The bytes are only read during the call. */
  send(px: Uint8Array, width: number, height: number, alpha: boolean): void
  /** Receivers connected now, or -1 when this NDI version cannot tell. */
  connections(): number
  close(): void
}

export interface NdiLibrary {
  version: string
  sender(name: string): NdiSender
  close(): void
}

/** Load koffi and the NDI library. Throws a plain message when either is missing. */
export async function openNdi(libPath: string, loadKoffi: () => Promise<KoffiModule> = defaultKoffi): Promise<NdiLibrary> {
  const koffi = await loadKoffi()
  const lib = koffi.load(libPath)
  const fn = <T>(make: () => T): T | null => {
    try {
      return make()
    } catch {
      return null
    }
  }

  const SendCreate = koffi.struct({
    p_ndi_name: 'const char *',
    p_groups: 'const char *',
    clock_video: 'bool',
    clock_audio: 'bool'
  })
  const VideoFrame = koffi.struct({
    xres: 'int',
    yres: 'int',
    FourCC: 'uint32',
    frame_rate_N: 'int',
    frame_rate_D: 'int',
    picture_aspect_ratio: 'float',
    frame_format_type: 'int',
    timecode: 'int64',
    p_data: 'void *',
    line_stride_in_bytes: 'int',
    p_metadata: 'const char *',
    timestamp: 'int64'
  })

  const initialize = lib.func('NDIlib_initialize', 'bool', [])
  const destroy = fn(() => lib.func('NDIlib_destroy', 'void', []))
  const version = fn(() => lib.func('NDIlib_version', 'const char *', []))
  const supported = fn(() => lib.func('NDIlib_is_supported_CPU', 'bool', []))
  const sendCreate = lib.func('NDIlib_send_create', 'void *', [koffi.pointer(SendCreate)])
  const sendDestroy = lib.func('NDIlib_send_destroy', 'void', ['void *'])
  const sendVideo = lib.func('NDIlib_send_send_video_v2', 'void', ['void *', koffi.pointer(VideoFrame)])
  const getConnections = fn(() => lib.func('NDIlib_send_get_no_connections', 'int', ['void *', 'uint32']))

  if (supported && !supported()) throw new Error('This computer’s processor cannot run NDI.')
  if (!initialize()) throw new Error('NDI could not start.')
  const ver = String((version?.() as string | null) ?? '')
  const senders = new Set<NdiSender>()

  return {
    version: ver,
    sender(name: string): NdiSender {
      const inst = sendCreate({ p_ndi_name: name, p_groups: null, clock_video: false, clock_audio: false })
      if (!inst) throw new Error('NDI could not make the source.')
      let open = true
      const s: NdiSender = {
        send(px, width, height, alpha) {
          if (!open) return
          sendVideo(inst, {
            xres: width,
            yres: height,
            FourCC: alpha ? FOURCC_BGRA : FOURCC_BGRX,
            frame_rate_N: NDI_FPS,
            frame_rate_D: 1,
            picture_aspect_ratio: width / height,
            frame_format_type: FRAME_FORMAT_PROGRESSIVE,
            timecode: TIMECODE_SYNTHESIZE,
            p_data: px,
            line_stride_in_bytes: width * 4,
            p_metadata: null,
            timestamp: 0
          })
        },
        connections() {
          if (!open || !getConnections) return -1
          return Number(getConnections(inst, 0))
        },
        close() {
          if (!open) return
          open = false
          senders.delete(s)
          sendDestroy(inst)
        }
      }
      senders.add(s)
      return s
    },
    close() {
      for (const s of [...senders]) s.close()
      destroy?.()
    }
  }
}

async function defaultKoffi(): Promise<KoffiModule> {
  // A plain require: koffi is a CommonJS package with a native part, kept outside the app archive.
  const m = require('koffi') as KoffiModule & { default?: KoffiModule }
  return m.default ?? m
}
