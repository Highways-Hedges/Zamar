// The built-in web browser for finding pictures on any site, Google Images
// included. Google closed its image search service to new apps, so instead the
// person searches Google as normal, and Zamar adds a "Use this picture" button
// and a right-click choice that save the picture into the church's collection.

import { BaseWindow, Menu, WebContentsView, nativeTheme, session as electronSession, type Session } from 'electron'
import path from 'node:path'
import type { BrowserState } from '../shared/types'
import { windowBackground } from '../shared/look'
import type { UiMode, WordKey } from '../shared/words'
import { word } from '../shared/words'

export const TOOLBAR_HEIGHT = 92

export interface PicturePick {
  src: string
  alt: string
  pageUrl: string
  pageTitle: string
}

export interface WebFinderDeps {
  mode(): UiMode
  loadToolbar(view: WebContentsView, mode: UiMode): void
  /** Download and save a picture. Resolves with its name, or throws a message for the person. */
  save(pick: PicturePick, session: Session): Promise<string>
}

/** Turn what was typed in the address box into an address: a web address, or a Google Images search. */
export function addressFor(text: string): string {
  const t = text.trim()
  if (!t) return googleImages('')
  if (/^https?:\/\//i.test(t)) return t
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) && !/\s/.test(t)) return `https://${t}`
  return googleImages(t)
}

export function googleImages(q: string): string {
  return q.trim() ? `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q.trim())}` : 'https://images.google.com/'
}

// Runs inside the web page: the biggest picture that can be seen, which on
// Google Images is the large preview of the picture that was clicked.
const LARGEST_PICTURE = `(() => {
  let best = null, area = 0
  for (const img of Array.from(document.images)) {
    const src = img.currentSrc || img.src
    if (!src || img.naturalWidth < 120 || img.naturalHeight < 80) continue
    const r = img.getBoundingClientRect()
    const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0))
    const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))
    const s = getComputedStyle(img)
    if (s.visibility === 'hidden' || s.opacity === '0') continue
    if (w * h > area) { area = w * h; best = { src, alt: img.alt || '' } }
  }
  return best
})()`

export class WebFinder {
  private win: BaseWindow | null = null
  private toolbar: WebContentsView | null = null
  private page: WebContentsView | null = null
  private message = ''
  private messageKind: BrowserState['messageKind'] = ''
  private busy = false

  constructor(private deps: WebFinderDeps) {}

  private t(key: WordKey, vars?: Record<string, string | number>): string {
    return word(this.deps.mode(), key, vars)
  }

  isToolbar(id: number): boolean {
    return !!this.toolbar && !this.toolbar.webContents.isDestroyed() && this.toolbar.webContents.id === id
  }

  open(q: string): void {
    const url = q ? googleImages(q) : googleImages('')
    if (this.win && !this.win.isDestroyed()) {
      if (q) void this.page?.webContents.loadURL(url)
      this.win.show()
      this.win.focus()
      return
    }
    const ses = electronSession.fromPartition('persist:zamar-web')
    // Web pages get nothing from this computer: no camera, location, notifications or downloads.
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
    ses.setPermissionCheckHandler(() => false)
    ses.on('will-download', (e) => e.preventDefault())

    const win = new BaseWindow({ width: 1200, height: 860, minWidth: 720, minHeight: 480, title: this.t('web.windowTitle'), backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors) })
    const toolbar = new WebContentsView({
      webPreferences: { preload: path.join(__dirname, '../preload/browser.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
    const page = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true } })
    win.contentView.addChildView(page)
    win.contentView.addChildView(toolbar)
    this.win = win
    this.toolbar = toolbar
    this.page = page
    const layout = () => {
      const { width, height } = win.getContentBounds()
      toolbar.setBounds({ x: 0, y: 0, width, height: TOOLBAR_HEIGHT })
      page.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width, height: Math.max(0, height - TOOLBAR_HEIGHT) })
    }
    layout()
    win.on('resize', layout)
    win.on('closed', () => {
      if (!page.webContents.isDestroyed()) page.webContents.close()
      if (!toolbar.webContents.isDestroyed()) toolbar.webContents.close()
      this.win = null
      this.toolbar = null
      this.page = null
    })

    const wc = page.webContents
    // Links that would open a new window open here instead.
    wc.setWindowOpenHandler(({ url: target }) => {
      if (/^https?:/i.test(target)) void wc.loadURL(target)
      return { action: 'deny' }
    })
    wc.on('will-navigate', (e, target) => {
      if (!/^https?:/i.test(target)) e.preventDefault()
    })
    for (const ev of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated'] as const) {
      wc.on(ev as 'did-start-loading', () => this.sendState())
    }
    wc.on('context-menu', (_e, params) => {
      if (params.mediaType !== 'image' || !params.srcURL) return
      const menu = Menu.buildFromTemplate([
        {
          label: this.t('web.useThis'),
          click: () => void this.save({ src: params.srcURL, alt: (params as { altText?: string }).altText ?? params.titleText ?? '', pageUrl: wc.getURL(), pageTitle: wc.getTitle() })
        }
      ])
      menu.popup({ window: win })
    })
    toolbar.webContents.once('did-finish-load', () => this.sendState())
    this.deps.loadToolbar(toolbar, this.deps.mode())
    void wc.loadURL(url)
  }

  state(): BrowserState {
    const wc = this.page?.webContents
    const live = wc && !wc.isDestroyed()
    return {
      url: live ? wc.getURL() : '',
      title: live ? wc.getTitle() : '',
      canBack: live ? wc.navigationHistory.canGoBack() : false,
      canForward: live ? wc.navigationHistory.canGoForward() : false,
      loading: live ? wc.isLoading() : false,
      message: this.message,
      messageKind: this.messageKind
    }
  }

  private sendState(): void {
    if (this.toolbar && !this.toolbar.webContents.isDestroyed()) this.toolbar.webContents.send('browser:state', this.state())
  }

  private note(message: string, kind: BrowserState['messageKind']): void {
    this.message = message
    this.messageKind = kind
    this.sendState()
  }

  go(text: string): void {
    if (this.page) void this.page.webContents.loadURL(addressFor(text))
  }

  back(): void {
    if (this.page?.webContents.navigationHistory.canGoBack()) this.page.webContents.navigationHistory.goBack()
  }

  forward(): void {
    if (this.page?.webContents.navigationHistory.canGoForward()) this.page.webContents.navigationHistory.goForward()
  }

  reload(): void {
    this.page?.webContents.reload()
  }

  /** The toolbar's "Use this picture" button: take the biggest picture on show. */
  async useLargest(): Promise<void> {
    const wc = this.page?.webContents
    if (!wc || wc.isDestroyed()) return
    const found = (await wc.executeJavaScript(LARGEST_PICTURE, true).catch(() => null)) as { src: string; alt: string } | null
    if (!found) {
      this.note(this.t('web.noPicture'), 'error')
      return
    }
    await this.save({ src: found.src, alt: found.alt, pageUrl: wc.getURL(), pageTitle: wc.getTitle() })
  }

  private async save(pick: PicturePick): Promise<void> {
    if (this.busy || !this.page) return
    this.busy = true
    this.note(this.t('web.saving'), '')
    try {
      const name = await this.deps.save(pick, this.page.webContents.session)
      this.note(this.t('web.saved', { name }), 'ok')
    } catch (e) {
      this.note(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      this.busy = false
    }
  }

  close(): void {
    if (this.win && !this.win.isDestroyed()) this.win.close()
  }
}
