import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { DEFAULT_LOGO, DEFAULT_THEME, type LogoSettings, type ItemRef, type LiveState, type PresentItem, type ProjectorFrame, type SongInput, type Theme, type ImportPickKind, type ImportOptions, type ImportPreview, type DisplayStatus } from '../shared/types'
import { openLibrary, dailyBackup, getSetting, setSetting, type Library } from './library'
import { BibleStore } from './bibles'
import { deleteSong, getSong, restoreVersion, saveSong, searchSongs, songHistory } from './songs'
import { buildItem } from './items'
import { LiveController } from './live'
import { ProjectorManager } from './projector'
import { Importer, PRESENTATION_EXTENSIONS, readFiles } from './import'
import { SONG_EXTENSIONS } from './importers/songs'
import { APP_EXTENSIONS } from './importers/apps'
import { closeConverter, pictureTools, setConvertPageLoader, slidePictures, toPptx } from './slide-pictures'
import { deletePresentation, renamePresentation, searchPresentations } from './presentations'
import * as services from './services'
import { word, type UiMode, type WordKey } from '../shared/words'

protocol.registerSchemesAsPrivileged([{ scheme: 'zamar-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

if (!app.requestSingleInstanceLock()) app.quit()

let lib: Library
let bibles: BibleStore
let live: LiveController
let projector: ProjectorManager
let importer: Importer
let operator: BrowserWindow | null = null
let recovered = false
let runningMarker = ''

function loadPage(win: BrowserWindow, page: 'operator' | 'projector' | 'convert'): void {
  const dev = process.env.ELECTRON_RENDERER_URL
  if (dev) void win.loadURL(`${dev}/${page}/index.html`)
  else void win.loadFile(path.join(__dirname, `../renderer/${page}/index.html`))
}

function theme(): Theme {
  return { ...DEFAULT_THEME, ...getSetting<Partial<Theme>>(lib, 'theme', {}) }
}

function mediaUrl(file: string | null): string | null {
  return file ? `zamar-media://media/${encodeURIComponent(file)}` : null
}

function logo(): LogoSettings {
  return { ...DEFAULT_LOGO, ...getSetting<Partial<LogoSettings>>(lib, 'logo', {}) }
}

function uiMode(): UiMode | null {
  const m = getSetting<string | null>(lib, 'ui.mode', null)
  return m === 'simple' || m === 'pro' ? m : null
}

/** A word for a system dialog, in the person's chosen wording. */
function t(key: WordKey): string {
  return word(uiMode() ?? 'simple', key)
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
  const s = live.state
  const th = theme()
  const lg = logo()
  const logoUrl = mediaUrl(lg.file)
  return {
    slide: s.item?.slides[s.index]?.content ?? null,
    black: s.black,
    clear: s.clear,
    theme: th,
    backgroundUrl: mediaUrl(th.backgroundImage),
    logo: logoUrl ? { url: logoUrl, settings: lg } : null,
    logoScreen: s.logo && !!logoUrl
  }
}

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed() && !projector.isProjectorContents(w.webContents.id)) w.webContents.send(channel, payload)
  }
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
    backgroundColor: '#101217',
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

function buildMenu(): void {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open Library Folder', click: () => void shell.openPath(lib.root) },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }]
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [{ label: 'Zamar on GitHub', click: () => void shell.openExternal('https://github.com/Highways-Hedges/Zamar') }]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function registerIpc(): void {
  const h = ipcMain.handle.bind(ipcMain)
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
  // displays
  h('displays:status', () => projector.status())
  h('displays:choose', (_e, id: number) => projector.choose(id))
  h('displays:projector', (_e, on: boolean) => projector.setOn(on))
  // settings
  h('settings:theme', () => theme())
  h('settings:setTheme', (_e, t: Theme) => {
    setSetting(lib, 'theme', { ...theme(), ...t })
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
    setSetting(lib, 'theme', { ...theme(), backgroundImage: storeMedia(res.filePaths[0]) })
    themeChanged()
    return theme()
  })
  h('settings:clearBackground', () => {
    setSetting(lib, 'theme', { ...theme(), backgroundImage: null })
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
    return mode
  })
  // import
  h('import:pick', async (_e, kind: ImportPickKind) => {
    const filters: Record<ImportPickKind, Electron.FileFilter[]> = {
      bible: [{ name: 'Bible files', extensions: ['xml', 'osis', 'usfm', 'sfm', 'zip', 'txt'] }],
      songs: [{ name: t('import.songFiles'), extensions: [...SONG_EXTENSIONS, 'docx'] }],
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
  ipcMain.on('projector:ready', () => projector.markReady())
}

function logoChanged(): LogoSettings {
  const l = logo()
  projector.send()
  broadcast('settings:logo', l)
  return l
}

function themeChanged(): void {
  refreshLive()
  projector.send()
  broadcast('settings:theme', theme())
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
  live = new LiveController(lib.liveStatePath)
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

  protocol.handle('zamar-media', (req) => {
    const name = decodeURIComponent(new URL(req.url).pathname.replace(/^\//, ''))
    const file = path.join(lib.mediaDir, path.basename(name))
    return net.fetch(pathToFileURL(file).toString())
  })

  projector = new ProjectorManager({
    loadPage,
    getChosen: () => getSetting<number | null>(lib, 'projector.displayId', null),
    setChosen: (id) => setSetting(lib, 'projector.displayId', id),
    wantOn: () => getSetting<boolean>(lib, 'projector.on', true),
    setWantOn: (on) => setSetting(lib, 'projector.on', on),
    frame,
    onStatus: (s: DisplayStatus) => broadcast('displays:status', s)
  })

  live.onChange((s: LiveState) => {
    projector.send()
    broadcast('live:state', s)
  })

  registerIpc()
  buildMenu()
  createOperator()
  projector.reconcile()
}

app.on('second-instance', () => {
  if (operator) {
    if (operator.isMinimized()) operator.restore()
    operator.focus()
  }
})

app.whenReady().then(start)

app.on('window-all-closed', () => app.quit())

app.on('before-quit', () => {
  try {
    projector?.destroy()
    closeConverter()
    live?.persist()
    if (runningMarker) fs.rmSync(runningMarker, { force: true })
    bibles?.closeAll()
    lib?.db.close()
  } catch {
    // quitting anyway
  }
})
