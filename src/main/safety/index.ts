// Sunday safety, wired into the app: the lock, the check before the service,
// the countdown and message, fixing a word on screen, the portable service
// file and the lost-file finder. index.ts hands over what these need and the
// rest of the app does not have to know how they work.

import { checkGate, gatedHandle } from '../later/gate'
import { app, dialog, ipcMain, powerMonitor, powerSaveBlocker, screen, webContents, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { LogoSettings, Theme } from '../../shared/types'
import {
  blockedWhenLocked,
  LOCKED_ERROR,
  replaceSlideText,
  runChecks,
  SERVICE_FILE_EXTENSION,
  type Banner,
  type Countdown,
  type LostFile,
  type OverlayState,
  type RelinkResult,
  type ServiceOpenResult,
  type ServiceSaveResult,
  type TalkTimer
} from '../../shared/safety'
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, VIDEO_EXTENSIONS } from '../../shared/media'
import type { WordKey } from '../../shared/words'
import { getSetting, setSetting, type Library } from '../library'
import type { BibleStore } from '../bibles'
import type { LiveController } from '../live'
import { getSong, saveSong } from '../songs'
import { replaceMediaFile, storeFile } from '../media'
import { listServices } from '../services'
import { SundayLock } from './lock'
import { OverlayController } from './overlay'
import { gatherFacts } from './check'
import { listLost, searchFolder } from './lost'
import { openServiceFile, saveServiceFile, ServiceFileError, type Unpacked } from './servicefile'
import { deepCheckLines, fontsToTest, mediaFontScript, mediaToTest, mergeLines, MEDIA_TIMEOUT, type FontResult, type MediaResult } from './deepcheck'
import { filesForFamily, fontLoadScript, FontStore, scanFonts, systemFontDirs, type FoundFont } from '../v1b/fontfile'

export interface SafetyDeps {
  lib: Library
  bibles: BibleStore
  live: LiveController
  window(): BrowserWindow | null
  projectorOn(): boolean
  theme(): Theme
  /** Save a new look and tell every screen. */
  setTheme(t: Theme): void
  logo(): LogoSettings
  setLogo(l: LogoSettings): void
  /** Rebuild the item on the big screen after its song changed. */
  refreshLive(): void
  /** The big screen needs drawing again. */
  redraw(): void
  broadcast(channel: string, payload: unknown): void
  t(key: WordKey, vars?: Record<string, string | number>): string
}

type Handler = (e: IpcMainInvokeEvent, ...args: never[]) => unknown

export interface Safety {
  lock: SundayLock
  overlay: OverlayController
  /** Use in place of ipcMain.handle: actions that change things are refused while locked. */
  handle(channel: string, fn: Handler): void
  /** Ask before closing while the lock is on and something is on the big screen. */
  guardClose(win: BrowserWindow): void
  /** A service file given to Zamar from outside (double-click, or dropped on the icon). */
  openFromOutside(file: string): void
  /** Look through start-up arguments for a service file. */
  openFromArgs(argv: string[]): void
  stop(): void
}

const EXT = '.' + SERVICE_FILE_EXTENSION

