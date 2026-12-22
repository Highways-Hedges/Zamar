// Everything release 0.5 adds to the main process, kept in one place so
// src/main/index.ts only needs a few hooks: how slides change (transitions and
// word effects), the singers' screen, the livestream caption and the contrast guard.

import { stageVersions } from '../shared/next/stage-versions'
import { capoKey, chordsFor } from '../shared/chords'
import { usesNastaliq } from '../shared/next/stage-scripts'
import { clipboard, ipcMain, nativeImage, screen, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_STAGE,
  DEFAULT_STREAM,
  type ContrastReport,
  type LogoSettings,
  type ProjectorFrame,
  type Slide,
  type StageFrame,
  type StageSettings,
  type StreamSettings,
  type StreamStatus,
  type Theme
} from '../shared/types'
import { cleanTransitions, fallbackTransitions, type TransitionSettings } from '../shared/transitions'
import { buildSteps } from '../shared/transitions/units'
import { transitionsFor } from '../shared/next/edit-fx'
import { checkContrast, type Rgb } from '../shared/contrast'
import { mimeOf } from '../shared/media'
import { getSetting, setSetting, type Library } from './library'
import type { LiveController } from './live'
import { OutputWindow } from './outputs'
import { LocalServer, lanAddresses } from './server'

export interface ExtrasDeps {
  lib: Library
  live: LiveController
  theme(): Theme
  logo(): LogoSettings
  /** The frame the big screen gets, before the extras are added. */
  baseFrame(): ProjectorFrame
  /** Countdown, message and timer for the singers' screen, which may differ from the room's. */
  stageOverlay?(): ProjectorFrame['overlay']
  loadPage(win: BrowserWindow, page: 'stage' | 'stream'): void
  /** Send to the main window. */
  broadcast(channel: string, payload: unknown): void
  /** Draw the big screen again. */
  refreshProjector(): void
  /** The display the big screen is on right now, if any. */
  projectorDisplay(): number | null
  /** The folder the built pages are in (out/renderer), and the dev server's address when developing. */
  rendererDir: string
  devUrl: string | undefined
}

const WEB_TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff', json: 'application/json' }
const typeOf = (file: string) => WEB_TYPES[file.toLowerCase().split('.').pop() ?? ''] ?? mimeOf(file)

const STREAM_COLOURS = { transparent: 'transparent', green: '#00B140', blue: '#0047BB', black: '#000000' } as const

export class Extras {
  private slow = false
  private server = new LocalServer()
  private stageWin: OutputWindow
  private streamWin: OutputWindow
  private samples = new Map<string, Rgb[] | null>()

  constructor(private d: ExtrasDeps) {
    this.stageWin = new OutputWindow({
      page: 'stage',
      preload: 'stage.js',
      title: 'Zamar Stage',
      channel: 'stage:frame',
      loadPage: d.loadPage,
      wantOn: () => this.stage().on,
      displayId: () => this.stage().displayId,
      plainWindow: false,
      avoid: () => [d.projectorDisplay(), screen.getAllDisplays().length > 1 ? screen.getPrimaryDisplay().id : null],
      frame: () => this.stageFrame(),
      backgroundColor: () => '#000000',
      onChange: () => undefined
    })
    this.streamWin = new OutputWindow({
      page: 'stream',
      preload: 'projector.js',
      title: 'Zamar Livestream',
      channel: 'projector:frame',
      loadPage: d.loadPage,
      wantOn: () => this.stream().window,
      displayId: () => this.stream().displayId,
      plainWindow: true,
      avoid: () => [d.projectorDisplay(), this.stageWin.activeId],
      frame: () => this.streamFrame('window'),
      backgroundColor: () => this.windowColour(),
      onChange: () => undefined
    })
    this.routes()
  }

  // ---- settings

  transitions(): TransitionSettings {
    return cleanTransitions(getSetting<unknown>(this.d.lib, 'transitions', null))
  }

  /** What the screens actually play: the chosen settings, or plain fades on a computer that cannot keep up. */
  private playing(): TransitionSettings {
    // A slide with its own word effect plays that one (src/shared/next/edit-fx.ts).
    const air = this.d.live.onAir()
    const t = transitionsFor(this.transitions(), air.item?.slides[air.index]?.content)
    return this.slow && t.fallback ? fallbackTransitions(t) : t
  }

