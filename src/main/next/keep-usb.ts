// "Back up now", copying a backup to a USB stick, and using a backup that is
// on a USB stick. The file work only: no Electron here, so it can be tested
// with temporary folders standing in for the stick.

import { DatabaseSync } from 'node:sqlite'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  manualToRemove,
  MANUAL_PREFIX,
  parseWindowsDrives,
  timeStamp,
  USB_FOLDER,
  USB_PREFIX,
  type BackupSizes,
  type DriveInfo,
  type UsbCopyResult,
  type UsbProgress,
  type UsbUseResult
} from '../../shared/next/keep-logic'
import { databaseCounts, DB_NAME, freeSpace } from '../v1b/folder'

const sqlText = (s: string) => `'${s.replace(/'/g, "''")}'`

/** A backup right now, beside the daily ones. Returns its file name. Only the newest few are kept. */
export function manualBackup(db: DatabaseSync, backupsDir: string, now = new Date()): string {
  fs.mkdirSync(backupsDir, { recursive: true })
  const name = `${MANUAL_PREFIX}${timeStamp(now, true)}.db`
  const file = path.join(backupsDir, name)
  fs.rmSync(file, { force: true })
  db.exec(`VACUUM INTO ${sqlText(file)}`)
  for (const old of manualToRemove(fs.readdirSync(backupsDir))) fs.rmSync(path.join(backupsDir, old), { force: true })
  return name
}

function mediaFiles(mediaDir: string): { rel: string; bytes: number }[] {
  const out: { rel: string; bytes: number }[] = []
  const walk = (dir: string, rel: string) => {
    let list: fs.Dirent[] = []
    try {
      list = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const d of list) {
      const r = rel ? `${rel}/${d.name}` : d.name
      // Half-written files (a download or a conversion under way) are not part of a backup.
      if (d.isDirectory()) walk(path.join(dir, d.name), r)
      else if (d.isFile() && !/\.part$/.test(d.name)) out.push({ rel: r, bytes: fs.statSync(path.join(dir, d.name)).size })
    }
  }
  walk(mediaDir, '')
  return out.sort((a, b) => a.bytes - b.bytes || a.rel.localeCompare(b.rel))
}

export function backupSizes(root: string, mediaDir: string): BackupSizes {
  let dataBytes = 0
  try {
    dataBytes = fs.statSync(path.join(root, DB_NAME)).size
  } catch {
    // nothing saved yet
  }
  const media = mediaFiles(mediaDir)
  return { dataBytes, mediaBytes: media.reduce((n, f) => n + f.bytes, 0), mediaFiles: media.length }
}

async function hashFile(file: string): Promise<string> {
  const h = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) h.update(chunk as Buffer)
  return h.digest('hex')
}

const README = [
  'Zamar backup',
  '',
  'zamar.db holds the songs, service lists and settings.',
  'The media folder (when it is here) holds the pictures, videos and sound files.',
  '',
  'To use it: in Zamar open Settings, "Restore a backup", then "Use a backup from a USB stick"',
  'and pick the zamar.db file in this folder.',
  ''
].join('\r\n')

/**
 * Copy a backup onto a stick (or any folder): a new dated folder inside
 * "Zamar backups" holding zamar.db and, when asked, the media folder. Every
 * file is read back and compared, because cheap sticks do lose files.
 * Nothing already on the stick is changed or removed.
 */
export async function copyToDrive(
  db: DatabaseSync,
  mediaDir: string,
  drive: string,
  withMedia: boolean,
  onProgress: (p: UsbProgress) => void = () => {},
  now = new Date()
): Promise<UsbCopyResult> {
  const media = withMedia ? mediaFiles(mediaDir) : []
  const base = path.join(drive, USB_FOLDER)
  let folder = path.join(base, timeStamp(now))
  for (let n = 2; fs.existsSync(folder); n++) folder = path.join(base, `${timeStamp(now)} (${n})`)
  try {
    fs.mkdirSync(folder, { recursive: true })
  } catch (e) {
    return { ok: false, reason: 'notWritable', detail: e instanceof Error ? e.message : String(e) }
  }
  const undo = () => fs.rmSync(folder, { recursive: true, force: true })
  try {
    // The database is copied on this computer first: SQLite writing straight to a slow stick can time out.
    const temp = path.join(os.tmpdir(), `zamar-usb-${process.pid}-${Date.now()}.db`)
    let dataBytes = 0
    try {
      db.exec(`VACUUM INTO ${sqlText(temp)}`)
      dataBytes = fs.statSync(temp).size
      const need = dataBytes + media.reduce((n, f) => n + f.bytes, 0)
      if (freeSpace(folder) < need * 1.02 + 5_000_000) {
        undo()
        return { ok: false, reason: 'space' }
      }
      const total = need * 2
      let done = 0
      const copy = async (from: string, rel: string, bytes: number): Promise<void> => {
        const to = path.join(folder, ...rel.split('/'))
        fs.mkdirSync(path.dirname(to), { recursive: true })
        await fs.promises.copyFile(from, to)
        done += bytes
        onProgress({ done, total })
      }
      await copy(temp, DB_NAME, dataBytes)
      for (const f of media) await copy(path.join(mediaDir, ...f.rel.split('/')), `media/${f.rel}`, f.bytes)
      // Read everything back.
      const bad: string[] = []
      const check = async (from: string, rel: string, bytes: number): Promise<void> => {
        const to = path.join(folder, ...rel.split('/'))
        try {
          if (fs.statSync(to).size !== bytes || (await hashFile(from)) !== (await hashFile(to))) bad.push(rel)
        } catch {
          bad.push(rel)
        }
        done += bytes
        onProgress({ done, total })
      }
      await check(temp, DB_NAME, dataBytes)
      for (const f of media) await check(path.join(mediaDir, ...f.rel.split('/')), `media/${f.rel}`, f.bytes)
      if (!bad.length && !databaseCounts(path.join(folder, DB_NAME))) bad.push(DB_NAME)
      if (bad.length) {
        undo()
        return { ok: false, reason: 'failed', detail: bad.slice(0, 5).join(', ') }
      }
      fs.writeFileSync(path.join(folder, 'READ ME.txt'), README)
      return { ok: true, folder, files: media.length + 1, bytes: need }
    } finally {
      fs.rmSync(temp, { force: true })
    }
  } catch (e) {
    undo()
    const code = (e as NodeJS.ErrnoException).code
    return { ok: false, reason: code === 'ENOSPC' ? 'space' : code === 'EACCES' || code === 'EPERM' || code === 'EROFS' ? 'notWritable' : 'failed', detail: e instanceof Error ? e.message : String(e) }
  }
}

