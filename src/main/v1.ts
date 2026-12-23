// Version 1.0 additions to the main process, wired up in one place so index.ts
// only needs a few lines: the phone remote, the window's look and languages.

import { dialog, ipcMain, nativeTheme, net, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { LogoSettings, Theme } from '../shared/types'
import type { RemoteSettings } from '../shared/remote'
import { setTranslation, type Translate } from '../shared/words'
import { blankLanguageFile, type LanguageAdded, type LanguageCurrent } from '../shared/languages'
import { DEFAULT_LOOK, cleanLook, nativeSource, shownLook, type Look } from '../shared/look'
import { LanguageStore, onlineLanguages } from './languages'
import { gatedHandle } from './later/gate'
import type { BibleStore } from './bibles'
import { getSetting, setSetting, type Library } from './library'
import type { LiveController } from './live'
import { makeRemoteHost } from './remote/host'
import { RemoteManager } from './remote/manager'

export interface V1Parts {
  lib: Library
  bibles: BibleStore
  live: LiveController
  theme(): Theme
  logo(): LogoSettings
  t: Translate
  /** Send to the main window. */
  broadcast(channel: string, payload: unknown): void
  /** The main window, for file dialogs and reloading after a language change. */
  window(): BrowserWindow | null
}

export interface V1 {
  /** Simple, Pro or the language changed. */
  wordsChanged(): void
  /** Something phones show changed that is not the slide itself (e.g. the logo was removed). */
  changed(): void
  stop(): void
}

export function setupV1(p: V1Parts): V1 {
  let serviceId: number | null = null
  const remote = new RemoteManager({
    load: () => getSetting<Partial<RemoteSettings>>(p.lib, 'remote', {}),
    save: (s) => setSetting(p.lib, 'remote', s),
    host: makeRemoteHost({ db: p.lib.db, bibles: p.bibles, live: p.live, theme: p.theme, logo: p.logo, t: p.t, serviceId: () => serviceId }),
    onStatus: (s) => p.broadcast('remote:status', s),
    // For automatic checks on machines with no network: pretend to have this address.
    interfaces: process.env.ZAMAR_TEST_ADDRESS
      ? () => ({ test: [{ address: process.env.ZAMAR_TEST_ADDRESS!, family: 'IPv4', internal: false, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: null }] })
      : undefined
  })
  p.live.onChange(() => remote.push())
  void remote.resume()

  gatedHandle('remote:status', () => remote.status())
  gatedHandle('remote:setOn', (_e, on: boolean) => remote.setOn(!!on))
  gatedHandle('remote:newCode', () => remote.newCode())
  ipcMain.on('remote:service', (_e, id: unknown) => {
    serviceId = typeof id === 'number' ? id : null
    remote.push()
  })

  // ---- the window's look
  const look = (): Look => cleanLook(getSetting<string>(p.lib, 'ui.look', DEFAULT_LOOK))
  // Told to the computer before any window opens, so menus and the window's frame match.
  nativeTheme.themeSource = nativeSource(look())
  const shown = () => shownLook(look(), nativeTheme.shouldUseDarkColors)
  gatedHandle('look:get', () => look())
  gatedHandle('look:set', (_e, l: Look) => {
    setSetting(p.lib, 'ui.look', cleanLook(l))
    nativeTheme.themeSource = nativeSource(look())
    p.broadcast('look:shown', shown())
    return look()
  })
  // Asked for by a window before it draws anything, so it never flashes the wrong way.
  ipcMain.on('look:shown', (e) => {
    e.returnValue = shown()
  })
  // The computer went light or dark while Zamar is open: "same as this computer" follows at once.
  const onComputerLook = () => p.broadcast('look:shown', shown())
  nativeTheme.on('updated', onComputerLook)

  // ---- languages
  const languages = new LanguageStore(path.join(p.lib.root, 'languages'))
  let current: LanguageCurrent | null = null
  const useLanguage = (code: string) => {
    const pack = languages.load(code)
    current = pack ? { code: pack.code, name: pack.name, words: pack.words } : null
    setTranslation(current?.words ?? null)
  }
  useLanguage(getSetting<string>(p.lib, 'ui.language', ''))
  // Asked for by the window before it draws anything, so the first screen is already translated.
  ipcMain.on('language:current', (e) => {
    e.returnValue = current
  })
  gatedHandle('language:list', () => languages.list())
  gatedHandle('language:choose', (_e, code: string) => {
    const next = typeof code === 'string' ? code : ''
    setSetting(p.lib, 'ui.language', next)
    useLanguage(next)
    remote.pushWords()
    p.window()?.webContents.reload()
  })
  gatedHandle('language:add', async (): Promise<LanguageAdded | null> => {
    const win = p.window()
    if (!win) return null
    const res = await dialog.showOpenDialog(win, { title: p.t('lang.add'), properties: ['openFile'], filters: [{ name: p.t('lang.fileKind'), extensions: ['json'] }] })
    if (res.canceled || !res.filePaths[0]) return null
    try {
      if (fs.statSync(res.filePaths[0]).size > 5_000_000) throw new Error('not-language')
      const check = languages.add(fs.readFileSync(res.filePaths[0], 'utf8'))
      return { ok: true, info: check.info, problems: check.problems.length }
    } catch {
      return { ok: false }
    }
  })
  // Only this part of languages uses the internet, and only when the person asks.
  const netFetch = (url: string) => net.fetch(url, { cache: 'no-store' })
  gatedHandle('language:online', () => onlineLanguages(netFetch))
  gatedHandle('language:download', async (_e, code: string): Promise<LanguageAdded> => {
    try {
      const check = await languages.download(netFetch, code)
      return { ok: true, info: check.info, problems: check.problems.length }
    } catch (e) {
      if (e instanceof Error && e.message === 'offline') throw e
      return { ok: false }
    }
  })
  gatedHandle('language:saveBlank', async () => {
    const win = p.window()
    if (!win) return false
    const res = await dialog.showSaveDialog(win, { title: p.t('lang.saveBlank'), defaultPath: `${p.t('lang.blankName')}.json`, filters: [{ name: p.t('lang.fileKind'), extensions: ['json'] }] })
    if (res.canceled || !res.filePath) return false
    fs.writeFileSync(res.filePath, blankLanguageFile())
    return true
  })
  gatedHandle('language:remove', (_e, code: string) => {
    if (current && current.code.toLowerCase() === String(code).toLowerCase()) return
    languages.remove(String(code))
  })

  return {
    wordsChanged: () => remote.pushWords(),
    changed: () => remote.push(),
    stop: () => void remote.stop()
  }
}