  stage(): StageSettings {
    const s = { ...DEFAULT_STAGE, ...getSetting<Partial<StageSettings>>(this.d.lib, 'outputs.stage', {}) }
    s.textSize = Math.max(80, Math.min(160, Math.round(Number(s.textSize) || 100)))
    s.showChords = s.showChords !== false
    return s
  }

  stream(): StreamSettings {
    const s = { ...DEFAULT_STREAM, ...getSetting<Partial<StreamSettings>>(this.d.lib, 'outputs.stream', {}) }
    const port = Math.round(Number(s.port))
    s.port = port >= 1024 && port <= 65535 ? port : DEFAULT_STREAM.port
    if (!(s.background in STREAM_COLOURS)) s.background = 'transparent'
    if (s.layout !== 'full') s.layout = 'lower'
    return s
  }

  /** A window cannot be see-through for a capture program, so it shows the key colour instead. */
  private windowColour(): string {
    const b = this.stream().background
    return b === 'transparent' ? STREAM_COLOURS.green : STREAM_COLOURS[b]
  }

  streamStatus(): StreamStatus {
    const settings = this.stream()
    const running = this.server.running
    const addr = lanAddresses()[0]
    return {
      settings,
      running,
      error: settings.on && !running ? this.server.error || 'failed' : '',
      url: `http://127.0.0.1:${settings.port}/stream/`,
      lanUrl: settings.lan && addr ? `http://${addr}:${settings.port}/stream/` : ''
    }
  }

  // ---- frames

  /** How many lines of a slide wait for a press of Next. */
  steps = (slide: Slide['content'] | undefined): number => buildSteps(slide, transitionsFor(this.transitions(), slide).effect)

  contrast(): ContrastReport {
    const th = this.d.theme()
    return checkContrast({
      color: th.color,
      background: th.background,
      picture: th.backgroundImage && !th.backgroundVideo ? this.sample(th.backgroundImage) : null,
      video: !!th.backgroundVideo,
      dim: th.backgroundDim ?? 0,
      guard: th.contrastGuard !== false
    })
  }

  /** Colours from the middle of a picture, where the words sit. Null when it cannot be read. */
  private sample(file: string): Rgb[] | null {
    if (this.samples.has(file)) return this.samples.get(file)!
    let out: Rgb[] | null = null
    try {
      const img = nativeImage.createFromPath(path.join(this.d.lib.mediaDir, path.basename(file)))
      if (!img.isEmpty()) {
        const small = img.resize({ width: 48, height: 27, quality: 'good' })
        const { width, height } = small.getSize()
        const px = small.toBitmap()
        out = []
        // Skip the outer tenth all round: words never reach the edges.
        for (let y = Math.floor(height * 0.1); y < Math.ceil(height * 0.9); y++)
          for (let x = Math.floor(width * 0.1); x < Math.ceil(width * 0.9); x++) {
            const i = (y * width + x) * 4
            // Stored blue, green, red.
            out.push([px[i + 2], px[i + 1], px[i]])
          }
        if (!out.length) out = null
      }
    } catch {
      out = null
    }
    if (this.samples.size > 20) this.samples.clear()
    this.samples.set(file, out)
    return out
  }

  /** Added to every frame for the big screen. */
  frameExtras(): Pick<ProjectorFrame, 'transitions' | 'build' | 'guardDim'> {
    return { transitions: this.playing(), build: this.d.live.onAir().build, guardDim: this.contrast().guardDim }
  }

  private slideWords(slide: Slide | undefined): string {
    const c = slide?.content
    if (!c) return ''
    if (c.kind === 'song') return c.text
    if (c.kind === 'bible') return c.chunks.map((k) => k.text).join(' ')
    return ''
  }

