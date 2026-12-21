// Main-process glue for the v1 leftovers, area "system": changing keyboard
// shortcuts, moving the Zamar folder, restoring a backup and the quiet
// "new version" note. Called once from setupV1b.

import { checkGate } from '../later/gate'
import { app, dialog, ipcMain, net, shell, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { V1Parts } from '../v1'
import { backupNow, getSetting, readConfig, setSetting, writeConfig } from '../library'
import { blockedWhenLocked, LOCKED_ERROR } from '../../shared/safety'
import { resolveShortcuts, shortcutChanges, type ShortcutChanges } from '../../shared/shortcuts'
import {
  availableUpdate,
  DEFAULT_UPDATE_SETTINGS,
  newerRelease,
  RELEASES_API,
  RELEASES_PAGE,
  shouldCheckNow,
  type LibraryInfo,
  type MoveResult,
  type RestoreResult,
  type UpdateSettings,
  type UpdateStatus
} from '../../shared/system'
import { backupPath, copyLibrary, DB_NAME, databaseCounts, freeSpace, libraryFiles, listBackups, planMove, restoreStamp, swapInDatabase, writeSettingTo } from './folder'

const SHORTCUTS_KEY = 'v1b.shortcuts'
const UPDATES_KEY = 'v1b.updates'
const MOVED_KEY = 'v1b.movedFrom'
/** Written on the way out after a restore, read at the next start. */
const RESTORE_NOTE = '.zamar-restore.json'

export function setupSystem(p: V1Parts): { stop(): void } {
  const lib = p.lib
  const timers: ReturnType<typeof setTimeout>[] = []

  /** The Sunday lock lives in sunday-lock.json; read it fresh so this never disagrees with the lock itself. */
  const locked = (): boolean => {
    try {
      return !!JSON.parse(fs.readFileSync(path.join(lib.root, 'sunday-lock.json'), 'utf8')).locked
    } catch {
      return false
    }
  }
  const handle = (channel: string, fn: (e: IpcMainInvokeEvent, ...a: never[]) => unknown) => {
    ipcMain.handle(channel, (e, ...args) => {
      if (blockedWhenLocked(channel) && locked()) throw new Error(LOCKED_ERROR)
      const refused = checkGate(channel)
      if (refused) throw new Error(refused)
      return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(e, ...args)
    })
  }

  /** Something is on the big screen: no restarting and no checking for updates now. */
  const screenBusy = (): boolean => {
    const s = p.live.state
    return (!!s.item || s.logo) && !s.black
  }

  // ---------------------------------------------------------------- keyboard shortcuts

  const shortcuts = (): ShortcutChanges => shortcutChanges(resolveShortcuts(getSetting<ShortcutChanges>(lib, SHORTCUTS_KEY, {})))
  handle('system:shortcuts:get', () => shortcuts())
  handle('system:shortcuts:set', (_e, changes: ShortcutChanges) => {
    setSetting(lib, SHORTCUTS_KEY, shortcutChanges(resolveShortcuts(changes)))
    const now = shortcuts()
    p.broadcast('system:shortcuts', now)
    return now
  })

  // ---------------------------------------------------------------- folder: move and restore

  // A restore finished on the way out last time: say how it went, once.
  let restored: LibraryInfo['restored'] = null
  const notePath = path.join(lib.root, RESTORE_NOTE)
  try {
    restored = JSON.parse(fs.readFileSync(notePath, 'utf8'))
    fs.rmSync(notePath, { force: true })
  } catch {
    // no restore last time
  }
  const info = (): LibraryInfo => {
    const from = getSetting<string | null>(lib, MOVED_KEY, null)
    return { root: lib.root, movedFrom: from && fs.existsSync(from) ? from : null, restored }
  }
  handle('system:library:info', () => info())
  handle('system:library:forgetNote', () => {
    restored = null
    setSetting(lib, MOVED_KEY, null)
  })

  let restartAsked = false
  const restart = () => {
    if (restartAsked) return
    restartAsked = true
    // Give the window a moment to say "starting again…".
    timers.push(
      setTimeout(() => {
        app.relaunch()
        app.quit()
      }, 1200)
    )
  }

  let moving = false
  handle('system:library:setFolder', async (e): Promise<MoveResult> => {
    if (moving) return { ok: false, reason: 'cancelled' }
    if (screenBusy()) return { ok: false, reason: 'showing' }
    const win = p.window()
    const pick = win
      ? await dialog.showOpenDialog(win, { title: p.t('sys.move.pickTitle'), properties: ['openDirectory', 'createDirectory', 'promptToCreate'] })
      : null
    if (!pick || pick.canceled || !pick.filePaths[0]) return { ok: false, reason: 'cancelled' }
    if (screenBusy()) return { ok: false, reason: 'showing' }
    const plan = planMove(lib.root, pick.filePaths[0])
    if ('problem' in plan) return { ok: false, reason: plan.problem }
    const to = plan.to
    const needed = libraryFiles(lib.root).reduce((n, f) => n + f.bytes, 0) + (fs.existsSync(path.join(lib.root, DB_NAME)) ? fs.statSync(path.join(lib.root, DB_NAME)).size : 0)
    if (freeSpace(to) < needed * 1.1 + 50_000_000) return { ok: false, reason: 'space' }
    moving = true
    const createdTo = !fs.existsSync(to)
    const undo = () => {
      // Only ever remove what this move made: the chosen folder was empty.
      try {
        if (createdTo) fs.rmSync(to, { recursive: true, force: true })
        else for (const f of fs.readdirSync(to)) fs.rmSync(path.join(to, f), { recursive: true, force: true })
      } catch {
        // leave it; the old folder is still in use
      }
    }
    try {
      let problems: string[]
      try {
        problems = await copyLibrary(lib.db, lib.root, to, (pr) => {
          if (!e.sender.isDestroyed()) e.sender.send('system:library:progress', pr)
        })
      } catch (err) {
        undo()
        return { ok: false, reason: 'copy', detail: err instanceof Error ? err.message : String(err) }
      }
      if (problems.length) {
        undo()
        return { ok: false, reason: 'verify', detail: problems.slice(0, 5).join(', ') }
      }
      // The new copy remembers where it came from, so the old one can be removed after the restart.
      writeSettingTo(path.join(to, DB_NAME), MOVED_KEY, lib.root)
      try {
        fs.writeFileSync(path.join(lib.root, 'MOVED.txt'), `Zamar now keeps its songs and settings in:\r\n${to}\r\n\r\nThis old folder is no longer used.\r\n`)
      } catch {
        // only a note for people looking in the old folder
      }
      writeConfig({ ...readConfig(), libraryPath: to })
      restart()
      return { ok: true, to }
    } finally {
      moving = false
    }
  })

  handle('system:library:removeOld', async () => {
    const from = getSetting<string | null>(lib, MOVED_KEY, null)
    // Only a real old Zamar folder that is not the one in use.
    if (!from || path.resolve(from) === path.resolve(lib.root) || !fs.existsSync(path.join(from, DB_NAME))) return false
    try {
      await shell.trashItem(from)
    } catch {
      return false
    }
    setSetting(lib, MOVED_KEY, null)
    return true
  })

  handle('system:backups:list', () => listBackups(lib.backupsDir))

  let restoreFrom: string | null = null
  handle('system:backups:restore', (_e, file: string): RestoreResult => {
    if (screenBusy()) return { ok: false, reason: 'showing' }
    const full = backupPath(lib.backupsDir, file)
    if (!full) return { ok: false, reason: 'missing' }
    if (!databaseCounts(full)) return { ok: false, reason: 'broken' }
    // First keep how things are now, so the restore can itself be undone.
    backupNow(lib, restoreStamp())
    restoreFrom = full
    restart()
    return { ok: true }
  })
  // The database is closed by now (before-quit in index.ts): put the backup in its place.
  const onWillQuit = () => {
    if (!restoreFrom) return
    let ok = true
    try {
      try {
        lib.db.close()
      } catch {
        // already closed on the way out
      }
      swapInDatabase(lib.root, restoreFrom)
    } catch (err) {
      ok = false
      console.error('Restore failed', err)
    }
    try {
      fs.writeFileSync(notePath, JSON.stringify({ ok, file: path.basename(restoreFrom) }))
    } catch {
      // the restart still shows the songs; only the note is lost
    }
    restoreFrom = null
  }
  app.on('will-quit', onWillQuit)

  // ---------------------------------------------------------------- new version note

  const updates = (): UpdateSettings => ({ ...DEFAULT_UPDATE_SETTINGS, ...getSetting<Partial<UpdateSettings>>(lib, UPDATES_KEY, {}) })
  const saveUpdates = (patch: Partial<UpdateSettings>) => setSetting(lib, UPDATES_KEY, { ...updates(), ...patch })
  const status = (): UpdateStatus => {
    const s = updates()
    return { on: s.on, current: app.getVersion(), available: availableUpdate(s, app.getVersion()) }
  }
  const tell = () => p.broadcast('system:updates', status())

  let checking = false
  const check = async () => {
    if (checking || !shouldCheckNow(updates(), Date.now(), net.isOnline(), screenBusy())) return
    checking = true
    try {
      saveUpdates({ lastCheck: Date.now() })
      const res = await net.fetch(RELEASES_API, {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Zamar/${app.getVersion()}` },
        signal: AbortSignal.timeout(15_000)
      })
      if (!res.ok) return
      const latest = newerRelease(await res.json(), app.getVersion())
      saveUpdates({ latest })
      tell()
    } catch {
      // offline or GitHub is busy: try again tomorrow, quietly
    } finally {
      checking = false
    }
  }
  // A minute after starting, then each hour (it only asks once a day, and waits while the big screen is in use).
  timers.push(setTimeout(() => void check(), 60_000))
  const hourly = setInterval(() => void check(), 60 * 60 * 1000)

  handle('system:updates:get', () => status())
  handle('system:updates:setOn', (_e, on: boolean) => {
    saveUpdates({ on: !!on })
    tell()
    if (on) timers.push(setTimeout(() => void check(), 2000))
    return status()
  })
  handle('system:updates:dismiss', () => {
    const s = updates()
    if (s.latest) saveUpdates({ dismissed: s.latest.version })
    tell()
    return status()
  })
  handle('system:updates:open', () => {
    const url = updates().latest?.url ?? RELEASES_PAGE
    if (url.startsWith(RELEASES_PAGE)) void shell.openExternal(url)
  })

  return {
    stop() {
      timers.forEach(clearTimeout)
      clearInterval(hourly)
      // will-quit stays: stop() runs in before-quit, and a restore is finished after that.
    }
  }
}
