import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, net, protocol, shell, type Session, type WebContentsView } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import {
  DEFAULT_LOGO,
  DEFAULT_THEME,
  EMPTY_KEYS,
  type AiPicture,
  type AiProvider,
  type CropRect,
  type FoundPicture,
  type FreeProvider,
  type LogoSettings,
  type ItemRef,
  type LiveState,
  type MediaInfo,
  type MediaPatch,
  type PictureKeys,
  type PresentItem,
  type ProjectorFrame,
  type SongInput,
  type Theme,
  type ImportPickKind,
  type ImportOptions,
  type ImportPreview,
  type DisplayStatus
} from '../shared/types'
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, mediaUrl as sharedMediaUrl, mimeOf, parseRange, VIDEO_EXTENSIONS } from '../shared/media'
import { addMedia, addMediaFile, decodeDataUrl, getMedia, listMedia, MAX_DOWNLOAD, pictureExtension, removeMedia, replaceMediaFile, storeBytes, updateMedia } from './media'
import { AI_STYLES, aiPrompt, allowedPictureHost, creditLine, KEY_LINKS, makeAiPicture, NeedsKeyError, searchFree, ServiceError, trackUnsplashDownload, type AiStyle, type Fetch } from './finder'
import { WebFinder, type PicturePick } from './webfinder'
import { openLibrary, dailyBackup, getSetting, setSetting, type Library } from './library'
import { BibleStore } from './bibles'
import { deleteSong, getSong, restoreVersion, saveSong, searchSongs, songHistory } from './songs'
import { buildItem } from './items'
import { LiveController } from './live'
import { ProjectorManager } from './projector'
import { Extras } from './extras'
import { Importer, PRESENTATION_EXTENSIONS, readFiles } from './import'
import { SONG_EXTENSIONS } from './importers/songs'
import { APP_EXTENSIONS } from './importers/apps'
import { closeConverter, pictureTools, setConvertPageLoader, slidePictures, toPptx } from './slide-pictures'
import { deletePresentation, renamePresentation, searchPresentations } from './presentations'
import * as services from './services'
import { onTranslationChange, word, type UiMode, type WordKey } from '../shared/words'
import { windowBackground } from '../shared/look'
import { setupV1, type V1 } from './v1'
import { setupV1b } from './v1b'
import { setupLater } from './later'
import { setupNext } from './next'
import { openAddonFromOutside } from './later/addons'
import type { LaterFeature } from './later/parts'
import { setupV2, type V2 } from './v2'
import { cleanSteps } from '../shared/chords'
import { setupSongUse } from './song-usage'
import { serviceOfItem } from './song-usage-db'
import { createSafety, type Safety } from './safety'
import { setupV1a, type V1a } from './v1a'
import { slideWithoutBackground, withoutBackground } from '../shared/v1a'
import { roomOverlay } from '../shared/safety'