  stageFrame(): StageFrame {
    const s = this.d.live.onAir()
    const cur = s.item?.slides[s.index]
    const next = s.item?.slides[s.index + 1]
    const c = cur?.content
    const label = (sl: Slide | undefined) => (sl ? (sl.content.kind === 'bible' ? sl.content.reference : sl.label) : '')
    return {
      settings: this.stage(),
      title: s.item?.title ?? '',
      label: label(cur),
      current: this.slideWords(cur),
      nextLabel: label(next),
      next: this.slideWords(next),
      index: s.item ? s.index + 1 : 0,
      total: s.item?.slides.length ?? 0,
      hidden: s.black ? 'black' : s.logo ? 'logo' : s.clear ? 'clear' : '',
      media: c && (c.kind === 'image' || c.kind === 'video') ? (s.item?.title ?? '') : c?.kind === 'audio' ? c.title : '',
      // The singers' screen also gets a message meant only for it.
      overlay: this.d.stageOverlay?.() ?? this.d.baseFrame().overlay,
      ...this.bandExtras(cur, next, s.item?.key, s.item?.capo)
    }
  }

  /** Chords, key and second language for the singers' screen. */
  private bandExtras(cur: Slide | undefined, next: Slide | undefined, key: string | undefined, capo = 0): Partial<StageFrame> {
    const out: Partial<StageFrame> = {}
    const c = cur?.content
    const n = next?.content
    const st = this.stage()
    const chords = st.showChords !== false
    // The band reads chord names, Nashville numbers, or (with a capo) the shapes the guitarist plays.
    const numbers = st.chordStyle === 'numbers' && !!key
    const shapes = !numbers && !!st.capoShapes && !!key ? capo : 0
    const shown = (text: string) => chordsFor(text, { key, style: numbers ? 'numbers' : 'letters', capo: shapes })
    if (chords && c?.kind === 'song' && c.chords) out.chords = shown(c.chords)
    if (chords && n?.kind === 'song' && n.chords) out.nextChords = shown(n.chords)
    if (chords && key && (out.chords || out.nextChords)) {
      out.key = key
      if (numbers) out.chordNumbers = true
      if (capo) {
        out.capo = capo
        out.capoKey = capoKey(key, capo)
      }
    }
    if (c?.kind === 'song' && c.second) out.second = c.second
    const versions = stageVersions(cur, this.stage().bibleVersions)
    if (versions) out.versions = versions
    if (usesNastaliq(this.d.baseFrame().theme.fontFamily)) out.nastaliq = true
    return out
  }

  /** The caption for the livestream: words only, nothing behind them. */
  streamFrame(target: 'window' | 'web'): ProjectorFrame {
    const base = this.d.baseFrame()
    const st = this.stream()
    const words = base.slide && (base.slide.kind === 'song' || base.slide.kind === 'bible') ? base.slide : null
    const tr = this.playing()
    const logo = st.logo && base.logo ? { ...base.logo, url: target === 'web' ? `/media/${encodeURIComponent(base.logo.settings.file ?? '')}` : base.logo.url } : null
    return {
      ...base,
      // A blank or logo screen in the room means no caption on the stream either.
      slide: base.black || base.logoScreen ? null : words,
      black: false,
      logoScreen: false,
      backgroundUrl: null,
      theme: { ...base.theme, backgroundImage: null, backgroundVideo: null, safeBottom: 0 },
      logo,
      transitions: { ...tr, background: { ...tr.background, id: 'cut' } },
      build: this.d.live.onAir().build,
      guardDim: 0,
      stream: { layout: st.layout, background: target === 'window' && st.background === 'transparent' ? 'green' : st.background, band: st.band, logo: st.logo }
    }
  }

  /** Something on screen changed: tell the extra screens. */
  send(): void {
    this.stageWin.send()
    this.streamWin.send()
    if (this.server.running) this.server.push('/events', this.streamFrame('web'))
  }

  /** The look changed: the contrast answer may have too. */
  themeChanged(): void {
    this.d.broadcast('outputs:contrast', this.contrast())
    this.send()
  }

  // ---- the caption page for streaming programs

