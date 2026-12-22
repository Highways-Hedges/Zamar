// Piece D, "Safety and files": Convert to MP4, Back up now, copy a backup to a USB stick, bring back one song, the pre-service check on a timer.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named keep-*.ts. Its channels start with "keep2:".
import { dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { V1Parts } from '../v1'
import { LOCKED_ERROR } from '../../shared/safety'
import {
  cleanSchedule,
  DEFAULT_SCHEDULE,
  dueCheck,
  ADD_KEY,
  IMPORT_KEY,
  OLD_VIDEO_FORMATS,
  targetKey,
  type AddVideosResult,
  type CheckSchedule,
  type ConvertProgress,
  type ConvertResult,
  type ConvertTarget,
  type UsbCopyResult,
  type UsbUseResult
} from '../../shared/next/keep-logic'
import { checkGate } from '../later/gate'
import { StreamTool } from '../later/record-tool'
import { getSetting, setSetting } from '../library'
import { addMedia, nameFromPath } from '../media'
import { SCHEMA_VERSION } from '../migrations'
import { backupPath } from '../v1b/folder'
import { videoHook } from '../importers/video-hook'
import { convertFile, oldVideos, pointAtNewFile, resolveTarget, type Running } from './keep-convert'
import { backupSongs, restoreSong } from './keep-songs'
import { backupSizes, copyToDrive, manualBackup, removableDrives, useBackupFrom } from './keep-usb'

const SCHEDULE_KEY = 'keep.schedule'
/** These change what is saved, so the Sunday lock refuses them like other changes. */
const WHEN_UNLOCKED = new Set(['keep2:convert:run', 'keep2:convert:add', 'keep2:song:restore', 'keep2:usb:use', 'keep2:check:setSchedule'])

export function setupKeep(p: V1Parts): { stop(): void } {
  const lib = p.lib
  const channels: string[] = []

  /** The Sunday lock lives in sunday-lock.json; read it fresh so this never disagrees with the lock itself. */
  const locked = (): boolean => {
    try {
      return !!JSON.parse(fs.readFileSync(path.join(lib.root, 'sunday-lock.json'), 'utf8')).locked
    } catch {
      return false
    }
  }
  const handle = (channel: string, fn: (e: IpcMainInvokeEvent, ...a: never[]) => unknown) => {
    channels.push(channel)
    ipcMain.handle(channel, (e, ...args) => {
      if (WHEN_UNLOCKED.has(channel) && locked()) throw new Error(LOCKED_ERROR)
      const refused = checkGate(channel)
      if (refused) throw new Error(refused)
      return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(e, ...args)
    })
  }

  // ---------------------------------------------------------------- convert to MP4

  // The same tool, in the same place, that streaming uses: downloaded once for both.
  const tool = new StreamTool(path.join(lib.root, 'tools'), (s) => p.broadcast('keep2:convert:tool', s))
  const ctx = { db: lib.db, mediaDir: lib.mediaDir, theme: p.theme }
  let running: { key: string; job: Running; progress: number | null } | null = null

  handle('keep2:convert:tool', () => tool.status())
  handle('keep2:convert:getTool', async () => {
    try {
      await tool.get()
    } catch {
      // status() carries the reason
    }
    return tool.status()
  })
  handle('keep2:convert:list', () => oldVideos(ctx, p.t('check.backgroundVideo')))
  handle('keep2:convert:state', (): ConvertProgress | null => (running ? { key: running.key, progress: running.progress } : null))
  /** One conversion at a time: a second one would only make both slow. */
  const convert = async (key: string, input: string): Promise<ConvertResult> => {
    if (running) return { ok: false, reason: 'busy' }
    const ffmpeg = tool.path()
    if (!ffmpeg) return { ok: false, reason: 'noTool' }
    let told = 0
    const job = convertFile(ffmpeg, lib.mediaDir, input, (progress) => {
      if (!running || progress === null) return
      running.progress = progress
      // A few times a second is plenty for a progress bar.
      if (Date.now() - told < 250) return
      told = Date.now()
      p.broadcast('keep2:convert:progress', { key, progress } satisfies ConvertProgress)
    })
    running = { key, job, progress: null }
    p.broadcast('keep2:convert:progress', { key, progress: null } satisfies ConvertProgress)
    try {
      return await job.done
    } finally {
      running = null
      p.broadcast('keep2:convert:progress', null)
    }
  }
  // Old-format videos inside PowerPoint files are converted as the file is brought in (src/main/import.ts).
  videoHook.ready = () => !!tool.path()
  videoHook.convert = (input) => convert(IMPORT_KEY, input)
  handle('keep2:convert:run', async (_e, target: ConvertTarget): Promise<ConvertResult> => {
    const found = target && typeof target === 'object' ? resolveTarget(ctx, target) : null
    if (!found) return { ok: false, reason: 'missing' }
    const r = await convert(targetKey(target), path.join(lib.mediaDir, found.file))
    // The moving background is part of the look: the window saves that, so every screen hears of it.
    if (r.ok && found.mediaId != null) pointAtNewFile(lib.db, found.mediaId, r.file)
    return r
  })
  // A video Zamar cannot add the usual way (.wmv, .avi…): converted on the way in. The file it came from is only read.
  handle('keep2:convert:add', async (): Promise<AddVideosResult> => {
    if (running) return { ok: false, reason: 'busy' }
    if (!tool.path()) return { ok: false, reason: 'noTool' }
    const win = p.window()
    const pick = win
      ? await dialog.showOpenDialog(win, {
          title: p.t('keep.convert.addTitle'),
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: p.t('keep.convert.fileKind'), extensions: [...OLD_VIDEO_FORMATS, 'mov', 'mp4', 'm4v', 'webm', 'ogv'] }]
        })
      : null
    if (!pick || pick.canceled || !pick.filePaths.length) return { ok: false, reason: 'cancelled' }
    const out: Extract<AddVideosResult, { ok: true }> = { ok: true, added: 0, failed: [] }
    for (const file of pick.filePaths) {
      const r = await convert(ADD_KEY, file)
      if (r.ok) {
        const m = addMedia(lib.db, { file: r.file, kind: 'video', name: nameFromPath(file), source: 'file' })
        out.added++
        // The same signal as any other new picture or video: the list of pictures shows it.
        p.broadcast('media:added', m)
      } else {
        out.failed.push({ name: path.basename(file), reason: r.reason, detail: r.detail })
        if (r.reason === 'cancelled' || r.reason === 'space') break
      }
    }
    return out
  })
  handle('keep2:convert:cancel', () => running?.job.cancel())

  // ---------------------------------------------------------------- backups

  handle('keep2:backup:now', () => manualBackup(lib.db, lib.backupsDir))
  handle('keep2:backup:sizes', () => backupSizes(lib.root, lib.mediaDir))
  handle('keep2:usb:drives', () => removableDrives())
  let copying = false
  handle('keep2:usb:copy', async (e, drive: string | null, withMedia: boolean): Promise<UsbCopyResult> => {
    if (copying) return { ok: false, reason: 'cancelled' }
    let to = typeof drive === 'string' ? drive : ''
    // Only a drive Zamar itself listed; anything else is chosen by the person in the computer's own window.
    if (to && !(await removableDrives()).some((d) => d.path === to)) to = ''
    if (!to) {
      const win = p.window()
      const pick = win ? await dialog.showOpenDialog(win, { title: p.t('keep.usb.pickTitle'), properties: ['openDirectory', 'createDirectory'] }) : null
      if (!pick || pick.canceled || !pick.filePaths[0]) return { ok: false, reason: 'cancelled' }
      to = pick.filePaths[0]
    }
    copying = true
    let told = 0
    try {
      return await copyToDrive(lib.db, lib.mediaDir, to, !!withMedia, (pr) => {
        if (Date.now() - told < 200 && pr.done < pr.total) return
        told = Date.now()
        if (!e.sender.isDestroyed()) e.sender.send('keep2:usb:progress', pr)
      })
    } finally {
      copying = false
    }
  })
  handle('keep2:usb:use', async (): Promise<UsbUseResult> => {
    const win = p.window()
    const drives = await removableDrives()
    const startAt = drives.map((d) => path.join(d.path, 'Zamar backups')).find((d) => fs.existsSync(d)) ?? drives[0]?.path
    const pick = win
      ? await dialog.showOpenDialog(win, {
          title: p.t('keep.usb.useTitle'),
          defaultPath: startAt,
          properties: ['openFile'],
          filters: [{ name: p.t('keep.usb.fileKind'), extensions: ['db'] }]
        })
      : null
    if (!pick || pick.canceled || !pick.filePaths[0]) return { ok: false, reason: 'cancelled' }
    return useBackupFrom(pick.filePaths[0], lib.backupsDir, lib.mediaDir, SCHEMA_VERSION)
  })

  handle('keep2:song:list', (_e, file: string) => {
    const full = backupPath(lib.backupsDir, file)
    return full ? backupSongs(lib.db, full) : null
  })
  handle('keep2:song:restore', (_e, file: string, songId: number) => {
    const full = backupPath(lib.backupsDir, file)
    if (!full) return { ok: false, reason: 'missing' }
    const r = restoreSong(lib.db, full, Number(songId))
    // The same signal the song lists already listen to, so the song shows up at once.
    if (r.ok) p.broadcast('songUse:changed', null)
    return r
  })

  // ---------------------------------------------------------------- the check on a timer

  // The window tells the phone remote which list is open; listen in, so the check knows too.
  let serviceId: number | null = null
  const onService = (_e: unknown, id: unknown) => {
    serviceId = typeof id === 'number' ? id : null
  }
  ipcMain.on('remote:service', onService)

  const schedule = (): CheckSchedule => cleanSchedule(getSetting<unknown>(lib, SCHEDULE_KEY, DEFAULT_SCHEDULE))
  handle('keep2:check:schedule', () => schedule())
  handle('keep2:check:setSchedule', (_e, s: Partial<CheckSchedule>) => {
    setSetting(lib, SCHEDULE_KEY, cleanSchedule({ ...s, lastRun: schedule().lastRun }))
    return schedule()
  })
  // The window asks every few seconds; it runs the check (which needs a window anyway) and says when it has.
  handle('keep2:check:due', () => {
    const due = dueCheck(schedule(), new Date())
    return due ? { ...due, serviceId } : null
  })
  handle('keep2:check:done', (_e, key: string) => {
    if (typeof key === 'string') setSetting(lib, SCHEDULE_KEY, { ...schedule(), lastRun: key })
  })

  return {
    stop() {
      running?.job.cancel()
      videoHook.ready = null
      videoHook.convert = null
      ipcMain.removeListener('remote:service', onService)
      channels.forEach((c) => ipcMain.removeHandler(c))
    }
  }
}
