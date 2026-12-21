// The hidden windows that make the video. Nothing here touches the big screen:
//  - "slides": a hidden copy of the big-screen page, the same size as the video.
//    The recorder page films it directly (Chromium's tab capture), which costs
//    about what a second screen would.
//  - "camera": the livestream caption page drawn off-screen with a see-through
//    background. Only the parts that change are sent to the recorder page,
//    which lays them over the camera picture.
// The recorder page (src/renderer/record) adds the sound and makes the video.

import { BrowserWindow, systemPreferences, type IpcMainEvent, type NativeImage, type Rectangle } from 'electron'
import path from 'node:path'
import type { LaterParts } from './parts'
import type { ProjectorFrame } from '../../shared/types'
import { SOUND_NONE, videoSize, type RecordSettings, type RecorderJob, type RecorderStart } from '../../shared/later/record-logic'

export type Target = 'file' | 'stream'

export interface SessionEvents {
  started(target: Target, gen: number, mime: string): void
  chunk(target: Target, gen: number, data: Uint8Array): void
  stopped(target: Target, gen: number): void
  failed(target: Target, gen: number, why: string): void
  level(level: number): void
  /** The recorder page or a hidden window went away: everything must start again. */
  gone(): void
}

/** How long the hidden windows may take to be ready. */
const READY_MS = 20_000

const preload = (name: string) => path.join(__dirname, '../preload', name)

export class RecordSession {
  private recorder: BrowserWindow | null = null
  private view: BrowserWindow | null = null
  private caption: BrowserWindow | null = null
  private captionBusy = false
  /** When the last caption picture was sent, to recover if its answer is lost. */
  private captionSentAt = 0
  /** The recorder page is listening (pictures sent before that would be lost). */
  private recorderReady = false
  private captionMissed = false
  private closed = false
  /** What the recorder page said when it was set up, e.g. that the chosen camera was missing. */
  warning = ''

  constructor(
    private p: LaterParts,
    private settings: RecordSettings,
    private on: SessionEvents
  ) {}

  get source(): RecordSettings['source'] {
    return this.settings.source
  }

  get sound(): boolean {
    return this.settings.soundId !== SOUND_NONE
  }

  /** Make the hidden windows and wait until the recorder page has its picture and sound. */
  async open(): Promise<void> {
    const s = this.settings
    const size = videoSize(s.quality)
    if (process.platform === 'darwin') {
      // macOS asks the person once; without a yes the camera and microphone give only black and silence.
      if (s.source === 'camera') await systemPreferences.askForMediaAccess('camera').catch(() => false)
      if (s.soundId !== SOUND_NONE) await systemPreferences.askForMediaAccess('microphone').catch(() => false)
    }
    let slidesSourceId = ''
    if (s.source === 'slides') {
      this.view = this.hidden(size.width, size.height, 'projector.js', false)
      this.view.webContents.setAudioMuted(true)
      const ready = this.waitFor(this.view, 'projector:ready')
      this.p.loadPage(this.view, 'projector')
      await ready
      this.pushFrames()
    } else {
      this.caption = this.hidden(size.width, size.height, 'projector.js', true)
      this.caption.webContents.setAudioMuted(true)
      this.caption.webContents.setFrameRate(15)
      this.caption.webContents.on('paint', (_e: unknown, dirty: Rectangle, image: NativeImage) => this.paint(dirty, image))
      const ready = this.waitFor(this.caption, 'projector:ready')
      this.p.loadPage(this.caption, 'stream')
      await ready
      this.pushFrames()
    }
    if (this.closed) throw new Error('closed')
    this.recorder = this.hidden(320, 180, 'record.js', false)
    this.recorder.webContents.setAudioMuted(true)
    const ipc = this.recorder.webContents.ipc
    ipc.on('rec:started', (_e: IpcMainEvent, t: Target, gen: number, mime: string) => this.on.started(t, gen, String(mime)))
    ipc.on('rec:chunk', (_e: IpcMainEvent, t: Target, gen: number, data: Uint8Array) => this.on.chunk(t, gen, data))
    ipc.on('rec:stopped', (_e: IpcMainEvent, t: Target, gen: number) => this.on.stopped(t, gen))
    ipc.on('rec:failed', (_e: IpcMainEvent, t: Target, gen: number, why: string) => this.on.failed(t, gen, String(why)))
    ipc.on('rec:level', (_e: IpcMainEvent, n: number) => this.on.level(Number(n) || 0))
    ipc.on('rec:captionDone', () => {
      this.captionBusy = false
      // Changes came while the last picture was on its way: draw the whole caption again.
      if (this.captionMissed && this.caption && !this.caption.isDestroyed()) {
        this.captionMissed = false
        this.caption.webContents.invalidate()
      }
    })
    const ready = this.waitFor(this.recorder, 'rec:ready')
    this.p.loadPage(this.recorder, 'record')
    await ready
    if (this.view) slidesSourceId = this.view.webContents.getMediaSourceId(this.recorder.webContents)
    const job: RecorderJob = { source: s.source, ...size, cameraId: s.cameraId, cameraLabel: s.cameraLabel, soundId: s.soundId, soundLabel: s.soundLabel, slidesSourceId }
    const prepared = this.waitFor<{ ok: boolean; error?: string; warning?: string }>(this.recorder, 'rec:prepared')
    this.recorder.webContents.send('rec:job', job)
    const answer = await prepared
    if (!answer.ok) throw new Error(answer.error || 'prepare')
    this.warning = answer.warning ?? ''
    this.recorderReady = true
    if (this.caption && !this.caption.isDestroyed()) this.caption.webContents.invalidate()
  }

