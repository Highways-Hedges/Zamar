// Moving the Zamar folder and bringing back a backup: the file work, kept apart
// from Electron so it can be tested with temporary folders.
//
// Moving never deletes anything: the old folder stays until the person says so
// after the restart. Restoring first keeps a copy of how things are now.

import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { BackupInfo, MoveProgress } from '../../shared/system'

/** Never copied: the open database is copied separately, the rest belongs to the running Zamar. */
const SKIP = /^(zamar\.db(-wal|-shm|-journal)?|\.zamar-running|\.zamar-restore\.json|restore-pending\.json)$/

export const DB_NAME = 'zamar.db'

export interface FileEntry {
  /** Relative to the folder, with / between parts. */
  rel: string
  bytes: number
}

/** Every file in a Zamar folder that a move copies, smallest first so progress moves early. */
export function libraryFiles(root: string): FileEntry[] {
  const out: FileEntry[] = []
  const walk = (dir: string, rel: string) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${d.name}` : d.name
      if (!rel && SKIP.test(d.name)) continue
      const full = path.join(dir, d.name)
      if (d.isDirectory()) walk(full, r)
      else if (d.isFile()) out.push({ rel: r, bytes: fs.statSync(full).size })
    }
  }
  walk(root, '')
  return out.sort((a, b) => a.bytes - b.bytes || a.rel.localeCompare(b.rel))
}

const same = (a: string, b: string) => {
  const norm = (p: string) => {
    const r = path.resolve(p)
    return process.platform === 'win32' || process.platform === 'darwin' ? r.toLowerCase() : r
  }
  return norm(a) === norm(b)
}

/** Is `child` the same as `parent` or inside it? */
export function isInside(child: string, parent: string): boolean {
  if (same(child, parent)) return true
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

/**
 * Where the songs go when the person picks `chosen`: the folder itself when it is
 * empty, otherwise a new "Zamar" folder inside it. Refused when it is inside the
 * current folder (or the other way round) or already holds a Zamar folder.
 */
export function planMove(current: string, chosen: string): { to: string } | { problem: 'inside' | 'notEmpty' } {
  if (isInside(chosen, current) || isInside(current, chosen)) return { problem: 'inside' }
  const empty = (dir: string) => !fs.existsSync(dir) || fs.readdirSync(dir).filter((f) => !/^(\.DS_Store|desktop\.ini|Thumbs\.db)$/i.test(f)).length === 0
  if (empty(chosen)) return { to: chosen }
  if (fs.existsSync(path.join(chosen, DB_NAME))) return { problem: 'notEmpty' }
  const inner = path.join(chosen, 'Zamar')
  if (empty(inner)) return { to: inner }
  return { problem: 'notEmpty' }
}

/** Free space on the drive holding `dir`, or Infinity when the computer will not say. */
export function freeSpace(dir: string): number {
  try {
    let d = path.resolve(dir)
    while (!fs.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d)
    const s = fs.statfsSync(d)
    return s.bavail * s.bsize
  } catch {
    return Infinity
  }
}

async function hashFile(file: string): Promise<string> {
  const h = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) h.update(chunk as Buffer)
  return h.digest('hex')
}

/**
 * Copy a Zamar folder to `to`: a consistent copy of the open database (made by
 * SQLite itself, so nothing half-written is copied) and every other file.
 * Then check every file arrived whole. Returns the problems found (empty is good).
 */
export async function copyLibrary(
  db: DatabaseSync,
  from: string,
  to: string,
  onProgress: (p: MoveProgress) => void = () => {}
): Promise<string[]> {
  const files = libraryFiles(from)
  const total = files.reduce((n, f) => n + f.bytes, 0) * 2 + 1
  let done = 0
  fs.mkdirSync(to, { recursive: true })
  const dbTo = path.join(to, DB_NAME)
  db.exec(`VACUUM INTO '${dbTo.replace(/'/g, "''")}'`)
  // Empty folders too (e.g. media before any picture is added).
  const dirs = (dir: string, out: string): void => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      fs.mkdirSync(path.join(out, d.name), { recursive: true })
      dirs(path.join(dir, d.name), path.join(out, d.name))
    }
  }
  dirs(from, to)
  for (const f of files) {
    const dest = path.join(to, ...f.rel.split('/'))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    await fs.promises.copyFile(path.join(from, ...f.rel.split('/')), dest, fs.constants.COPYFILE_EXCL)
    done += f.bytes
    onProgress({ done, total, step: 'copy' })
  }
  return verifyCopy(db, from, to, files, (n) => onProgress({ done: done + n, total, step: 'verify' }))
}

