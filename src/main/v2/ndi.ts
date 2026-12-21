/// <reference types="electron-vite/node" />
// Version 2 "ndi" feature: main-process side. Wired up from src/main/v2.ts.
//
// NDI out: two hidden ("offscreen") windows draw Zamar's own big-screen page and
// livestream caption page at 1920x1080. Each picture they paint goes to a worker
// thread that sends it with NDI. Nothing here may slow or stop the real big screen:
// every step is wrapped, frames are dropped rather than queued, and nothing is
// drawn for NDI while no one is receiving it.
//
// Camera behind the words: the big screen's frame carries which camera to show;
// the big screen opens it and says whether it worked.

import { app, BrowserWindow, ipcMain, session, shell, type NativeImage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { Worker } from 'node:worker_threads'
import type { ProjectorFrame } from '../../shared/types'
import {
  cameraFrame,
  cleanCamera,
  cleanNdiOut,
  DEFAULT_CAMERA,
  DEFAULT_NDI_OUT,
  findNdiLibrary,
  FramePacer,
  NDI_DOWNLOAD_URL,
  NDI_FPS,
  NDI_SOURCE_NAMES,
  NDI_SOURCES,
  type CameraSettings,
  type CameraState,
  type NdiOutSettings,
  type NdiRuntime,
  type NdiSourceId,
  type NdiStatus
} from '../../shared/v2/ndi'
import { getSetting, setSetting } from '../library'
import type { V2Feature, V2Parts } from '../v2'
import type { FromWorker, ToWorker } from './ndi-messages'
import createWorker from './ndi-worker?nodeWorker'

const WIDTH = 1920
const HEIGHT = 1080
/** For checks without NDI: a folder to write what the hidden windows draw, as PNG files. */
const DUMP_DIR = process.env.ZAMAR_TEST_NDI_DUMP || ''

const quiet = (what: string, fn: () => void) => {
  try {
    fn()
  } catch (e) {
    console.error(`Zamar NDI: ${what} failed`, e)
  }
}

interface SourceDeps {
  id: NdiSourceId
  page: 'projector' | 'stream'
  alpha: boolean
  frame(): unknown
  loadPage: V2Parts['loadPage']
  /** May a new picture be taken now? (someone is receiving, or the check folder is set) */
  wanted(): boolean
  /** Hand a picture to NDI. Must call done() when it has gone, even on failure. */
  deliver(image: NativeImage, done: () => void): void
}

/** One hidden window drawing one NDI source. */
class OffscreenSource {
  private win: BrowserWindow | null = null
  private ready = false
  private latest: NativeImage | null = null
  readonly pacer: FramePacer
  frames = 0

  constructor(private d: SourceDeps) {
    this.pacer = new FramePacer(1000 / NDI_FPS, { now: () => Date.now(), later: (fn, ms) => setTimeout(fn, ms), cancel: (h) => clearTimeout(h as NodeJS.Timeout) }, () => this.take())
    this.open()
  }

  private open(): void {
    const win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      useContentSize: true,
      // A hidden window must not shrink to fit a small laptop screen.
      enableLargerThanScreen: true,
      frame: false,
      skipTaskbar: true,
      transparent: this.d.alpha,
      backgroundColor: this.d.alpha ? '#00000000' : '#000000',
      title: `Zamar NDI ${this.d.id}`,
      webPreferences: {
        offscreen: { deviceScaleFactor: 1 },
        preload: path.join(__dirname, '../preload/projector.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false
      }
    })
    this.win = win
    win.setContentSize(WIDTH, HEIGHT)
    const wc = win.webContents
    // The room hears the big screen's sound; this copy stays silent.
    wc.setAudioMuted(true)
    wc.setFrameRate(NDI_FPS)
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => e.preventDefault())
    wc.on('paint', (_e, _dirty, image) => {
      if (!this.d.wanted()) return
      this.latest = image
      this.pacer.offer()
    })
    wc.on('render-process-gone', () => {
      this.ready = false
      if (!win.isDestroyed()) win.reload()
    })
    win.on('closed', () => {
      if (this.win === win) this.win = null
    })
    this.d.loadPage(win, this.d.page)
  }

  private take(): void {
    const image = this.latest
    this.latest = null
    if (!image || image.isEmpty()) return this.pacer.done()
    this.frames++
    this.d.deliver(image, () => this.pacer.done())
  }

  isContents(id: number): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.webContents.id === id
  }

  markReady(): void {
    this.ready = true
    this.push()
  }

  /** Something on screen changed: draw it again. */
  push(): void {
    if (this.ready && this.win && !this.win.isDestroyed()) this.win.webContents.send('projector:frame', this.d.frame())
  }

  /** Draw now even though nothing changed (a receiver just connected). */
  redraw(): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.invalidate()
  }

  close(): void {
    this.pacer.stop()
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }
}