export function createSafety(deps: SafetyDeps): Safety {
  const { lib } = deps
  const lock = new SundayLock(path.join(lib.root, 'sunday-lock.json'))
  const overlay = new OverlayController(getSetting<unknown>(lib, 'overlay', null), (o) => setSetting(lib, 'overlay', o))
  const looks = new Map<string, NonNullable<Unpacked['look']>>()
  const fontStore = new FontStore(path.join(lib.root, 'fonts'))
  /** This computer's fonts, read once when a service file is first saved. */
  let systemFonts: FoundFont[] | null = null
  const findFonts = (family: string): FoundFont[] => {
    systemFonts ??= scanFonts([fontStore.dir, ...systemFontDirs()])
    return filesForFamily(systemFonts, family)
  }
  const pending: ServiceOpenResult[] = []
  let quitConfirmed = false

  lock.onChange((s) => deps.broadcast('safety:lock', s))
  overlay.onChange((o: OverlayState) => {
    deps.redraw()
    deps.broadcast('safety:overlay', o)
  })

  // The big screen must never go to sleep in the middle of a service.
  const awake = powerSaveBlocker.start('prevent-display-sleep')

  const fileError = (e: unknown): Error => {
    if (e instanceof ServiceFileError) {
      const key: WordKey = e.code === 'newer' ? 'file.newer' : e.code === 'tooBig' ? 'file.tooBig' : e.code === 'damaged' ? 'file.damaged' : 'file.notZamar'
      return new Error(deps.t(key))
    }
    return e instanceof Error ? e : new Error(String(e))
  }

  function openFile(file: string): ServiceOpenResult {
    const r = openServiceFile(
      { db: lib.db, bibles: deps.bibles, mediaDir: lib.mediaDir, biblesDir: lib.biblesDir, fonts: fontStore, partialName: (name) => deps.t('file.partialBible', { name }) },
      file
    )
    if (r.fontsAdded.length) {
      systemFonts = null
      fontsChanged()
    }
    const lookToken = r.look ? randomUUID() : ''
    if (r.look) {
      looks.clear()
      looks.set(lookToken, r.look)
    }
    const { look: _look, ...rest } = r
    return { ...rest, hasLook: !!r.look, lookToken }
  }

  function openFromOutside(file: string): void {
    if (path.extname(file).toLowerCase() !== EXT || !fs.existsSync(file)) return
    try {
      const r = openFile(file)
      const win = deps.window()
      if (win && !win.webContents.isLoading()) deps.broadcast('safety:opened', r)
      else pending.push(r)
    } catch (e) {
      dialog.showErrorBox('Zamar', fileError(e).message)
    }
  }

  const handle = (channel: string, fn: Handler): void => {
    ipcMain.handle(channel, (e, ...args) => {
      if (lock.locked && blockedWhenLocked(channel)) throw new Error(LOCKED_ERROR)
      const refused = checkGate(channel)
      if (refused) throw new Error(refused)
      return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(e, ...args)
    })
  }

  /** While locked with something on the big screen, closing Zamar needs a yes. */
  const mayClose = (win: BrowserWindow | null): boolean => {
    if (quitConfirmed || !lock.locked) return true
    const s = deps.live.state
    let showing = false
    try {
      showing = !!s.item && !s.black && deps.projectorOn()
    } catch {
      // Zamar is already shutting down: nothing to ask.
    }
    if (!showing) return true
    const options = {
      type: 'warning' as const,
      buttons: [deps.t('quit.stay'), deps.t('quit.close')],
      defaultId: 0,
      cancelId: 0,
      message: deps.t('quit.title'),
      detail: deps.t('quit.detail')
    }
    quitConfirmed = (win ? dialog.showMessageBoxSync(win, options) : dialog.showMessageBoxSync(options)) === 1
    return quitConfirmed
  }

  // Not through the lock's handle (these decide about the lock themselves), but through the permission check.
  const h = gatedHandle
  // ---- Sunday lock
  h('safety:lock:get', () => lock.state())
  h('safety:lock:lock', (_e, pin?: string) => lock.lock(String(pin ?? '')))
  h('safety:lock:unlock', (_e, pin?: string) => lock.unlock(String(pin ?? '')))
  h('safety:lock:auto', (_e, on: boolean) => lock.setAutoSunday(!!on))
  h('safety:lock:clearPin', (_e, pin: string) => lock.clearPin(String(pin ?? '')))

  // ---- check before the service
  h('safety:check', async (_e, serviceId: number) => {
    const id = Number(serviceId)
    const lines = runChecks(
      gatherFacts(
        {
          db: lib.db,
          bibles: deps.bibles,
          root: lib.root,
          mediaDir: lib.mediaDir,
          backupsDir: lib.backupsDir,
          theme: deps.theme(),
          logo: deps.logo(),
          screens: screen.getAllDisplays().length,
          projectorOn: deps.projectorOn(),
          onBattery: powerMonitor.isOnBatteryPower(),
          locked: lock.locked
        },
        id
      )
    )
    return mergeLines(lines, await playAndFontCheck(id))
  })

  /** Try every video and sound, and every font, in the main window. Never holds the check up for long. */
  async function playAndFontCheck(serviceId: number) {
    const win = deps.window()
    if (!win || win.webContents.isLoading()) return []
    const ctx = { db: lib.db, bibles: deps.bibles, mediaDir: lib.mediaDir, theme: deps.theme(), backgroundTitle: deps.t('check.backgroundVideo') }
    const media = mediaToTest(ctx, serviceId)
    const fonts = fontsToTest(ctx, serviceId)
    try {
      const run = win.webContents.executeJavaScript(mediaFontScript(media, fonts)) as Promise<{ media: MediaResult[]; fonts: FontResult[] }>
      const limit = new Promise<null>((resolve) => setTimeout(() => resolve(null), MEDIA_TIMEOUT * 3 + 4000))
      const found = await Promise.race([run, limit])
      if (!found) return deepCheckLines(media, media.map(() => 'slow'), [], deps.t)
      return deepCheckLines(media, found.media, found.fonts, deps.t)
    } catch {
      return []
    }
  }

  // ---- countdown, message, talk timer
  h('safety:overlay:get', () => overlay.state)
  h('safety:overlay:countdown', (_e, c: Countdown | null) => overlay.setCountdown(c))
  h('safety:overlay:banner', (_e, b: Banner | null) => overlay.setBanner(b))
  h('safety:overlay:timer', (_e, t: TalkTimer | null) => overlay.setTimer(t))

  // ---- fix a word on the big screen. Allowed while locked: it is a deliberate, small change.
  h('safety:fixWords', (_e, newText: string) => {
    const s = deps.live.state
    const slide = s.item?.slides[s.index]
    if (!s.item || s.item.ref.kind !== 'song' || !slide || slide.content.kind !== 'song') return false
    const song = getSong(lib.db, s.item.ref.songId)
    if (!song) return false
    const lyrics = replaceSlideText(song.lyrics, slide.content.text, String(newText ?? ''))
    if (lyrics === null) return false
    if (lyrics !== song.lyrics) {
      saveSong(lib.db, { ...song, lyrics })
      deps.refreshLive()
      deps.broadcast('safety:wordsFixed', song.id)
    }
    return true
  })

  // ---- portable service file
  h('safety:file:save', async (_e, serviceId: number): Promise<ServiceSaveResult | null> => {
    const svc = listServices(lib.db).find((s) => s.id === Number(serviceId))
    if (!svc) return null
    const safe = svc.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Service'
    const res = await dialog.showSaveDialog(deps.window()!, {
      title: deps.t('file.saveTitle'),
      defaultPath: path.join(app.getPath('documents'), safe + EXT),
      filters: [{ name: deps.t('file.kind'), extensions: [SERVICE_FILE_EXTENSION] }]
    })
    if (res.canceled || !res.filePath) return null
    const dest = path.extname(res.filePath).toLowerCase() === EXT ? res.filePath : res.filePath + EXT
    try {
      const packed = saveServiceFile(
        { db: lib.db, bibles: deps.bibles, mediaDir: lib.mediaDir, appVersion: app.getVersion(), theme: deps.theme(), logo: deps.logo(), findFonts },
        svc.id,
        dest
      )
      return { file: dest, items: packed.manifest.items.length, skipped: packed.skipped, fontsPacked: packed.fontsPacked, fontsNotAllowed: packed.fontsNotAllowed }
    } catch (e) {
      throw fileError(e)
    }
  })
  h('safety:file:open', async (): Promise<ServiceOpenResult | null> => {
    const res = await dialog.showOpenDialog(deps.window()!, {
      title: deps.t('file.openTitle'),
      properties: ['openFile'],
      filters: [{ name: deps.t('file.kind'), extensions: [SERVICE_FILE_EXTENSION] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    try {
      return openFile(res.filePaths[0])
    } catch (e) {
      throw fileError(e)
    }
  })
  h('safety:file:useLook', (_e, token: string) => {
    const look = looks.get(String(token))
    if (!look) return
    if (lock.locked) throw new Error(LOCKED_ERROR)
    looks.delete(String(token))
    deps.setTheme(look.theme)
    // Keep this church's own logo unless the file brought one.
    if (look.logo.file) deps.setLogo(look.logo)
  })
  h('safety:file:pending', () => pending.splice(0))

  // ---- fonts that came in service files: added to every Zamar window as it loads
  const ours = (wc: Electron.WebContents): boolean => {
    const url = wc.getURL()
    const dev = process.env.ELECTRON_RENDERER_URL
    return url.startsWith('file://') || (!!dev && url.startsWith(dev))
  }
  const giveFonts = (wc: Electron.WebContents): void => {
    if (wc.isDestroyed() || !ours(wc)) return
    const fonts = fontStore.list().flatMap((f) => {
      const data = fontStore.read(f.file)
      return data ? [{ ...f, data }] : []
    })
    if (fonts.length) wc.executeJavaScript(fontLoadScript(fonts)).catch(() => undefined)
  }
  const onCreated = (_e: unknown, wc: Electron.WebContents) => wc.on('dom-ready', () => giveFonts(wc))
  app.on('web-contents-created', onCreated)
  for (const wc of webContents.getAllWebContents()) wc.on('dom-ready', () => giveFonts(wc))
  function fontsChanged(): void {
    for (const wc of webContents.getAllWebContents()) giveFonts(wc)
  }

  // ---- lost files
  const lost = (): LostFile[] => listLost(lib.db, lib.mediaDir, deps.theme(), deps.logo())
  const relinked = (): void => {
    deps.refreshLive()
    deps.redraw()
    deps.broadcast('safety:relinked', null)
  }
  h('safety:lost:list', () => lost())
  h('safety:lost:search', async (): Promise<RelinkResult | null> => {
    const res = await dialog.showOpenDialog(deps.window()!, { title: deps.t('lost.folderTitle'), properties: ['openDirectory'] })
    if (res.canceled || !res.filePaths[0]) return null
    const r = await searchFolder(res.filePaths[0], lost(), lib.mediaDir)
    if (r.found) relinked()
    return { ...r, left: lost() }
  })
  h('safety:lost:replace', async (_e, item: LostFile): Promise<LostFile[]> => {
    const target = lost().find((l) => l.file === item?.file && l.role === item?.role && l.mediaId === item?.mediaId && l.presentationId === item?.presentationId)
    if (!target) return lost()
    const extensions = target.kind === 'image' ? IMAGE_EXTENSIONS : target.kind === 'video' ? VIDEO_EXTENSIONS : AUDIO_EXTENSIONS
    const res = await dialog.showOpenDialog(deps.window()!, {
      title: deps.t('lost.replaceTitle'),
      properties: ['openFile'],
      filters: [{ name: deps.t('lost.replaceFilter'), extensions }]
    })
    if (res.canceled || !res.filePaths[0]) return lost()
    const file = storeFile(lib.mediaDir, res.filePaths[0])
    if (target.role === 'media' && target.mediaId !== null) replaceMediaFile(lib.db, target.mediaId, file)
    else if (target.role === 'background') deps.setTheme({ ...deps.theme(), backgroundImage: file })
    else if (target.role === 'backgroundVideo') deps.setTheme({ ...deps.theme(), backgroundVideo: file })
    else if (target.role === 'logo') deps.setLogo({ ...deps.logo(), file })
    else if (target.role === 'slide' && target.presentationId != null) {
      const row = lib.db.prepare('SELECT slides_json FROM presentations WHERE id = ?').get(target.presentationId) as { slides_json: string } | undefined
      if (row) {
        const slides = (JSON.parse(row.slides_json) as { file?: string }[]).map((s) => (s.file === target.file ? { ...s, file } : s))
        lib.db.prepare('UPDATE presentations SET slides_json = ? WHERE id = ?').run(JSON.stringify(slides), target.presentationId)
      }
    }
    relinked()
    return lost()
  })

  return {
    lock,
    overlay,
    handle,
    guardClose(win) {
      // The window's own close button.
      win.on('close', (e) => {
        if (!mayClose(win)) e.preventDefault()
      })
      // Quit from the menu or the keyboard. Runs before the app's own shutdown steps.
      app.prependListener('before-quit', (e) => {
        if (!mayClose(win.isDestroyed() ? null : win)) e.preventDefault()
      })
    },
    openFromOutside,
    openFromArgs(argv) {
      const file = argv.slice(1).find((a) => !a.startsWith('-') && a.toLowerCase().endsWith(EXT))
      if (file) openFromOutside(path.resolve(file))
    },
    stop() {
      app.removeListener('web-contents-created', onCreated)
      overlay.stop()
      if (powerSaveBlocker.isStarted(awake)) powerSaveBlocker.stop(awake)
    }
  }
}
