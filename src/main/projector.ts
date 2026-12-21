// The full-screen projector window: which display it is on, and keeping it
// there when cables are unplugged, projectors sleep or screens change.

import { BrowserWindow, screen, type Display } from 'electron'
import path from 'node:path'
import type { DisplayInfo, DisplayStatus, ProjectorFrame } from '../shared/types'

/** For automated tests on a machine with one screen: show the projector as a small window. */
const TEST_WINDOWED = process.env.ZAMAR_TEST_WINDOWED_PROJECTOR === '1'

export interface ProjectorDeps {
  loadPage(win: BrowserWindow, page: 'projector'): void
  getChosen(): number | null
  setChosen(id: number): void
  wantOn(): boolean
  setWantOn(on: boolean): void
  frame(): ProjectorFrame
  onStatus(s: DisplayStatus): void
}

/**
 * Something that shows the big screen in place of the one window, e.g. several
 * screens joined into one wide picture (src/main/later/span.ts). The single-screen
 * path below stays exactly as it was whenever no takeover is active.
 */
export interface ProjectorTakeover {
  /** True when it should show the big screen now (asked at every reconcile). */
  active(): boolean
  /** Open, move or close its windows; `wantOn` is the person's on/off switch. */
  reconcile(wantOn: boolean): void
  send(): void
  owns(contentsId: number): boolean
  ready(contentsId: number): void
  /** The status, adjusted for what it shows. */
  status(base: DisplayStatus): DisplayStatus
  close(): void
}

export class ProjectorManager {
  private takeover: ProjectorTakeover | null = null
  private win: BrowserWindow | null = null
  private ready = false
  private activeId: number | null = null
  private settleTimer: NodeJS.Timeout | null = null

  constructor(private deps: ProjectorDeps) {
    const changed = () => this.scheduleReconcile()
    screen.on('display-added', changed)
    screen.on('display-removed', changed)
    screen.on('display-metrics-changed', changed)
  }

  displays(): DisplayInfo[] {
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: d.label || `Screen ${i + 1}`,
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor),
      primary: d.id === primary
    }))
  }

  /** The display the projector should use: the chosen one if connected, else any non-primary display. */
  target(): Display | null {
    const all = screen.getAllDisplays()
    const chosen = this.deps.getChosen()
    const byChoice = all.find((d) => d.id === chosen)
    if (byChoice) return byChoice
    const primary = screen.getPrimaryDisplay().id
    return all.find((d) => d.id !== primary) ?? (TEST_WINDOWED ? all[0] : null)
  }

  /** Hand the big screen to (or take it back from) a takeover. */
  setTakeover(t: ProjectorTakeover | null): void {
    this.takeover?.close()
    this.takeover = t
  }

  /** Is a takeover showing the big screen right now? */
  private takenOver(): boolean {
    try {
      return !!this.takeover?.active()
    } catch {
      // A broken takeover must never stop the big screen: fall back to the one window.
      return false
    }
  }

  status(): DisplayStatus {
    const base = this.ownStatus()
    if (this.takenOver()) {
      try {
        return this.takeover!.status(base)
      } catch {
        return base
      }
    }
    return base
  }

  private ownStatus(): DisplayStatus {
    const t = this.target()
    const size = t ? t.size : { width: 1920, height: 1080 }
    return {
      displays: this.displays(),
      chosenId: this.deps.getChosen(),
      activeId: this.win && !this.win.isDestroyed() ? this.activeId : null,
      projectorOn: !!this.win && !this.win.isDestroyed(),
      stage: { width: size.width, height: size.height }
    }
  }

  private scheduleReconcile(): void {
    // Screens report several changes in a burst; wait for them to settle.
    if (this.settleTimer) clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => this.reconcile(), 700)
  }

  /** Make the window match what the user wants and what screens exist. */
  reconcile(): void {
    const want = this.deps.wantOn()
    if (this.takenOver()) {
      this.closeWindow()
      try {
        this.takeover!.reconcile(want)
        this.deps.onStatus(this.status())
        return
      } catch {
        // Fall through to the one window.
        this.takeover!.close()
      }
    } else {
      this.takeover?.close()
    }
    const t = this.target()
    // Only open on a separate screen: on a single screen the operator would be covered.
    const onlyPrimary = TEST_WINDOWED ? !t : t ? t.id === screen.getPrimaryDisplay().id && screen.getAllDisplays().length === 1 : true
    if (!want || !t || onlyPrimary) {
      this.closeWindow()
    } else if (!this.win || this.win.isDestroyed()) {
      this.openOn(t)
    } else if (this.activeId !== t.id || !sameBounds(this.win.getBounds(), t.bounds)) {
      this.moveTo(t)
    }
    this.deps.onStatus(this.status())
  }

  private openOn(d: Display): void {
    this.ready = false
    const win = new BrowserWindow({
      x: d.bounds.x,
      y: d.bounds.y,
      width: d.bounds.width,
      height: d.bounds.height,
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
    this.win = win
    this.activeId = d.id
    win.setMenu(null)
    win.on('closed', () => {
      if (this.win === win) {
        this.win = null
        this.activeId = null
        this.deps.onStatus(this.status())
      }
    })
    // If the projector page crashes, reload it: the slide comes back from live state.
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) win.reload()
    })
    win.once('ready-to-show', () => {
      this.place(win, d)
      win.showInactive()
    })
    this.deps.loadPage(win, 'projector')
  }

  private place(win: BrowserWindow, d: Display): void {
    if (TEST_WINDOWED) {
      win.setBounds({ x: d.bounds.x + 40, y: d.bounds.y + 40, width: 960, height: 540 })
      return
    }
    win.setBounds(d.bounds)
    if (process.platform === 'darwin') {
      win.setSimpleFullScreen(true)
    } else {
      win.setFullScreen(true)
    }
    win.setAlwaysOnTop(true, 'screen-saver')
  }

  private moveTo(d: Display): void {
    const win = this.win!
    if (process.platform === 'darwin') win.setSimpleFullScreen(false)
    else win.setFullScreen(false)
    this.activeId = d.id
    win.setBounds(d.bounds)
    this.place(win, d)
  }

  private closeWindow(): void {
    if (this.win && !this.win.isDestroyed()) this.win.close()
    this.win = null
    this.activeId = null
  }

  /** A big-screen page finished loading; `contentsId` says which (a takeover may have several). */
  markReady(contentsId?: number): void {
    if (contentsId !== undefined && this.takeover?.owns(contentsId)) {
      this.takeover.ready(contentsId)
      return
    }
    this.ready = true
    this.send()
  }

  send(): void {
    if (this.takenOver()) {
      this.takeover!.send()
      return
    }
    if (this.win && !this.win.isDestroyed() && this.ready) this.win.webContents.send('projector:frame', this.deps.frame())
  }

  choose(id: number): void {
    this.deps.setChosen(id)
    this.deps.setWantOn(true)
    this.reconcile()
  }

  setOn(on: boolean): void {
    this.deps.setWantOn(on)
    this.reconcile()
  }

  isProjectorContents(id: number): boolean {
    if (this.takeover?.owns(id)) return true
    return !!this.win && !this.win.isDestroyed() && this.win.webContents.id === id
  }

  destroy(): void {
    this.takeover?.close()
    this.closeWindow()
  }
}

function sameBounds(a: Electron.Rectangle, b: Electron.Rectangle): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}
