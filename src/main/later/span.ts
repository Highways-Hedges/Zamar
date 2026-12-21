// Several projectors joined into one wide picture: the main-process side.
//
// When joining is on, the ProjectorManager hands the big screen over to this
// SpanManager (see ProjectorTakeover in ../projector.ts). It opens one full-screen
// window per joined display. Every window gets the SAME frame at the same moment,
// drawn at the whole picture's size, plus a small description of its own part
// (SpanTileView); the page shows only that part and fades the overlaps.
// When joining is off, or none of the joined displays is connected, the ordinary
// single big screen carries on exactly as before.

import { BrowserWindow, screen, type Rectangle } from 'electron'
import path from 'node:path'
import { getSetting, setSetting } from '../library'
import type { DisplayStatus, ProjectorFrame } from '../../shared/types'
import {
  cleanSpan,
  makeTileView,
  nextClock,
  spanPlan,
  wordsRects,
  canvasLayout,
  type MediaClock,
  type Size,
  type SpanPlan,
  type SpanSettings
} from '../../shared/later/span-tiles'
import type { SpanDisplay, SpanInfo } from '../../shared/later/span'
import type { LaterParts, LaterFeature } from './parts'
import type { ProjectorTakeover } from '../projector'

const SETTING = 'span'
/** Small windows instead of full screen, for automated tests on one screen. */
const TEST_WINDOWED = process.env.ZAMAR_TEST_WINDOWED_PROJECTOR === '1'
/** Pretend this many displays are connected (tests only), shown as small windows side by side. */
const FAKE = Math.max(0, Math.min(4, Math.round(Number(process.env.ZAMAR_TEST_FAKE_DISPLAYS) || 0)))

interface Screen extends SpanDisplay {
  bounds: Rectangle
}

interface Entry {
  win: BrowserWindow
  displayId: number
  /** Which part of the picture it shows, or null for the whole picture. */
  tile: number | null
  ready: boolean
}

export class SpanManager implements ProjectorTakeover {
  private windows = new Map<number, Entry>()
  private lineup = false
  private clock: MediaClock | null = null
  private clockKey: string | null = null
  /** Tests only: how many of the pretend displays are plugged in. */
  private fakeConnected = FAKE
  private lastPlan: SpanPlan | null = null
  /** Zamar is closing: never reopen a window. */
  stopped = false

  constructor(private p: LaterParts) {}

  // ---- settings and displays

  settings(): SpanSettings {
    const raw = getSetting<unknown>(this.p.lib, SETTING, null)
    // Cleaned twice: once to read the screens, then again knowing their size (overlap limits).
    return cleanSpan(raw, this.tileSize(cleanSpan(raw).displays))
  }

  save(patch: Partial<SpanSettings>): SpanSettings {
    const merged = { ...this.settings(), ...patch }
    const next = cleanSpan(merged, this.tileSize(cleanSpan(merged).displays))
    setSetting(this.p.lib, SETTING, next)
    // Leaving the line-up picture on after switching off would be confusing next time.
    if (!next.on) this.lineup = false
    this.p.projector.reconcile()
    this.p.projector.send()
    return next
  }

  setLineup(on: boolean): boolean {
    this.lineup = !!on && this.settings().on
    this.p.projector.reconcile()
    this.p.projector.send()
    return this.lineup
  }

