// Extra screens beside the big screen: the singers' screen and the livestream
// caption window. Each is one frameless window that follows its chosen display.

import { BrowserWindow, screen, type Display } from 'electron'
import path from 'node:path'

const TEST_WINDOWED = process.env.ZAMAR_TEST_WINDOWED_PROJECTOR === '1'

export interface OutputDeps {
  page: 'stage' | 'stream'
  preload: 'stage.js' | 'projector.js'
  title: string
  /** The channel frames are sent on. */
  channel: string
  loadPage(win: BrowserWindow, page: 'stage' | 'stream'): void
  wantOn(): boolean
  /** The display to fill, or null. */
  displayId(): number | null
  /** May it open as an ordinary window when no display is chosen? (the livestream window) */
  plainWindow: boolean
  /** Displays this window must keep off, e.g. the one the big screen is on. */
  avoid(): (number | null)[]
  frame(): unknown
  backgroundColor(): string
  onChange(): void
}

export class OutputWindow {
  private win: BrowserWindow | null = null
  private ready = false
  activeId: number | null = null
  private settle: NodeJS.Timeout | null = null

  constructor(private deps: OutputDeps) {
    const changed = () => {
      if (this.settle) clearTimeout(this.settle)
      this.settle = setTimeout(() => this.reconcile(), 900)
    }
    screen.on('display-added', changed)
    screen.on('display-removed', changed)
    screen.on('display-metrics-changed', changed)
  }

  get open(): boolean {
    return !!this.win && !this.win.isDestroyed()
  }

  private target(): Display | null {
    const id = this.deps.displayId()
    if (id == null || this.deps.avoid().includes(id)) return null
    const all = screen.getAllDisplays()
    const d = all.find((x) => x.id === id) ?? null
    // Never cover the only screen: the operator would have nothing left to click.
    if (d && all.length === 1 && !TEST_WINDOWED) return null
    return d
  }

  /** Make the window match the settings and the screens that are plugged in. */
  reconcile(): void {
    const t = this.target()
    const plain = !t && (this.deps.plainWindow || (TEST_WINDOWED && this.deps.displayId() == null))
    if (!this.deps.wantOn() || (!t && !plain)) {
      this.close()
    } else if (!this.open) {
      this.openOn(t)
    } else if ((t?.id ?? null) !== this.activeId) {
      this.close()
      this.openOn(t)
    } else if (t && !sameBounds(this.win!.getBounds(), t.bounds) && !TEST_WINDOWED) {
      this.place(this.win!, t)
    }
    this.deps.onChange()
  }

  private openOn(d: Display | null): void {
    this.ready = false
    const base = d?.bounds ?? screen.getPrimaryDisplay().workArea
    const win = new BrowserWindow({
      x: base.x + (d ? 0 : 80),
      y: base.y + (d ? 0 : 80),
      width: d ? base.width : 960,
      height: d ? base.height : 540,
      frame: !d,
      show: false,
      backgroundColor: this.deps.backgroundColor(),
      skipTaskbar: !!d,
      autoHideMenuBar: true,
      title: this.deps.title,
      webPreferences: {
        preload: path.join(__dirname, '../preload', this.deps.preload),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false
      }
    })
    this.win = win
    this.activeId = d?.id ?? null
    win.setMenu(null)
    win.on('closed', () => {
      if (this.win === win) {
        this.win = null
        this.activeId = null
        this.deps.onChange()
      }
    })
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) win.reload()
    })
    // The page's own title must not replace the window's: streaming programs find the window by its name.
    win.on('page-title-updated', (e) => e.preventDefault())
    win.once('ready-to-show', () => {
      if (d) this.place(win, d)
      win.showInactive()
    })
    this.deps.loadPage(win, this.deps.page)
  }

  private place(win: BrowserWindow, d: Display): void {
    if (TEST_WINDOWED) {
      win.setBounds({ x: d.bounds.x + 80, y: d.bounds.y + 80, width: 960, height: 540 })
      return
    }
    win.setBounds(d.bounds)
    if (process.platform === 'darwin') win.setSimpleFullScreen(true)
    else win.setFullScreen(true)
    win.setAlwaysOnTop(true, 'screen-saver')
  }

  close(): void {
    if (this.open) this.win!.close()
    this.win = null
    this.activeId = null
  }

  isContents(id: number): boolean {
    return this.open && this.win!.webContents.id === id
  }

  markReady(): void {
    this.ready = true
    this.send()
  }

  send(): void {
    if (this.open && this.ready) this.win!.webContents.send(this.deps.channel, this.deps.frame())
  }

  /** For tests and screenshots. */
  window(): BrowserWindow | null {
    return this.open ? this.win : null
  }
}

function sameBounds(a: Electron.Rectangle, b: Electron.Rectangle): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}