/** Every file is there with the same bytes, and the database copy opens and holds the same songs. */
export async function verifyCopy(db: DatabaseSync, from: string, to: string, files = libraryFiles(from), onBytes: (n: number) => void = () => {}): Promise<string[]> {
  const problems: string[] = []
  let checked = 0
  for (const f of files) {
    const a = path.join(from, ...f.rel.split('/'))
    const b = path.join(to, ...f.rel.split('/'))
    try {
      if (fs.statSync(b).size !== f.bytes || (await hashFile(a)) !== (await hashFile(b))) problems.push(f.rel)
    } catch {
      problems.push(f.rel)
    }
    checked += f.bytes
    onBytes(checked)
  }
  const counts = databaseCounts(path.join(to, DB_NAME))
  const want = countsOf(db)
  if (!counts || counts.songs !== want.songs || counts.services !== want.services) problems.push(DB_NAME)
  return problems
}

function countsOf(db: DatabaseSync): { songs: number; services: number } {
  const n = (table: string) => {
    try {
      return Number((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n)
    } catch {
      return 0
    }
  }
  return { songs: n('songs'), services: n('services') }
}

/** Songs and services in a database file, or null when it is not a sound Zamar database. */
export function databaseCounts(file: string): { songs: number; services: number } | null {
  let d: DatabaseSync | null = null
  try {
    d = new DatabaseSync(file, { readOnly: true })
    const ok = d.prepare('PRAGMA quick_check').get() as Record<string, unknown> | undefined
    if (!ok || Object.values(ok)[0] !== 'ok') return null
    const tables = d.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('songs', 'settings')").all()
    if (tables.length < 2) return null
    return countsOf(d)
  } catch {
    return null
  } finally {
    try {
      d?.close()
    } catch {
      // already closed
    }
  }
}

/** Write a setting straight into a database file (e.g. the new copy, before switching to it). */
export function writeSettingTo(file: string, key: string, value: unknown): void {
  const d = new DatabaseSync(file)
  try {
    d.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value))
  } finally {
    d.close()
  }
}

// ---------------------------------------------------------------- backups

/** The backups in the folder, newest first, with what each holds. Broken files are left out. */
export function listBackups(dir: string): BackupInfo[] {
  let names: string[] = []
  try {
    names = fs.readdirSync(dir).filter((f) => /^zamar-.+\.db$/.test(f))
  } catch {
    return []
  }
  const out: BackupInfo[] = []
  for (const file of names) {
    const full = path.join(dir, file)
    const counts = databaseCounts(full)
    if (!counts) continue
    const st = fs.statSync(full)
    const m = file.match(/^zamar-(\d{4})-(\d{2})-(\d{2})\.db$/)
    // A daily backup is taken in the day, so its file time is the best "when"; the name gives the day if the time was lost.
    const named = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : 0
    const takenAt = m && Math.abs(st.mtimeMs - named) > 2 * 86400000 ? named + 12 * 3600000 : st.mtimeMs
    const kind = m ? 'daily' : file.startsWith('zamar-before-update') ? 'update' : file.startsWith('zamar-before-restore') ? 'restore' : 'other'
    out.push({ file, takenAt, kind, songs: counts.songs, services: counts.services, bytes: st.size })
  }
  return out.sort((a, b) => b.takenAt - a.takenAt)
}

/** A backup's file name from the window is only ever a plain name inside the backups folder. */
export function backupPath(dir: string, file: string): string | null {
  if (typeof file !== 'string' || !/^zamar-[\w.-]+\.db$/.test(file) || file !== path.basename(file)) return null
  const full = path.join(dir, file)
  return fs.existsSync(full) ? full : null
}

/**
 * Put a backup in place of the database. Only when Zamar has closed the database
 * (on the way out). The old -wal and -shm files go first, so SQLite cannot mix
 * them into the restored file.
 */
export function swapInDatabase(root: string, backupFile: string): void {
  const db = path.join(root, DB_NAME)
  const incoming = db + '.restoring'
  fs.copyFileSync(backupFile, incoming)
  if (!databaseCounts(incoming)) {
    fs.rmSync(incoming, { force: true })
    throw new Error('broken')
  }
  for (const extra of ['-wal', '-shm', '-journal']) fs.rmSync(db + extra, { force: true })
  fs.renameSync(incoming, db)
}

/** A name for the copy kept before a restore, e.g. before-restore-2026-12-21-0930. */
export function restoreStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `before-restore-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}