protocol.registerSchemesAsPrivileged([{ scheme: 'zamar-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

if (!app.requestSingleInstanceLock()) app.quit()

let lib: Library
let bibles: BibleStore
let live: LiveController
let projector: ProjectorManager
/** Transitions, the singers' screen, the livestream caption and the contrast guard. */
let extras: Extras
let v1b: { stop(): void } | undefined
let next: { stop(): void } | undefined
let importer: Importer
let operator: BrowserWindow | null = null
let webFinder: WebFinder
let safety: Safety
/** A service file opened before Zamar was ready (macOS sends this very early). */
let openEarly: string | null = null
let recovered = false
let runningMarker = ''
let v1: V1 | null = null
let later: LaterFeature | null = null
let v2: V2 | null = null
let songUse: ReturnType<typeof setupSongUse> | null = null
/** Typed slides, saved looks, rehearse, tags, clear background, fix for today (src/main/v1a.ts). */
let v1a: V1a | null = null

function loadPage(win: BrowserWindow | WebContentsView, page: 'operator' | 'projector' | 'browser' | 'convert' | 'stage' | 'stream', query: Record<string, string> = {}): void {
  const dev = process.env.ELECTRON_RENDERER_URL
  const wc = win.webContents
  const qs = new URLSearchParams(query).toString()
  if (dev) void wc.loadURL(`${dev}/${page}/index.html${qs ? '?' + qs : ''}`)
  else void wc.loadFile(path.join(__dirname, `../renderer/${page}/index.html`), { query })
}

function theme(): Theme {
  return { ...DEFAULT_THEME, ...getSetting<Partial<Theme>>(lib, 'theme', {}) }
}

function mediaUrl(file: string | null): string | null {
  return file ? sharedMediaUrl(file) : null
}

function pictureKeys(): PictureKeys {
  return { ...EMPTY_KEYS, ...getSetting<Partial<PictureKeys>>(lib, 'pictureKeys', {}) }
}

/** Internet requests go through Electron, so the computer's proxy settings are used. */
const netFetch: Fetch = (url, init) => net.fetch(url, init as RequestInit)

/** A message for the person when a picture service fails. */
function serviceMessage(e: unknown): Error {
  if (e instanceof NeedsKeyError) return new Error(`needs-key:${e.provider}`)
  if (e instanceof ServiceError) {
    if (e.status === 0) return new Error(t('finder.offline'))
    if (e.status === 401 || e.status === 403) return new Error(t('finder.badKey'))
    if (e.status === 402 || e.status === 429) return new Error(t('finder.tooMany'))
    return new Error(t('finder.failed'))
  }
  return e instanceof Error ? e : new Error(String(e))
}

/** Download a picture from the internet, at most MAX_DOWNLOAD bytes, and store it. */
async function downloadPicture(url: string, fetcher: Fetch, headers: Record<string, string> = {}): Promise<string> {
  if (url.startsWith('data:')) {
    const d = decodeDataUrl(url)
    if (!d) throw new Error(t('web.notPicture'))
    return storeBytes(lib.mediaDir, d.bytes, d.ext)
  }
  if (!allowedPictureHost(url)) throw new Error(t('web.notPicture'))
  let res: Response
  try {
    res = await fetcher(url, { headers })
  } catch {
    throw new Error(t('finder.offline'))
  }
  if (!res.ok) throw new Error(t('finder.failed'))
  const size = Number(res.headers.get('content-length') ?? 0)
  if (size > MAX_DOWNLOAD) throw new Error(t('web.tooBig'))
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.length > MAX_DOWNLOAD) throw new Error(t('web.tooBig'))
  const ext = pictureExtension(res.headers.get('content-type'), bytes)
  if (!ext) throw new Error(t('web.notPicture'))
  return storeBytes(lib.mediaDir, bytes, ext)
}

function mediaAdded(m: MediaInfo): MediaInfo {
  broadcast('media:added', m)
  return m
}

/** AI pictures made but not saved yet; only the latest batch is kept. */
const aiCache = new Map<string, { bytes: Uint8Array; ext: string; provider: AiProvider; prompt: string }>()

function logo(): LogoSettings {
  return { ...DEFAULT_LOGO, ...getSetting<Partial<LogoSettings>>(lib, 'logo', {}) }
}

function uiMode(): UiMode | null {
  const m = getSetting<string | null>(lib, 'ui.mode', null)
  return m === 'simple' || m === 'pro' ? m : null
}

/** A word for a system dialog, in the person's chosen wording. */
function t(key: WordKey, vars?: Record<string, string | number>): string {
  return word(uiMode() ?? 'simple', key, vars)
}

/** Copy a picture into the library's media folder, named by its contents. Returns the file name. */
function storeMedia(src: string): string {
  const data = fs.readFileSync(src)
  const name = createHash('sha256').update(data).digest('hex').slice(0, 32) + path.extname(src).toLowerCase()
  const dest = path.join(lib.mediaDir, name)
  if (!fs.existsSync(dest)) fs.writeFileSync(dest, data)
  return name
}

function frame(): ProjectorFrame {
  return { ...baseFrame(), ...extras.frameExtras(), ...v2?.frame() }
}

function baseFrame(): ProjectorFrame {
  // While rehearsing, the big screen keeps what it had (src/main/v1a.ts).
  const s = live.onAir()
  const own = s.item?.theme ?? theme()
  const th = s.noBackground ? withoutBackground(own) : own
  const lg = logo()
  const logoUrl = mediaUrl(lg.file)
  const content = s.item?.slides[s.index]?.content ?? null
  return {
    slide: s.noBackground ? slideWithoutBackground(content) : content,
    black: s.black,
    clear: s.clear,
    theme: th,
    backgroundUrl: mediaUrl(th.backgroundImage),
    logo: logoUrl ? { url: logoUrl, settings: lg } : null,
    logoScreen: s.logo && !!logoUrl,
    paused: !!s.paused,
    restart: s.restart ?? 0,
    // A message for the singers' screen only stays off the big screen.
    overlay: roomOverlay(safety.overlay.state)
  }
}

function broadcast(channel: string, payload: unknown): void {
  // Only the main window listens; the projector gets whole frames, the web browser its own state.
  if (operator && !operator.isDestroyed()) operator.webContents.send(channel, payload)
}

function bundledBiblesDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'bibles') : path.join(app.getAppPath(), 'resources', 'bibles')
}