  /** The displays Zamar can join (real ones, or pretend ones in tests). */
  screens(): Screen[] {
    if (FAKE) {
      const w = 400
      const h = 225
      return Array.from({ length: this.fakeConnected }, (_, i) => ({
        id: 9001 + i,
        label: `Test screen ${i + 1}`,
        width: 1920,
        height: 1080,
        primary: false,
        bounds: { x: 20 + i * (w + 12), y: 470, width: w, height: h }
      }))
    }
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: d.label || `Screen ${i + 1}`,
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor),
      primary: d.id === primary,
      bounds: d.bounds
    }))
  }

  /** Displays a joined picture may use: never the operator's own screen (it would be covered). */
  private usable(): Screen[] {
    const all = this.screens()
    if (FAKE || TEST_WINDOWED) return all
    return all.filter((d) => !d.primary)
  }

  /** The size of one screen's part, in pixels: the first joined screen's size (all should match). */
  private tileSize(ids: number[]): Size {
    const all = this.screens()
    const first = ids.map((id) => all.find((d) => d.id === id)).find(Boolean)
    return first ? { width: first.width, height: first.height } : { width: 1920, height: 1080 }
  }

  private plan(): SpanPlan | null {
    return spanPlan(this.settings(), this.usable().map((d) => d.id))
  }

  info(): SpanInfo {
    const s = this.settings()
    const stage = this.p.extras.stage()
    const stream = this.p.extras.stream()
    const plan = this.plan()
    return {
      settings: s,
      displays: this.screens().map((d) => ({
        id: d.id,
        label: d.label,
        width: d.width,
        height: d.height,
        primary: d.primary,
        usedBy: d.primary && !FAKE && !TEST_WINDOWED ? 'operator' : stage.on && stage.displayId === d.id ? 'singers' : stream.window && stream.displayId === d.id ? 'stream' : null
      })),
      tile: this.tileSize(s.displays),
      lineup: this.lineup,
      joined: !!plan?.joined,
      missing: plan?.missing ?? [],
      test: FAKE > 0
    }
  }

  // ---- ProjectorTakeover

  active(): boolean {
    return this.plan() !== null
  }

  reconcile(wantOn: boolean): void {
    const plan = this.plan()
    const was = this.lastPlan
    this.lastPlan = plan
    if (!wantOn || !plan) {
      this.close()
      return
    }
    const screens = this.screens()
    const wanted = new Map(plan.screens.map((s) => [s.displayId, s.tile]))
    for (const [id, e] of this.windows) {
      if (!wanted.has(id)) {
        if (!e.win.isDestroyed()) e.win.close()
        this.windows.delete(id)
      }
    }
    for (const [id, tile] of wanted) {
      const d = screens.find((x) => x.id === id)
      if (!d) continue
      const e = this.windows.get(id)
      if (!e || e.win.isDestroyed()) this.open(d, tile)
      else {
        e.tile = tile
        if (!sameBounds(e.win.getBounds(), this.boundsFor(d))) this.place(e.win, d)
      }
    }
    // Tell the Settings window when a screen goes or comes back (the top bar learns from displays:status).
    if (!was || plan.missing.length !== was.missing.length) this.p.broadcast('span:info', this.info())
    this.send()
  }

  send(): void {
    const base = this.p.frame()
    this.tick(base)
    const plan = this.lastPlan ?? this.plan()
    const lead = plan?.screens[0]?.displayId
    const s = this.settings()
    const tile = this.tileSize(s.displays)
    for (const e of this.windows.values()) {
      if (!e.ready || e.win.isDestroyed()) continue
      const frame: ProjectorFrame = {
        ...base,
        span: {
          lead: e.displayId === lead,
          clock: this.clock,
          tile: e.tile === null ? null : makeTileView(s, tile, e.tile, this.lineup)
        }
      }
      e.win.webContents.send('projector:frame', frame)
    }
  }

  owns(contentsId: number): boolean {
    for (const e of this.windows.values()) if (!e.win.isDestroyed() && e.win.webContents.id === contentsId) return true
    return false
  }

  ready(contentsId: number): void {
    for (const e of this.windows.values()) if (!e.win.isDestroyed() && e.win.webContents.id === contentsId) e.ready = true
    this.send()
  }

  status(base: DisplayStatus): DisplayStatus {
    const s = this.settings()
    const plan = this.lastPlan ?? this.plan()
    const open = [...this.windows.values()].filter((e) => !e.win.isDestroyed())
    const tile = this.tileSize(s.displays)
    const joined = !!plan?.joined
    const words = wordsRects(s, tile)
    return {
      ...base,
      projectorOn: open.length > 0,
      activeId: plan?.screens.find((x) => this.windows.has(x.displayId))?.displayId ?? null,
      // Slides are laid out at the size of the words' area, so thumbnails match the big screen.
      stage: joined ? { width: words[0].width, height: words[0].height } : tile,
      span: {
        screens: s.displays.length,
        joined,
        missing: plan?.missing.length ?? 0,
        canvas: canvasLayout(s, tile).canvas,
        words,
        lineup: this.lineup
      }
    }
  }

  close(): void {
    for (const e of this.windows.values()) if (!e.win.isDestroyed()) e.win.close()
    this.windows.clear()
    this.clock = null
    this.clockKey = null
  }

  /** Tests only: pretend some of the joined screens were unplugged or plugged back in. */
  testScreens(n: number): void {
    if (!FAKE) return
    this.fakeConnected = Math.max(0, Math.min(FAKE, Math.round(n)))
    this.p.projector.reconcile()
  }

  // ---- windows

  /** Keep one clock for the video on screen, so every window can play its copy in step. */
  private tick(f: ProjectorFrame): void {
    const showing = f.slide && !f.clear && !f.black && !(f.logoScreen && f.logo) ? f.slide : null
    let file: string | null = null
    let key = ''
    let paused = false
    if (showing?.kind === 'video') {
      file = showing.file
      key = `slide|${file}|${f.restart}`
      paused = f.paused
    } else if (!f.black && !(f.logoScreen && f.logo) && !(showing && showing.kind === 'image') && f.theme.backgroundVideo) {
      file = f.theme.backgroundVideo
      key = `back|${file}`
    }
    this.clock = nextClock(this.clock, file, key, paused, Date.now(), this.clockKey)
    this.clockKey = file ? key : null
  }

  private boundsFor(d: Screen): Rectangle {
    if (FAKE) return d.bounds
    if (TEST_WINDOWED) {
      const i = Math.max(0, this.settings().displays.indexOf(d.id))
      return { x: d.bounds.x + 20 + i * 330, y: d.bounds.y + 420, width: 320, height: 180 }
    }
    return d.bounds
  }

  private open(d: Screen, tile: number | null): void {
    const win = new BrowserWindow({
      ...this.boundsFor(d),
      frame: false,
      show: false,
      backgroundColor: '#000000',
      skipTaskbar: true,
      autoHideMenuBar: true,
      title: 'Zamar Projector',
      webPreferences: {
        preload: path.join(__dirname, '../preload/projector.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false
      }
    })
    const entry: Entry = { win, displayId: d.id, tile, ready: false }
    this.windows.set(d.id, entry)
    win.setMenu(null)
    win.on('closed', () => {
      if (this.windows.get(d.id) === entry) {
        this.windows.delete(d.id)
        // Closed from outside (e.g. Alt+F4): bring it back, unless Zamar is closing.
        setTimeout(() => {
          if (!this.stopped) this.p.projector.reconcile()
        }, 300)
      }
    })
    // If a page crashes, reload it: the slide comes back with the next frame.
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) {
        entry.ready = false
        win.reload()
      }
    })
    win.once('ready-to-show', () => {
      this.place(win, d)
      win.showInactive()
    })
    this.p.loadPage(win, 'projector', { span: '1' })
  }

  private place(win: BrowserWindow, d: Screen): void {
    if (FAKE || TEST_WINDOWED) {
      win.setBounds(this.boundsFor(d))
      return
    }
    if (process.platform === 'darwin') win.setSimpleFullScreen(false)
    else win.setFullScreen(false)
    win.setBounds(d.bounds)
    if (process.platform === 'darwin') win.setSimpleFullScreen(true)
    else win.setFullScreen(true)
    win.setAlwaysOnTop(true, 'screen-saver')
  }
}

function sameBounds(a: Rectangle, b: Rectangle): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

export function setupSpan(p: LaterParts): LaterFeature {
  const span = new SpanManager(p)
  p.projector.setTakeover(span)
  const changed = () => {
    const info = span.info()
    p.broadcast('span:info', info)
    return info
  }
  // Reading is allowed while the Sunday lock is on; changing the set-up is not (":save", ":set…").
  p.handle('span:get', () => span.info())
  p.handle('span:save', (_e, patch: Partial<SpanSettings>) => {
    span.save(patch && typeof patch === 'object' ? patch : {})
    return changed()
  })
  p.handle('span:setLineup', (_e, on: boolean) => {
    span.setLineup(!!on)
    return changed()
  })
  // Hiding the line-up picture is always allowed, even under the Sunday lock: it puts the slides back.
  p.handle('span:hideLineup', () => {
    span.setLineup(false)
    return changed()
  })
  if (FAKE) {
    p.handle('span:testScreens', (_e, n: number) => {
      span.testScreens(Number(n))
      return changed()
    })
  }
  // Settings may open before the screens settle; the projector reconciles at start-up anyway.
  return {
    stop() {
      span.stopped = true
      p.projector.setTakeover(null)
    }
  }
}