/** The data version a database file was saved with. */
function dataVersion(file: string): number {
  const d = new DatabaseSync(file, { readOnly: true })
  try {
    return Number((d.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)
  } finally {
    d.close()
  }
}

/**
 * Take a backup file from a stick into Zamar's own backups, so it shows in the
 * list like any other. Pictures and videos saved beside it are added too when
 * Zamar does not have them (nothing is replaced).
 */
export function useBackupFrom(file: string, backupsDir: string, mediaDir: string, ourVersion: number, now = new Date()): UsbUseResult {
  if (!databaseCounts(file)) return { ok: false, reason: 'broken' }
  // A backup from a newer Zamar cannot be opened by this one.
  if (dataVersion(file) > ourVersion) return { ok: false, reason: 'newer' }
  fs.mkdirSync(backupsDir, { recursive: true })
  const name = `${USB_PREFIX}${timeStamp(now, true)}.db`
  fs.copyFileSync(file, path.join(backupsDir, name))
  let mediaAdded = 0
  const from = path.join(path.dirname(file), 'media')
  if (fs.existsSync(from)) {
    for (const f of mediaFiles(from)) {
      const to = path.join(mediaDir, ...f.rel.split('/'))
      if (fs.existsSync(to)) continue
      fs.mkdirSync(path.dirname(to), { recursive: true })
      fs.copyFileSync(path.join(from, ...f.rel.split('/')), to + '.part')
      fs.renameSync(to + '.part', to)
      mediaAdded++
    }
  }
  return { ok: true, file: name, mediaAdded }
}

// ---------------------------------------------------------------- finding the stick

const run = (cmd: string, args: string[]): Promise<string> =>
  new Promise((resolve) => {
    execFile(cmd, args, { timeout: 8000, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout)))
  })

function writable(dir: string): boolean {
  try {
    fs.accessSync(dir, fs.constants.W_OK)
    return true
  } catch {
    return false
  }
}

/** Folders that are drives mounted under `parent` (macOS /Volumes, Linux /media/<name>). */
export function mountedUnder(parent: string): DriveInfo[] {
  let names: string[] = []
  try {
    names = fs.readdirSync(parent)
  } catch {
    return []
  }
  const out: DriveInfo[] = []
  for (const name of names) {
    if (name.startsWith('.')) continue
    const p = path.join(parent, name)
    try {
      // The Mac's own disk shows in /Volumes as a link to "/".
      if (fs.realpathSync(p) === '/' || !fs.statSync(p).isDirectory() || !writable(p)) continue
    } catch {
      continue
    }
    out.push({ path: p, name, freeBytes: freeSpace(p) })
  }
  return out
}

/**
 * The USB sticks and other removable drives plugged in now. When none is
 * found (or the computer will not say), the window offers "Choose a folder".
 * ZAMAR_TEST_USB (folders separated like PATH) stands in for sticks in automatic checks.
 */
export async function removableDrives(): Promise<DriveInfo[]> {
  const test = process.env.ZAMAR_TEST_USB
  if (test !== undefined) {
    return test
      .split(path.delimiter)
      .filter((p) => p && fs.existsSync(p))
      .map((p) => ({ path: p, name: path.basename(p), freeBytes: freeSpace(p) }))
  }
  if (process.platform === 'win32') {
    const ps = "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=2' | Select-Object DeviceID,VolumeName,FreeSpace | ConvertTo-Json -Compress"
    return parseWindowsDrives(await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps])).filter((d) => fs.existsSync(d.path))
  }
  if (process.platform === 'darwin') return mountedUnder('/Volumes')
  const user = os.userInfo().username
  return [...mountedUnder(path.join('/media', user)), ...mountedUnder(path.join('/run/media', user))]
}