/** Rebuild the live item from the database, e.g. after its song was edited or the theme changed. */
function refreshLive(): void {
  const item = live.state.item
  if (!item) return
  const rebuilt = buildItem(lib.db, bibles, item.ref, theme())
  if (rebuilt) live.refreshItem(rebuilt)
}

function createOperator(): void {
  operator = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    // The look was told to the computer in setupV1, so this already answers for light, dark or "same as the computer".
    backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors),
    title: 'Zamar',
    webPreferences: {
      preload: path.join(__dirname, '../preload/operator.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  operator.once('ready-to-show', () => operator?.show())
  operator.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  operator.on('closed', () => {
    operator = null
    // Closing the operator window ends the session, projector included.
    app.quit()
  })
  loadPage(operator, 'operator')
}

/** The menu bar, in the chosen language and wording. Built again when either changes. */
function buildMenu(): void {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: t('menu.file'),
      submenu: [
        { label: t('menu.openLibrary'), click: () => void shell.openPath(lib.root) },
        { type: 'separator' },
        isMac ? { role: 'close', label: t('menu.close') } : { role: 'quit', label: t('menu.quit') }
      ]
    },
    {
      label: t('menu.edit'),
      submenu: [
        { role: 'undo', label: t('menu.undo') },
        { role: 'redo', label: t('menu.redo') },
        { type: 'separator' },
        { role: 'cut', label: t('menu.cut') },
        { role: 'copy', label: t('menu.copy') },
        { role: 'paste', label: t('menu.paste') },
        { role: 'selectAll', label: t('menu.selectAll') }
      ]
    },
    {
      label: t('menu.view'),
      submenu: [
        { role: 'resetZoom', label: t('menu.resetZoom') },
        { role: 'zoomIn', label: t('menu.zoomIn') },
        { role: 'zoomOut', label: t('menu.zoomOut') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: t('menu.fullScreen') },
        { role: 'toggleDevTools', label: t('menu.devTools') }
      ]
    },
    {
      label: t('menu.window'),
      submenu: [{ role: 'minimize', label: t('menu.minimize') }, ...(isMac ? [{ role: 'zoom' as const }, { type: 'separator' as const }, { role: 'front' as const }] : [{ role: 'close' as const, label: t('menu.close') }])]
    },
    {
      role: 'help',
      label: t('menu.help'),
      submenu: [{ label: t('menu.github'), click: () => void shell.openExternal('https://github.com/Highways-Hedges/Zamar') }]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function registerIpc(): void {
  // Through the Sunday lock: actions that change things are refused while it is on.
  const h = safety.handle
  // songs
  h('songs:search', (_e, q: string) => searchSongs(lib.db, q))
  h('songs:get', (_e, id: number) => getSong(lib.db, id))
  h('songs:save', (_e, s: SongInput) => {
    const saved = saveSong(lib.db, s)
    if (live.state.item?.ref.kind === 'song' && live.state.item.ref.songId === saved.id) refreshLive()
    return saved
  })
  h('songs:remove', (_e, id: number) => deleteSong(lib.db, id))
  h('songs:history', (_e, id: number) => songHistory(lib.db, id))
  // The band's key: a small change made during the service, so it is allowed while locked (like fixing a typo).
  h('songs:moveKey', (_e, id: number, steps: number) => {
    const song = getSong(lib.db, Number(id))
    if (!song) return null
    const saved = saveSong(lib.db, { ...song, transpose: cleanSteps(song.transpose + Number(steps || 0)) })
    if (live.state.item?.ref.kind === 'song' && live.state.item.ref.songId === saved.id) refreshLive()
    return saved
  })
  h('songs:restore', (_e, versionId: number) => {
    const s = restoreVersion(lib.db, versionId)
    refreshLive()
    return s
  })
  // bibles
  h('bibles:list', () => bibles.list())
  h('bibles:query', (_e, id: string, q: string) => bibles.query(id, q))
  h('bibles:remove', (_e, id: string) => bibles.remove(id))
  // items
  h('items:build', (_e, ref: ItemRef) => buildItem(lib.db, bibles, ref, theme()))
  // slide shows
  h('presentations:search', (_e, q: string) => searchPresentations(lib.db, q))
  h('presentations:rename', (_e, id: number, title: string) => {
    renamePresentation(lib.db, id, title)
    refreshLive()
  })
  h('presentations:remove', (_e, id: number) => deletePresentation(lib.db, id))
  // services
  h('services:list', () => services.listServices(lib.db))
  h('services:create', (_e, name: string) => services.createService(lib.db, name))
  h('services:rename', (_e, id: number, name: string) => services.renameService(lib.db, id, name))
  h('services:remove', (_e, id: number) => services.deleteService(lib.db, id))
  h('services:items', (_e, id: number) => services.serviceItems(lib.db, id))
  h('services:add', (_e, id: number, ref: ItemRef, title: string) => services.addServiceItem(lib.db, id, ref, title))
  h('services:move', (_e, itemId: number, delta: number) => services.moveServiceItem(lib.db, itemId, delta))
  h('services:removeItem', (_e, itemId: number) => services.removeServiceItem(lib.db, itemId))
  // live
  h('live:get', () => live.state)
  h('live:show', (_e, item: PresentItem, index: number, serviceItemId: number | null) => live.show(item, index, serviceItemId))
  h('live:go', (_e, index: number) => live.go(index))
  h('live:step', (_e, delta: number) => live.step(delta))
  h('live:black', (_e, on: boolean) => live.setBlack(on))
  h('live:clear', (_e, on: boolean) => live.setClear(on))
  h('live:logo', (_e, on: boolean) => live.setLogo(on && !!logo().file))
  h('live:paused', (_e, paused: boolean) => live.setPaused(!!paused))
  h('live:restart', () => live.restartMedia())
  // displays
  h('displays:status', () => projector.status())
  h('displays:choose', (_e, id: number) => projector.choose(id))
  h('displays:projector', (_e, on: boolean) => projector.setOn(on))
  // settings
  h('settings:theme', () => theme())
  h('settings:setTheme', (_e, t: Theme) => {
    const next = { ...theme(), ...t }
    next.backgroundDim = Math.max(0, Math.min(80, Math.round(Number(next.backgroundDim) || 0)))
    next.safeBottom = Math.max(0, Math.min(25, Math.round(Number(next.safeBottom) || 0)))
    next.contrastGuard = next.contrastGuard !== false
    setSetting(lib, 'theme', next)
    themeChanged()
    return theme()
  })
  h('settings:pickBackground', async () => {
    const res = await dialog.showOpenDialog(operator!, {
      title: t('settings.pickBackgroundTitle'),
      properties: ['openFile'],
      filters: [{ name: t('settings.pictures'), extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
    })
    if (res.canceled || !res.filePaths[0]) return theme()
    setSetting(lib, 'theme', { ...theme(), backgroundImage: storeMedia(res.filePaths[0]), backgroundVideo: null })
    themeChanged()
    return theme()
  })
  h('settings:clearBackground', () => {
    setSetting(lib, 'theme', { ...theme(), backgroundImage: null, backgroundVideo: null })
    themeChanged()
    return theme()
  })
  // church logo
  h('settings:logo', () => logo())
  h('settings:setLogo', (_e, patch: Partial<LogoSettings>) => {
    const cur = logo()
    const next = { ...cur, ...patch, file: cur.file }
    if (!['tl', 'tc', 'tr', 'bl', 'bc', 'br'].includes(next.position)) next.position = cur.position
    if (!['s', 'm', 'l'].includes(next.size)) next.size = cur.size
    next.opacity = Math.max(20, Math.min(100, Math.round(Number(next.opacity) || DEFAULT_LOGO.opacity)))
    setSetting(lib, 'logo', next)
    return logoChanged()
  })
  h('settings:pickLogo', async () => {
    const res = await dialog.showOpenDialog(operator!, {
      title: t('logo.pickTitle'),
      properties: ['openFile'],
      filters: [{ name: t('settings.pictures'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }]
    })
    if (res.canceled || !res.filePaths[0]) return logo()
    setSetting(lib, 'logo', { ...logo(), file: storeMedia(res.filePaths[0]), show: true })
    return logoChanged()
  })
  h('settings:removeLogo', () => {
    setSetting(lib, 'logo', { ...logo(), file: null })
    if (live.state.logo) live.setLogo(false)
    return logoChanged()
  })
  // simple or pro wording
  h('settings:mode', () => uiMode())
  h('settings:setMode', (_e, m: UiMode) => {
    const mode: UiMode = m === 'pro' ? 'pro' : 'simple'
    setSetting(lib, 'ui.mode', mode)
    v1?.wordsChanged()
    buildMenu()
    v2?.wordsChanged()
    return mode
  })
  // pictures, videos and sound
  h('media:list', (_e, q: string) => listMedia(lib.db, String(q ?? '')))
  h('media:get', (_e, id: number) => getMedia(lib.db, id))
  h('media:pick', async () => {
    const res = await dialog.showOpenDialog(operator!, {
      title: t('media.pickTitle'),
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: t('media.pickFilter'), extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS] },
        { name: t('settings.pictures'), extensions: IMAGE_EXTENSIONS },
        { name: t('media.videos'), extensions: VIDEO_EXTENSIONS },
        { name: t('media.sounds'), extensions: AUDIO_EXTENSIONS }
      ]
    })
    if (res.canceled) return []
    return res.filePaths.map((f) => addMediaFile(lib.db, lib.mediaDir, f)).filter((m): m is MediaInfo => !!m)
  })
  h('media:update', (_e, id: number, patch: MediaPatch) => {
    const m = updateMedia(lib.db, id, patch)
    mediaChanged(id)
    return m
  })
  h('media:remove', (_e, id: number) => removeMedia(lib.db, id))
  h('media:crop', (_e, id: number, rect: CropRect) => {
    const m = getMedia(lib.db, id)
    if (!m || m.kind !== 'image') return null
    const img = nativeImage.createFromPath(path.join(lib.mediaDir, m.file))
    if (img.isEmpty()) throw new Error(t('crop.cannot'))
    const size = img.getSize()
    const r = {
      x: Math.max(0, Math.min(size.width - 1, Math.round(rect.x))),
      y: Math.max(0, Math.min(size.height - 1, Math.round(rect.y))),
      width: 0,
      height: 0
    }
    r.width = Math.max(1, Math.min(size.width - r.x, Math.round(rect.width)))
    r.height = Math.max(1, Math.min(size.height - r.y, Math.round(rect.height)))
    const cropped = img.crop(r)
    const png = m.file.toLowerCase().endsWith('.png')
    const bytes = png ? cropped.toPNG() : cropped.toJPEG(92)
    const file = storeBytes(lib.mediaDir, bytes, png ? 'png' : 'jpg')
    const next = replaceMediaFile(lib.db, id, file)
    mediaChanged(id)
    return next
  })
  h('media:background', (_e, id: number) => {
    const m = getMedia(lib.db, id)
    if (m?.kind === 'image') setSetting(lib, 'theme', { ...theme(), backgroundImage: m.file, backgroundVideo: null })
    else if (m?.kind === 'video') setSetting(lib, 'theme', { ...theme(), backgroundVideo: m.file })
    themeChanged()
    return theme()
  })
  // picture finder
  h('finder:keys', () => pictureKeys())
  h('finder:setKeys', (_e, patch: Partial<PictureKeys>) => {
    const next = { ...pictureKeys() }
    for (const k of Object.keys(EMPTY_KEYS) as (keyof PictureKeys)[]) if (typeof patch[k] === 'string') next[k] = patch[k]!.trim()
    setSetting(lib, 'pictureKeys', next)
    return next
  })
  h('finder:search', async (_e, provider: FreeProvider, q: string, page: number) => {
    try {
      return await searchFree(netFetch, provider, String(q ?? ''), Number(page) || 1, pictureKeys())
    } catch (e) {
      throw serviceMessage(e)
    }
  })
  h('finder:save', async (_e, p: FoundPicture) => {
    const file = await downloadPicture(p.url, netFetch, { 'User-Agent': 'Zamar/0.3 (https://github.com/Highways-Hedges/Zamar)' })
    void trackUnsplashDownload(netFetch, p, pictureKeys())
    return mediaAdded(
      addMedia(lib.db, { file, kind: 'image', name: p.title.slice(0, 120), source: 'free', licence: p.licence, credit: creditLine(p), sourceUrl: p.creatorUrl || p.pageUrl, freeToUse: true })
    )
  })
  h('finder:browser', (_e, q: string) => webFinder.open(String(q ?? '')))
  h('finder:ai', async (_e, provider: AiProvider, description: string, count: number, style: AiStyle = 'photo') => {
    const prompt = aiPrompt(String(description ?? ''), AI_STYLES.includes(style) ? style : 'photo')
    const n = Math.max(1, Math.min(4, Math.round(Number(count) || 4)))
    aiCache.clear()
    const results = await Promise.allSettled(
      Array.from({ length: n }, () => makeAiPicture(netFetch, provider, prompt, Math.floor(Math.random() * 2_000_000_000), pictureKeys()))
    )
    const out: AiPicture[] = []
    for (const r of results) {
      if (r.status !== 'fulfilled') continue
      const ext = pictureExtension(r.value.contentType, r.value.bytes)
      if (!ext) continue
      const id = randomUUID()
      aiCache.set(id, { bytes: r.value.bytes, ext, provider, prompt: String(description ?? '') })
      out.push({ id, provider, prompt: String(description ?? ''), dataUrl: `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${Buffer.from(r.value.bytes).toString('base64')}` })
    }
    if (!out.length) {
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined
      throw serviceMessage(failed?.reason ?? new Error(t('finder.failed')))
    }
    return out
  })
  h('finder:saveAi', (_e, id: string, name: string) => {
    const pic = aiCache.get(id)
    if (!pic) throw new Error(t('finder.failed'))
    const file = storeBytes(lib.mediaDir, pic.bytes, pic.ext)
    const service = pic.provider === 'pollinations' ? 'Pollinations' : 'Cloudflare'
    return mediaAdded(
      addMedia(lib.db, {
        file,
        kind: 'image',
        name: (name || pic.prompt).slice(0, 120),
        source: 'ai',
        licence: 'AI',
        credit: `Made with AI (${service})`,
        sourceUrl: '',
        freeToUse: true
      })
    )
  })
  h('finder:link', (_e, url: string) => {
    // Only the sign-up pages Zamar itself links to.
    if (Object.values(KEY_LINKS).includes(url)) void shell.openExternal(url)
  })
  // the built-in web browser's toolbar
  const fromToolbar = (e: Electron.IpcMainEvent) => webFinder.isToolbar(e.sender.id)
  ipcMain.on('browser:go', (e, text: string) => fromToolbar(e) && webFinder.go(String(text ?? '')))
  ipcMain.on('browser:back', (e) => fromToolbar(e) && webFinder.back())
  ipcMain.on('browser:forward', (e) => fromToolbar(e) && webFinder.forward())
  ipcMain.on('browser:reload', (e) => fromToolbar(e) && webFinder.reload())
  ipcMain.on('browser:use', (e) => fromToolbar(e) && void webFinder.useLargest())
  // import
  h('import:pick', async (_e, kind: ImportPickKind) => {
    const filters: Record<ImportPickKind, Electron.FileFilter[]> = {
      bible: [{ name: 'Bible files', extensions: ['xml', 'osis', 'usfm', 'sfm', 'zip', 'txt', 'sqlite', 'fsb'] }],
      // OpenSong song files have no extension, so they only show under "all files".
      songs: [{ name: t('import.songFiles'), extensions: [...SONG_EXTENSIONS, 'docx'] }, { name: '*.*', extensions: ['*'] }],
      apps: [{ name: t('import.apps'), extensions: APP_EXTENSIONS }],
      presentation: [{ name: t('import.slidesFile'), extensions: PRESENTATION_EXTENSIONS }]
    }
    const res = await dialog.showOpenDialog(operator!, {
      title: kind === 'bible' ? t('import.bibleFile') : kind === 'presentation' ? t('import.slidesFile') : kind === 'apps' ? t('import.apps') : t('import.songFiles'),
      properties: kind === 'presentation' ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: filters[kind]
    })
    if (res.canceled || !res.filePaths.length) return null
    if (kind === 'presentation') return importer.previewPresentation(res.filePaths[0])
    const files = readFiles(res.filePaths)
    return kind === 'bible' ? importer.previewBible(files) : kind === 'apps' ? importer.previewApps(files) : importer.previewSongs(files)
  })
  h('import:openPaths', async (_e, paths: string[]): Promise<ImportPreview | null> => {
    const list = paths.filter((p) => typeof p === 'string' && p && fs.existsSync(p) && fs.statSync(p).isFile())
    if (!list.length) return null
    const ext = (p: string) => path.extname(p).slice(1).toLowerCase()
    const slides = list.find((p) => PRESENTATION_EXTENSIONS.includes(ext(p)))
    if (slides) return importer.previewPresentation(slides)
    if (list.some((p) => APP_EXTENSIONS.includes(ext(p)))) return importer.previewApps(readFiles(list))
    return importer.previewSongs(readFiles(list))
  })
  h('import:paste', (_e, text: string) => importer.previewPaste(text))
  h('import:commit', (e, id: string, keys: number[], options?: ImportOptions) =>
    importer.commit(id, keys, options ?? {}, (done, total) => {
      if (!e.sender.isDestroyed()) e.sender.send('import:progress', { previewId: id, done, total })
    })
  )
  h('import:batches', () => importer.batches())
  h('import:undo', (_e, id: number) => importer.undo(id))
  // app
  h('app:version', () => app.getVersion())
  h('app:libraryPath', () => lib.root)
  h('app:openLibrary', () => void shell.openPath(lib.root))
  h('app:recovered', () => recovered)
  // projector page
  ipcMain.on('projector:ready', (e) => projector.isProjectorContents(e.sender.id) && projector.markReady(e.sender.id))
  extras.registerIpc((id) => projector.isProjectorContents(id), h)
}

/** A picture's settings changed: rebuild it if it is on screen. */
function mediaChanged(id: number): void {
  const ref = live.state.item?.ref
  if (ref?.kind === 'media' && ref.mediaId === id) refreshLive()
}

/** Save a picture picked in the built-in web browser. */
async function saveWebPicture(pick: PicturePick, ses: Session): Promise<string> {
  const fetcher: Fetch = (url, init) => ses.fetch(url, init as RequestInit)
  const file = await downloadPicture(pick.src, fetcher, pick.pageUrl.startsWith('http') ? { Referer: pick.pageUrl } : {})
  let host = ''
  try {
    host = new URL(pick.src.startsWith('data:') ? pick.pageUrl : pick.src).hostname.replace(/^www\./, '')
  } catch {
    // no host to show
  }
  const name = (pick.alt || pick.pageTitle || t('web.pictureName')).replace(/\s+/g, ' ').trim().slice(0, 120)
  const m = addMedia(lib.db, { file, kind: 'image', name, source: 'web', licence: '', credit: host ? `Picture: ${host}` : '', sourceUrl: pick.pageUrl, freeToUse: false })
  mediaAdded(m)
  return m.name
}

function logoChanged(): LogoSettings {
  const l = logo()
  projector.send()
  v1?.changed()
  extras.send()
  broadcast('settings:logo', l)
  return l
}

function themeChanged(): void {
  refreshLive()
  projector.send()
  broadcast('settings:theme', theme())
  extras.themeChanged()
}

async function start(): Promise<void> {
  try {
    lib = openLibrary()
  } catch (e) {
    dialog.showErrorBox('Zamar could not open its library', e instanceof Error ? e.message : String(e))
    app.exit(1)
    return
  }
  runningMarker = path.join(lib.root, '.zamar-running')
  const unclean = fs.existsSync(runningMarker)
  fs.writeFileSync(runningMarker, String(process.pid))

  bibles = new BibleStore(bundledBiblesDir(), lib.biblesDir)
  live = new LiveController(lib.liveStatePath, (slide) => extras?.steps(slide) ?? 0)
  recovered = unclean && live.restore()
  if (!recovered) live.persist()
  setConvertPageLoader((win) => loadPage(win, 'convert'))
  importer = new Importer(lib.db, bibles, lib.mediaDir, {
    tools: pictureTools,
    toPptx: (file, tools) => toPptx(file, tools),
    pictures: (file, tool, deck, onProgress) => slidePictures(file, tool, deck, onProgress)
  })

  dailyBackup(lib)
  setInterval(() => dailyBackup(lib), 60 * 60 * 1000)

  // Files from the media folder, with byte ranges so videos can loop and jump.
  protocol.handle('zamar-media', async (req) => {
    const name = decodeURIComponent(new URL(req.url).pathname.replace(/^\//, ''))
    const file = path.join(lib.mediaDir, path.basename(name))
    let size: number
    try {
      size = (await fs.promises.stat(file)).size
    } catch {
      return new Response(null, { status: 404 })
    }
    const type = mimeOf(file)
    if (size === 0) return new Response(new Uint8Array(0), { status: 200, headers: { 'Content-Type': type } })
    const range = parseRange(req.headers.get('range'), size)
    if (range === 'invalid') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    const { start, end } = range ?? { start: 0, end: size - 1 }
    const body = Readable.toWeb(fs.createReadStream(file, { start, end })) as unknown as ReadableStream
    return new Response(body, {
      status: range ? 206 : 200,
      headers: {
        'Content-Type': type,
        'Content-Length': String(end - start + 1),
        'Accept-Ranges': 'bytes',
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {})
      }
    })
  })

  webFinder = new WebFinder({
    mode: () => uiMode() ?? 'simple',
    loadToolbar: (view, mode) => loadPage(view, 'browser', { mode }),
    save: saveWebPicture
  })

  extras = new Extras({
    lib,
    live,
    // The look on the big screen: an item can have its own saved look.
    theme: () => v1a?.shownTheme() ?? theme(),
    logo,
    baseFrame,
    stageOverlay: () => safety.overlay.state,
    loadPage,
    broadcast,
    refreshProjector: () => projector.send(),
    projectorDisplay: () => projector.status().activeId,
    rendererDir: path.join(__dirname, '../renderer'),
    devUrl: process.env.ELECTRON_RENDERER_URL
  })

  projector = new ProjectorManager({
    loadPage,
    getChosen: () => getSetting<number | null>(lib, 'projector.displayId', null),
    setChosen: (id) => setSetting(lib, 'projector.displayId', id),
    wantOn: () => getSetting<boolean>(lib, 'projector.on', true),
    setWantOn: (on) => setSetting(lib, 'projector.on', on),
    frame,
    onStatus: (s: DisplayStatus) => {
      broadcast('displays:status', s)
      extras.displaysChanged()
    }
  })

  safety = createSafety({
    lib,
    bibles,
    live,
    window: () => (operator && !operator.isDestroyed() ? operator : null),
    projectorOn: () => projector.status().projectorOn,
    theme,
    setTheme: (next) => {
      setSetting(lib, 'theme', next)
      themeChanged()
    },
    logo,
    setLogo: (next) => {
      setSetting(lib, 'logo', next)
      logoChanged()
    },
    refreshLive,
    redraw: () => {
      projector.send()
      extras.send()
    },
    broadcast,
    t
  })

  live.onChange((s: LiveState) => {
    projector.send()
    extras.send()
    broadcast('live:state', s)
    // Song history counts what the room sees, never a rehearsal.
    songUse?.liveChanged(live.onAir())
  })

  registerIpc()
  songUse = setupSongUse({
    lib,
    projectorOn: () => projector.status().projectorOn,
    serviceOf: (itemId) => serviceOfItem(lib.db, itemId),
    window: () => (operator && !operator.isDestroyed() ? operator : null),
    handle: (channel, fn) => safety.handle(channel, fn as never),
    broadcast,
    changed: refreshLive,
    t
  })
  v1a = setupV1a({
    lib,
    bibles,
    live,
    theme,
    setTheme: (next) => {
      setSetting(lib, 'theme', next)
      themeChanged()
    },
    refreshLive: () => {
      refreshLive()
      projector.send()
      extras.send()
    },
    broadcast,
    handle: safety.handle,
    t
  })
  const v1Parts = { lib, bibles, live, theme, logo, t, broadcast, window: () => (operator && !operator.isDestroyed() ? operator : null) }
  v1 = setupV1(v1Parts)
  v1b = setupV1b(v1Parts)
  next = setupNext(v1Parts)
  v2 = setupV2({
    lib,
    bibles,
    live,
    projector,
    extras,
    safety,
    theme,
    logo,
    frame,
    mode: () => uiMode() ?? 'simple',
    t,
    broadcast,
    window: () => (operator && !operator.isDestroyed() ? operator : null),
    loadPage,
    refreshLive
  })
  later = setupLater({
    lib,
    bibles,
    live,
    projector,
    extras,
    theme,
    logo,
    frame,
    t,
    handle: safety.handle,
    broadcast,
    window: () => (operator && !operator.isDestroyed() ? operator : null),
    lookChanged: () => {
      themeChanged()
      logoChanged()
    },
    loadPage: (win, page, query) => loadPage(win, page as Parameters<typeof loadPage>[1], query)
  })
  buildMenu()
  onTranslationChange(buildMenu)
  createOperator()
  if (operator) safety.guardClose(operator)
  projector.reconcile()
  void extras.start()
  if (openEarly) safety.openFromOutside(openEarly)
  else safety.openFromArgs(process.argv)
}

app.on('open-file', (e, file) => {
  e.preventDefault()
  if (openAddonFromOutside(file)) return
  if (safety) safety.openFromOutside(file)
  else openEarly = file
})

app.on('second-instance', (_e, argv) => {
  safety?.openFromArgs(argv)
  if (operator) {
    if (operator.isMinimized()) operator.restore()
    operator.focus()
  }
})

app.whenReady().then(start)

app.on('window-all-closed', () => app.quit())

app.on('before-quit', (e) => {
  // The Sunday lock asked "close Zamar now?" and the answer was no.
  if (e.defaultPrevented) return
  try {
    v1?.stop()
    v1b?.stop()
    next?.stop()
    later?.stop()
    v2?.stop()
    projector?.destroy()
    safety?.stop()
    void extras?.destroy()
    closeConverter()
    webFinder?.close()
    live?.persist()
    if (runningMarker) fs.rmSync(runningMarker, { force: true })
    bibles?.closeAll()
    lib?.db.close()
  } catch {
    // quitting anyway
  }
})
