// The Zamar library folder: zamar.db, bibles/, media/, backups/, live-state.json.
// Default location is Documents/Zamar; the chosen path is remembered in the
// app's own settings folder so the library can live on a USB drive or share.

import { app } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { migrate } from './migrations'

export interface Library {
  root: string
  db: DatabaseSync
  biblesDir: string
  mediaDir: string
  backupsDir: string
  liveStatePath: string
}

function configPath(): string {
  return path.join(app.getPath('userData'), 'config.json')
}

export function readConfig(): { libraryPath?: string } {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8'))
  } catch {
    return {}
  }
}

export function writeConfig(c: { libraryPath?: string }): void {
  fs.mkdirSync(path.dirname(configPath()), { recursive: true })
  fs.writeFileSync(configPath(), JSON.stringify(c, null, 2))
}

export function defaultLibraryPath(): string {
  if (process.env.ZAMAR_LIBRARY) return process.env.ZAMAR_LIBRARY
  return path.join(app.getPath('documents'), 'Zamar')
}

export function openLibrary(root = readConfig().libraryPath ?? defaultLibraryPath()): Library {
  const lib: Library = {
    root,
    db: undefined as unknown as DatabaseSync,
    biblesDir: path.join(root, 'bibles'),
    mediaDir: path.join(root, 'media'),
    backupsDir: path.join(root, 'backups'),
    liveStatePath: path.join(root, 'live-state.json')
  }
  for (const d of [root, lib.biblesDir, lib.mediaDir, lib.backupsDir]) fs.mkdirSync(d, { recursive: true })
  const dbPath = path.join(root, 'zamar.db')
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  lib.db = db
  migrate(db, (version) => backupNow(lib, `before-update-${version}`))
  return lib
}

// ---------------------------------------------------------------- backups

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function backupNow(lib: Library, name: string): string {
  const file = path.join(lib.backupsDir, `zamar-${name}.db`)
  if (fs.existsSync(file)) fs.rmSync(file)
  const escaped = file.replace(/'/g, "''")
  lib.db.exec(`VACUUM INTO '${escaped}'`)
  return file
}

/** Take today's backup if there is none yet, then keep the last 14 days and the last 8 Sundays. */
export function dailyBackup(lib: Library, now = new Date()): void {
  const today = stamp(now)
  const file = path.join(lib.backupsDir, `zamar-${today}.db`)
  if (!fs.existsSync(file)) {
    try {
      backupNow(lib, today)
    } catch (e) {
      console.error('Backup failed', e)
    }
  }
  pruneBackups(lib.backupsDir, now)
}

export function pruneBackups(dir: string, now = new Date()): string[] {
  const dated = fs
    .readdirSync(dir)
    .map((f) => ({ f, m: f.match(/^zamar-(\d{4})-(\d{2})-(\d{2})\.db$/) }))
    .filter((x): x is { f: string; m: RegExpMatchArray } => !!x.m)
    .map(({ f, m }) => ({ f, date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) }))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
  const keep = new Set<string>()
  const dayMs = 86400000
  for (const b of dated) if ((now.getTime() - b.date.getTime()) / dayMs < 14) keep.add(b.f)
  dated.filter((b) => b.date.getDay() === 0).slice(0, 8).forEach((b) => keep.add(b.f))
  const removed: string[] = []
  for (const b of dated) {
    if (!keep.has(b.f)) {
      fs.rmSync(path.join(dir, b.f))
      removed.push(b.f)
    }
  }
  return removed
}

// ---------------------------------------------------------------- settings

let settingKey: (key: string) => string = (key) => key

/**
 * Campuses (src/main/later/roles.ts) keep their own look and logo: they move
 * those settings to a key of their own. A campus that has not changed one yet
 * reads the usual one.
 */
export function setSettingKeys(map: (key: string) => string): void {
  settingKey = map
}

export function getSetting<T>(lib: Library, key: string, fallback: T): T {
  const own = settingKey(key)
  const get = (k: string) => lib.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined
  const row = get(own) ?? (own !== key ? get(key) : undefined)
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export function setSetting(lib: Library, key: string, value: unknown): void {
  lib.db
    .prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(settingKey(key), JSON.stringify(value))
}
