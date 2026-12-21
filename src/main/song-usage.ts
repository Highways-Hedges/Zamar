// Song history: which songs went on the big screen, and when. Feeds "last sung"
// in the song list and the CCLI report. This part listens to the live screen and
// answers the window; the database side is in song-usage-db.ts.

import { clipboard, dialog, shell, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { LiveState } from '../shared/types'
import { CCLI_REPORTING_URL, cleanSongExtras, reportCsv, reportText, type SongExtraSettings } from '../shared/song-usage'
import { addUse, recordUse, removeUse, usageReport, usesOfSong } from './song-usage-db'
import { getSetting, setSetting, type Library } from './library'

// ---------------------------------------------------------------- wiring

export interface SongUseDeps {
  lib: Library
  /** True when the big screen is really showing (not just the computer's own preview). */
  projectorOn(): boolean
  /** The service a service-list item belongs to. */
  serviceOf(itemId: number | null): { id: number; name: string } | null
  window(): BrowserWindow | null
  /** Register a handler through the Sunday lock. */
  handle(channel: string, fn: (e: Electron.IpcMainInvokeEvent, ...args: never[]) => unknown): void
  broadcast(channel: string, payload: unknown): void
  /** The song settings changed: redraw what is on screen. */
  changed(): void
  t(key: 'use.saveTitle' | 'use.fileName'): string
}

export function songExtras(lib: Library): SongExtraSettings {
  return cleanSongExtras(getSetting<unknown>(lib, 'songs.extra', null))
}

export function setupSongUse(d: SongUseDeps): { liveChanged(s: LiveState): void } {
  const { lib } = d
  let lastKey = ''

  d.handle('songUse:report', (_e, from: string, to: string) => usageReport(lib.db, String(from), String(to)))
  d.handle('songUse:forSong', (_e, id: number) => usesOfSong(lib.db, Number(id)))
  d.handle('songUse:remove', (_e, id: number) => {
    removeUse(lib.db, Number(id))
    d.broadcast('songUse:changed', null)
  })
  d.handle('songUse:add', (_e, id: number, date: string) => {
    addUse(lib.db, Number(id), String(date))
    d.broadcast('songUse:changed', null)
  })
  d.handle('songUse:exportCsv', async (_e, from: string, to: string) => {
    const report = usageReport(lib.db, String(from), String(to))
    const win = d.window()
    const opts = {
      title: d.t('use.saveTitle'),
      defaultPath: `${d.t('use.fileName')} ${report.from} to ${report.to}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    }
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (res.canceled || !res.filePath) return null
    const file = path.extname(res.filePath) ? res.filePath : res.filePath + '.csv'
    fs.writeFileSync(file, reportCsv(report), 'utf8')
    return file
  })
  d.handle('songUse:copy', (_e, from: string, to: string) => {
    clipboard.writeText(reportText(usageReport(lib.db, String(from), String(to))))
  })
  d.handle('songUse:openCcli', () => shell.openExternal(CCLI_REPORTING_URL))
  d.handle('songUse:settings', () => songExtras(lib))
  d.handle('songUse:setSettings', (_e, patch: Partial<SongExtraSettings>) => {
    const next = cleanSongExtras({ ...songExtras(lib), ...(patch && typeof patch === 'object' ? patch : {}) })
    setSetting(lib, 'songs.extra', next)
    d.changed()
    d.broadcast('songUse:changed', null)
    return next
  })

  return {
    liveChanged(s: LiveState) {
      const ref = s.item?.ref
      if (!ref || ref.kind !== 'song') {
        lastKey = ''
        return
      }
      // Only what the room actually sees counts: not a blank screen, and not with the big screen off.
      if (s.black || s.logo || !d.projectorOn()) return
      const key = `${ref.songId}`
      if (key === lastKey) return
      lastKey = key
      if (!songExtras(lib).record) return
      const svc = d.serviceOf(s.serviceItemId)
      const translated = s.item!.slides.some((sl) => sl.content.kind === 'song' && !!sl.content.second)
      try {
        if (recordUse(lib.db, ref.songId, { serviceId: svc?.id ?? null, serviceName: svc?.name ?? '', translated })) {
          d.broadcast('songUse:changed', ref.songId)
        }
      } catch (e) {
        console.error('Could not write down the song use', e)
      }
    }
  }
}