  private routes(): void {
    const { rendererDir, devUrl } = this.d
    const file = (res: import('node:http').ServerResponse, full: string, cache: boolean) => {
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404).end()
          return
        }
        res.writeHead(200, { 'Content-Type': typeOf(full), 'Cache-Control': cache ? 'max-age=3600' : 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(data)
      })
    }
    this.server.events('/events')
    this.server.route('/', (_req, res) => void res.writeHead(302, { Location: '/stream/' }).end())
    this.server.route('/stream', (_req, res) => void res.writeHead(302, { Location: '/stream/' }).end())
    this.server.route('/stream/', (_req, res, url) => {
      if (devUrl) return void res.writeHead(302, { Location: `${devUrl}/stream/index.html` }).end()
      if (url.pathname !== '/stream/' && url.pathname !== '/stream/index.html') return void res.writeHead(404).end()
      file(res, path.join(rendererDir, 'stream', 'index.html'), false)
    })
    // The page's own scripts, styles and fonts: file names only, never a path.
    this.server.route('/assets/', (_req, res, url) => {
      const name = path.basename(decodeURIComponent(url.pathname))
      file(res, path.join(rendererDir, 'assets', name), true)
    })
    // Only the church logo is ever sent, and only while the caption shows it.
    this.server.route('/media/', (_req, res, url) => {
      const name = path.basename(decodeURIComponent(url.pathname))
      const logo = this.d.logo()
      if (!this.stream().logo || !logo.file || name !== logo.file) return void res.writeHead(404).end()
      file(res, path.join(this.d.lib.mediaDir, name), false)
    })
  }

  private async applyStream(): Promise<StreamStatus> {
    const st = this.stream()
    if (!st.on) await this.server.stop()
    else if (!this.server.running || this.server.port !== st.port || this.server.lan !== st.lan) await this.server.start({ port: st.port, lan: st.lan })
    this.streamWin.reconcile()
    const win = this.streamWin.window()
    if (win) win.setBackgroundColor(this.windowColour())
    this.send()
    const status = this.streamStatus()
    this.d.broadcast('outputs:stream', status)
    return status
  }

  // ---- start, stop and the main window's requests

  async start(): Promise<void> {
    await this.applyStream()
    this.stageWin.reconcile()
  }

  /** The big screen moved or closed: the other screens may need to move out of its way. */
  displaysChanged(): void {
    this.stageWin.reconcile()
    this.streamWin.reconcile()
  }

  async destroy(): Promise<void> {
    this.stageWin.close()
    this.streamWin.close()
    await this.server.stop()
  }

  /** `h` registers an action; index.ts passes one that respects the Sunday lock. */
  registerIpc(isProjector: (id: number) => boolean, h: (channel: string, fn: (e: Electron.IpcMainInvokeEvent, ...args: never[]) => unknown) => void = ipcMain.handle.bind(ipcMain) as never): void {
    h('transitions:get', () => this.transitions())
    h('transitions:set', (_e, t: TransitionSettings) => {
      const next = cleanTransitions(t)
      setSetting(this.d.lib, 'transitions', next)
      this.slow = false
      this.d.live.resetBuild()
      this.d.broadcast('transitions:changed', next)
      this.d.broadcast('transitions:slow', false)
      this.d.refreshProjector()
      this.send()
      return next
    })
    h('transitions:slow', () => this.slow)
    h('transitions:retry', () => {
      this.slow = false
      this.d.broadcast('transitions:slow', false)
      this.d.refreshProjector()
      this.send()
    })
    ipcMain.on('projector:slow', (e) => {
      if (!isProjector(e.sender.id) || this.slow || !this.transitions().fallback) return
      this.slow = true
      this.d.broadcast('transitions:slow', true)
      this.d.refreshProjector()
      this.send()
    })
    h('outputs:stage', () => this.stage())
    h('outputs:setStage', (_e, patch: Partial<StageSettings>) => {
      setSetting(this.d.lib, 'outputs.stage', { ...this.stage(), ...patch })
      this.stageWin.reconcile()
      this.streamWin.reconcile()
      this.stageWin.send()
      return this.stage()
    })
    h('outputs:stream', () => this.streamStatus())
    h('outputs:setStream', (_e, patch: Partial<StreamSettings>) => {
      setSetting(this.d.lib, 'outputs.stream', { ...this.stream(), ...patch })
      return this.applyStream()
    })
    h('outputs:copyStreamLink', (_e, lan: boolean) => {
      const s = this.streamStatus()
      clipboard.writeText(lan && s.lanUrl ? s.lanUrl : s.url)
    })
    h('outputs:contrast', () => this.contrast())
    ipcMain.on('stage:ready', (e) => this.stageWin.isContents(e.sender.id) && this.stageWin.markReady())
    // The livestream window uses the big screen's page code, so it says "ready" on the same channel.
    ipcMain.on('projector:ready', (e) => this.streamWin.isContents(e.sender.id) && this.streamWin.markReady())
  }
}
