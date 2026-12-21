// Add-ons made by other people: the main-process side. Picking a file, the
// online list, double-clicked .zamaraddon files, and the actions the
// Settings section calls. The real work is in addons-store.ts.

import { app, dialog, net, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import type { LaterParts, LaterFeature } from './parts'
import { getSetting, setSetting } from '../library'
import { AddonStore, cleanRecords, downloadAddon } from './addons-store'
import { ADDONS_GUIDE_URL } from '../../shared/later/addons'
import { ADDON_EXTENSION, ADDONS_URL, AddonError, readCatalogue, type AddonPreview, type AddonRecord, type CatalogueEntry } from '../../shared/later/addons-manifest'

const SETTING = 'addons.installed'

let openHere: ((file: string) => void) | null = null
const early: string[] = []

/** A .zamaraddon file given to Zamar from outside (double-click, or dropped on the icon). */
export function openAddonFromOutside(file: string): boolean {
  if (path.extname(file).toLowerCase() !== '.' + ADDON_EXTENSION) return false
  if (openHere) openHere(file)
  else early.push(file)
  return true
}

const addonArg = (argv: string[]) => argv.slice(1).find((a) => !a.startsWith('-') && a.toLowerCase().endsWith('.' + ADDON_EXTENSION))

export function setupAddons(p: LaterParts): LaterFeature {
  const root = path.join(p.lib.root, 'addons')
  const downloads = path.join(root, '.downloads')
  // Anything left from a download that was cut off.
  fs.rmSync(downloads, { recursive: true, force: true })

  const store = new AddonStore({
    db: p.lib.db,
    dir: root,
    mediaDir: p.lib.mediaDir,
    biblesDir: p.lib.biblesDir,
    languagesDir: path.join(p.lib.root, 'languages'),
    zamarVersion: app.getVersion(),
    load: () => cleanRecords(getSetting<AddonRecord[]>(p.lib, SETTING, [])),
    save: (r) => setSetting(p.lib, SETTING, r),
    biblesChanged: () => p.bibles.refresh()
  })
  const changed = () => p.broadcast('addons:changed', store.list())

  // Files opened from outside wait here until the window asks (it may still be loading).
  const offers: AddonPreview[] = []
  const offer = (file: string) => {
    let preview: AddonPreview
    try {
      preview = store.inspect(file)
    } catch (e) {
      const win = p.window()
      p.broadcast('addons:refused', e instanceof Error ? e.message : String(e))
      if (!win || win.webContents.isLoading()) dialog.showErrorBox('Zamar', p.t('addons.err.generic'))
      return
    }
    const win = p.window()
    if (win && !win.webContents.isLoading()) {
      p.broadcast('addons:offer', preview)
      if (win.isMinimized()) win.restore()
      win.focus()
    } else offers.push(preview)
  }
  openHere = (file) => offer(file)
  for (const f of early.splice(0)) offer(f)
  const fromArgs = addonArg(process.argv)
  if (fromArgs) offer(path.resolve(fromArgs))
  const onSecond = (_e: unknown, argv: string[]) => {
    const f = addonArg(argv)
    if (f) offer(path.resolve(f))
  }
  // macOS hands files over with "open-file", which index.ts passes to openAddonFromOutside.
  app.on('second-instance', onSecond)

  p.handle('addons:list', () => store.list())
  p.handle('addons:looks', () => store.looks())
  p.handle('addons:pending', () => offers.splice(0))

  // A file picked with the button, or dropped onto the window.
  p.handle('addons:pickFile', async () => {
    const win = p.window()
    if (!win) return null
    const res = await dialog.showOpenDialog(win, {
      title: p.t('addons.fromFile'),
      properties: ['openFile'],
      filters: [{ name: p.t('addons.fileKind'), extensions: [ADDON_EXTENSION] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    return store.inspect(res.filePaths[0])
  })
  p.handle('addons:inspect', (_e, file: unknown) => {
    if (typeof file !== 'string' || path.extname(file).toLowerCase() !== '.' + ADDON_EXTENSION) throw new AddonError('notAddon')
    return store.inspect(file)
  })
  p.handle('addons:cancel', (_e, token: unknown) => store.cancel(String(token)))
  p.handle('addons:importConfirm', (_e, token: unknown) => {
    const res = store.install(String(token))
    changed()
    return res
  })
  p.handle('addons:setOn', (_e, id: unknown, on: unknown) => {
    const res = store.setOn(String(id), !!on)
    changed()
    return res
  })
  p.handle('addons:remove', (_e, id: unknown) => {
    const res = store.remove(String(id))
    changed()
    return res
  })

  // Only the online list uses the internet, and only when the person asks.
  let catalogue: CatalogueEntry[] = []
  const netFetch = (url: string) => net.fetch(url, { cache: 'no-store' })
  p.handle('addons:catalogue', async () => {
    let res: Response
    try {
      res = await netFetch(`${ADDONS_URL}index.json`)
    } catch {
      throw new AddonError('offline')
    }
    // No list published yet: say the list is empty rather than blaming the internet.
    if (res.status === 404) return (catalogue = [])
    if (!res.ok) throw new AddonError('offline')
    const text = await res.text()
    catalogue = text.length > 2_000_000 ? [] : readCatalogue(text)
    return catalogue
  })
  p.handle('addons:importOnline', async (_e, id: unknown) => {
    const entry = catalogue.find((c) => c.id === id)
    if (!entry) throw new AddonError('notAddon')
    const file = await downloadAddon(netFetch, entry, downloads)
    try {
      return store.inspect(file, true)
    } catch (e) {
      fs.rmSync(file, { force: true })
      throw e
    }
  })
  p.handle('addons:openGuide', () => void shell.openExternal(ADDONS_GUIDE_URL))
  p.handle('addons:openHomepage', (_e, id: unknown) => {
    const url = store.list().find((a) => a.id === id)?.homepage
    if (url && /^https:\/\//i.test(url)) void shell.openExternal(url)
  })

  return {
    stop() {
      openHere = null
      app.removeListener('second-instance', onSecond)
    }
  }
}