  start(target: Target, gen: number, how: RecorderStart): void {
    this.send('rec:start', target, gen, how)
  }

  stop(target: Target): void {
    this.send('rec:stop', target)
  }

  /** The big screen changed: tell the hidden copies. */
  pushFrames(): void {
    if (this.view && !this.view.isDestroyed()) this.view.webContents.send('projector:frame', this.p.frame())
    if (this.caption && !this.caption.isDestroyed()) this.caption.webContents.send('projector:frame', this.captionFrame())
  }

  /** The livestream caption, always as a band along the bottom so it can be read over any camera picture. */
  private captionFrame(): ProjectorFrame {
    const f = this.p.extras.streamFrame('window')
    return { ...f, stream: { layout: 'lower', background: 'transparent', band: true, logo: false } }
  }

  private paint(dirty: Rectangle, image: NativeImage): void {
    const r = this.recorder
    if (!r || r.isDestroyed() || this.closed || !this.recorderReady) return
    if (this.captionBusy && Date.now() - this.captionSentAt < 1000) {
      this.captionMissed = true
      return
    }
    const full = image.getSize()
    const size = videoSize(this.settings.quality)
    // Off-screen pictures may come at the screen's pixel density: scale the changed area to match.
    const k = full.width / size.width
    const rect = {
      x: Math.max(0, Math.floor(dirty.x * k)),
      y: Math.max(0, Math.floor(dirty.y * k)),
      width: Math.min(full.width, Math.ceil(dirty.width * k)),
      height: Math.min(full.height, Math.ceil(dirty.height * k))
    }
    rect.width = Math.min(rect.width, full.width - rect.x)
    rect.height = Math.min(rect.height, full.height - rect.y)
    if (rect.width <= 0 || rect.height <= 0) return
    const part = rect.width === full.width && rect.height === full.height ? image : image.crop(rect)
    const got = part.getSize()
    this.captionBusy = true
    this.captionMissed = false
    this.captionSentAt = Date.now()
    r.webContents.send('rec:caption', { x: rect.x, y: rect.y, width: got.width, height: got.height, fullWidth: full.width, fullHeight: full.height, data: part.toBitmap() })
  }

  private send(channel: string, ...args: unknown[]): void {
    if (this.recorder && !this.recorder.isDestroyed()) this.recorder.webContents.send(channel, ...args)
  }

  private hidden(width: number, height: number, preloadName: string, offscreen: boolean): BrowserWindow {
    const win = new BrowserWindow({
      width,
      height,
      useContentSize: true,
      show: false,
      frame: false,
      transparent: offscreen,
      backgroundColor: offscreen ? '#00000000' : '#000000',
      skipTaskbar: true,
      enableLargerThanScreen: true,
      focusable: false,
      title: 'Zamar Recorder',
      webPreferences: {
        preload: preload(preloadName),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        offscreen
      }
    })
    win.setMenu(null)
    win.webContents.on('render-process-gone', () => this.lost())
    win.on('closed', () => this.lost())
    return win
  }

  private lost(): void {
    if (this.closed) return
    this.close()
    this.on.gone()
  }

  private waitFor<T = void>(win: BrowserWindow, channel: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        win.webContents.ipc.removeListener(channel, done)
        reject(new Error('timeout'))
      }, READY_MS)
      const done = (_e: IpcMainEvent, v: T) => {
        clearTimeout(timer)
        win.webContents.ipc.removeListener(channel, done)
        resolve(v)
      }
      win.webContents.ipc.on(channel, done)
    })
  }

  close(): void {
    this.closed = true
    for (const w of [this.recorder, this.view, this.caption]) {
      if (w && !w.isDestroyed()) w.destroy()
    }
    this.recorder = this.view = this.caption = null
  }
}