/** A copy of the bytes in a buffer of their own, so it can be handed to the worker without copying again. */
function ownBuffer(b: Buffer): ArrayBuffer {
  if (b.byteOffset === 0 && b.buffer.byteLength === b.length && b.buffer instanceof ArrayBuffer) return b.buffer
  const ab = new ArrayBuffer(b.length)
  new Uint8Array(ab).set(b)
  return ab
}

export function setupNdi(p: V2Parts): V2Feature {
  const lib = p.lib
  let out: NdiOutSettings = cleanNdiOut(getSetting<unknown>(lib, 'v2.ndi.out', DEFAULT_NDI_OUT))
  let camera: CameraSettings = cleanCamera(getSetting<unknown>(lib, 'v2.ndi.camera', DEFAULT_CAMERA))
  let cameraState: CameraState = 'off'
  let libPath: string | null = null
  let runtime: NdiRuntime = 'unknown'
  let version = ''
  let error = ''
  let worker: Worker | null = null
  let workerOpen = false
  let stopping = false
  const sources = new Map<NdiSourceId, OffscreenSource>()
  const receivers: Record<NdiSourceId, number> = { slides: -1, words: -1 }
  const lastDump: Record<NdiSourceId, number> = { slides: 0, words: 0 }

  const find = () => {
    libPath = findNdiLibrary({ platform: process.platform, arch: process.arch, env: process.env, exists: (f) => fs.existsSync(f) })
    if (runtime !== 'failed' || !libPath) runtime = libPath ? 'found' : 'missing'
  }

  const status = (): NdiStatus => ({
    out,
    runtime,
    version,
    error,
    sources: {
      slides: { on: out.slides, sending: workerOpen && sources.has('slides'), receivers: workerOpen && sources.has('slides') ? receivers.slides : -1 },
      words: { on: out.words, sending: workerOpen && sources.has('words'), receivers: workerOpen && sources.has('words') ? receivers.words : -1 }
    },
    camera,
    cameraState: camera.on ? cameraState : 'off'
  })
  const tell = () => quiet('status', () => p.broadcast('v2:ndi:status', status()))

  // ---- the worker thread

  const post = (m: ToWorker, transfer: ArrayBuffer[] = []) => {
    if (worker) worker.postMessage(m, transfer)
  }

  const startWorker = () => {
    if (worker || !libPath) return
    stopping = false
    const w = createWorker({})
    worker = w
    workerOpen = false
    w.on('message', (m: FromWorker) =>
      quiet('message', () => {
        if (m.type === 'opened') {
          workerOpen = true
          version = m.version
          error = ''
          runtime = 'found'
          for (const [id] of sources) post({ type: 'start', id, name: NDI_SOURCE_NAMES[id], alpha: id === 'words' })
          tell()
        } else if (m.type === 'sent') {
          sources.get(m.id)?.pacer.done()
        } else if (m.type === 'receivers') {
          const was = receivers[m.id]
          receivers[m.id] = m.n
          if (was <= 0 && m.n > 0) sources.get(m.id)?.redraw()
          tell()
        } else if (m.type === 'error') {
          console.error(`Zamar NDI: ${m.during}: ${m.message}`)
          if (m.during === 'open') {
            runtime = 'failed'
            error = m.message
            stopWorker()
            apply()
          } else if (m.during === 'start') {
            error = m.message
            tell()
          }
        }
      })
    )
    w.on('error', (e) => {
      console.error('Zamar NDI: the worker stopped', e)
      runtime = 'failed'
      error = e instanceof Error ? e.message : String(e)
      worker = null
      workerOpen = false
      apply()
    })
    w.on('exit', () => {
      if (worker === w) {
        worker = null
        workerOpen = false
        if (!stopping) apply()
      }
    })
    post({ type: 'open', libPath })
  }

  const stopWorker = () => {
    const w = worker
    if (!w) return
    stopping = true
    worker = null
    workerOpen = false
    quiet('close', () => w.postMessage({ type: 'close' } satisfies ToWorker))
    // Give NDI a moment to say goodbye to receivers, then end the thread.
    setTimeout(() => void w.terminate().catch(() => undefined), 400).unref?.()
  }

  // ---- the hidden windows

  const deliver = (id: NdiSourceId) => (image: NativeImage, done: () => void) => {
    try {
      const { width, height } = image.getSize()
      if (DUMP_DIR) {
        const src = sources.get(id)
        console.log(`[zamar-ndi] ${id} frame ${src?.frames ?? 0} ${width}x${height}`)
        if (Date.now() - lastDump[id] > 1000) {
          lastDump[id] = Date.now()
          fs.mkdirSync(DUMP_DIR, { recursive: true })
          fs.writeFileSync(path.join(DUMP_DIR, `ndi-${id}.png`), image.toPNG())
        }
      }
      if (!workerOpen || !worker) return done()
      const data = ownBuffer(image.toBitmap())
      post({ type: 'frame', id, width, height, data }, [data])
      // done() comes back from the worker with 'sent'.
    } catch (e) {
      console.error('Zamar NDI: a frame could not be sent', e)
      done()
    }
  }

  const slidesFrame = (): ProjectorFrame => ({ ...p.frame(), camera: null })
  const wordsFrame = (): ProjectorFrame => {
    const f = p.extras.streamFrame('window')
    return { ...f, stream: f.stream ? { ...f.stream, background: 'transparent' } : f.stream }
  }

  const apply = () =>
    quiet('apply', () => {
      if (runtime === 'unknown') find()
      const can = (runtime === 'found' && !!libPath) || !!DUMP_DIR
      const want = new Set(NDI_SOURCES.filter((id) => out[id] && can))
      for (const [id, s] of sources) {
        if (want.has(id)) continue
        s.close()
        sources.delete(id)
        receivers[id] = -1
        post({ type: 'end', id })
      }
      if (want.size && runtime === 'found') startWorker()
      for (const id of want) {
        if (sources.has(id)) continue
        sources.set(
          id,
          new OffscreenSource({
            id,
            page: id === 'slides' ? 'projector' : 'stream',
            alpha: id === 'words',
            frame: id === 'slides' ? slidesFrame : wordsFrame,
            loadPage: p.loadPage,
            wanted: () => !!DUMP_DIR || (workerOpen && receivers[id] !== 0),
            deliver: deliver(id)
          })
        )
        if (workerOpen) post({ type: 'start', id, name: NDI_SOURCE_NAMES[id], alpha: id === 'words' })
      }
      if (!want.size || runtime !== 'found') stopWorker()
      tell()
    })

  // Whenever the big screen or the livestream caption is told about a change, so are the NDI copies.
  const projectorSend = p.projector.send.bind(p.projector)
  p.projector.send = () => {
    projectorSend()
    quiet('slides', () => sources.get('slides')?.push())
  }
  const extrasSend = p.extras.send.bind(p.extras)
  p.extras.send = () => {
    extrasSend()
    quiet('words', () => sources.get('words')?.push())
  }

  ipcMain.on('projector:ready', (e) => {
    for (const s of sources.values()) if (s.isContents(e.sender.id)) s.markReady()
  })

  // ---- camera

  const setCamera = (patch: Partial<CameraSettings>) => {
    const was = camera
    camera = cleanCamera({ ...camera, ...patch })
    setSetting(lib, 'v2.ndi.camera', camera)
    if (!camera.on || camera.deviceId !== was.deviceId) cameraState = 'off'
    p.projector.send()
    tell()
  }

  ipcMain.on('v2:ndi:cameraState', (e, state: unknown) => {
    if (!p.projector.isProjectorContents(e.sender.id)) return
    const next: CameraState = state === 'ok' ? 'ok' : state === 'failed' ? 'failed' : 'off'
    if (next === cameraState) return
    cameraState = next
    tell()
  })

  // Cameras may be opened only by Zamar's own pages, and only for pictures: never the microphone.
  // Everything else keeps Electron's usual answer.
  const devUrl = process.env.ELECTRON_RENDERER_URL
  const own = (url: string | undefined) => !!url && (url.startsWith('file://') || (!!devUrl && url.startsWith(new URL(devUrl).origin)))
  quiet('permissions', () => {
    const ses = session.defaultSession
    ses.setPermissionRequestHandler((wc, permission, cb, details) => {
      if (permission !== 'media') return cb(true)
      const types = (details as Electron.MediaAccessPermissionRequest).mediaTypes ?? []
      cb(own(details.requestingUrl || wc.getURL()) && types.length > 0 && types.every((t) => t === 'video'))
    })
    ses.setPermissionCheckHandler((_wc, permission, origin, details) => {
      if (permission !== 'media') return true
      return own(origin || details.requestingUrl) && details.mediaType !== 'audio'
    })
  })

  // ---- the main window's requests

  ipcMain.handle('v2:ndi:status', () => {
    if (runtime === 'missing' || runtime === 'unknown') find()
    return status()
  })
  ipcMain.handle('v2:ndi:setOut', (_e, patch: Partial<NdiOutSettings>) => {
    out = cleanNdiOut({ ...out, ...(patch && typeof patch === 'object' ? patch : {}) })
    setSetting(lib, 'v2.ndi.out', out)
    apply()
    return status()
  })
  ipcMain.handle('v2:ndi:recheck', () => {
    runtime = 'unknown'
    error = ''
    find()
    apply()
    return status()
  })
  ipcMain.handle('v2:ndi:setCamera', (_e, patch: Partial<CameraSettings>) => {
    setCamera(patch && typeof patch === 'object' ? patch : {})
    return status()
  })
  ipcMain.handle('v2:ndi:download', () => void shell.openExternal(NDI_DOWNLOAD_URL))

  // Start what was left on last time, once Zamar's windows are up.
  if (out.slides || out.words) app.whenReady().then(() => setTimeout(apply, 1500))
  else find()

  return {
    frameExtras: () => ({ camera: cameraFrame(camera) }),
    stop: () => {
      for (const s of sources.values()) quiet('close', () => s.close())
      sources.clear()
      stopWorker()
    }
  }
}
