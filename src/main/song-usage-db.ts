// Song history in the database: which songs went on the big screen, and when.
// No Electron here, so it is tested directly (tests/songs2.test.ts).

import type { DatabaseSync } from 'node:sqlite'
import { SAME_USE_HOURS, isoDate, type SongUseEntry, type SongUseReport } from '../shared/song-usage'
import { getSong } from './songs'

const pad = (n: number) => String(n).padStart(2, '0')
/** Local date and time as Zamar stores it: "YYYY-MM-DD HH:MM". */
export const stamp = (d: Date): string => `${isoDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`

/**
 * Write down that a song was shown. A second showing within a few hours is the same
 * use (a rehearsal before the service, or going back to the chorus), so it is not
 * counted twice. Returns true when a new use was written.
 */
export function recordUse(
  db: DatabaseSync,
  songId: number,
  opts: { now?: Date; serviceId?: number | null; serviceName?: string; translated?: boolean } = {}
): boolean {
  const song = getSong(db, songId)
  if (!song) return false
  const now = opts.now ?? new Date()
  const since = stamp(new Date(now.getTime() - SAME_USE_HOURS * 3600 * 1000))
  const recent = db.prepare('SELECT id, translated FROM song_usage WHERE song_id = ? AND used_at > ? ORDER BY used_at DESC LIMIT 1').get(songId, since) as
    | { id: number; translated: number }
    | undefined
  if (recent) {
    if (opts.translated && !recent.translated) db.prepare('UPDATE song_usage SET translated = 1 WHERE id = ?').run(recent.id)
    return false
  }
  db.prepare(
    `INSERT INTO song_usage(song_id, used_at, service_id, service_name, title, author, copyright, ccli, translated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(songId, stamp(now), opts.serviceId ?? null, opts.serviceName ?? '', song.title, song.author, song.copyright, song.ccli, opts.translated ? 1 : 0)
  return true
}

/** Add a use by hand for a given day (e.g. sung without the screen). Noon, so it never falls on the day before. */
export function addUse(db: DatabaseSync, songId: number, date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0)
  const song = getSong(db, songId)
  if (!song) return false
  db.prepare(
    `INSERT INTO song_usage(song_id, used_at, service_name, title, author, copyright, ccli) VALUES (?, ?, '', ?, ?, ?, ?)`
  ).run(songId, stamp(d), song.title, song.author, song.copyright, song.ccli)
  return true
}

export function removeUse(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM song_usage WHERE id = ?').run(id)
}

export function usesOfSong(db: DatabaseSync, songId: number): SongUseEntry[] {
  return (
    db.prepare('SELECT id, song_id, used_at, service_name FROM song_usage WHERE song_id = ? ORDER BY used_at DESC').all(songId) as {
      id: number
      song_id: number
      used_at: string
      service_name: string
    }[]
  ).map((r) => ({ id: r.id, songId: r.song_id, usedAt: r.used_at, serviceName: r.service_name }))
}

/**
 * Uses per song between two dates, inclusive. The song's current title, authors and
 * CCLI number are used (they may have been fixed since); a deleted song keeps what
 * was written down when it was shown.
 */
export function usageReport(db: DatabaseSync, from: string, to: string): SongUseReport {
  const rows = db
    .prepare(
      `SELECT u.song_id AS songId,
              COALESCE(s.title, MAX(u.title)) AS title,
              COALESCE(s.author, MAX(u.author)) AS author,
              COALESCE(s.copyright, MAX(u.copyright)) AS copyright,
              COALESCE(NULLIF(s.ccli, ''), MAX(u.ccli)) AS ccli,
              COUNT(*) AS digital,
              SUM(u.translated) AS translated,
              MIN(u.used_at) AS firstUsed,
              MAX(u.used_at) AS lastUsed
       FROM song_usage u LEFT JOIN songs s ON s.id = u.song_id
       WHERE u.used_at >= ? AND u.used_at < ?
       GROUP BY u.song_id
       ORDER BY digital DESC, title COLLATE NOCASE`
    )
    .all(from, nextDay(to)) as unknown as SongUseReport['rows']
  for (const r of rows) {
    r.ccli = (r.ccli ?? '').trim()
    r.translated = Number(r.translated) || 0
  }
  return {
    from,
    to,
    rows,
    total: rows.reduce((n, r) => n + r.digital, 0),
    missingNumbers: rows.filter((r) => !/\d/.test(r.ccli)).length
  }
}

function nextDay(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return '9999-12-31'
  return isoDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1))
}

export function serviceOfItem(db: DatabaseSync, itemId: number | null): { id: number; name: string } | null {
  if (itemId == null) return null
  const r = db.prepare('SELECT s.id, s.name FROM service_items i JOIN services s ON s.id = i.service_id WHERE i.id = ?').get(itemId) as
    | { id: number; name: string }
    | undefined
  return r ? { id: r.id, name: r.name } : null
}

