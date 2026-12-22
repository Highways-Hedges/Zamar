// Bring back one song from a backup without touching anything else. A backup
// is a whole copy of the database; this opens it read-only, finds the songs
// that are gone or different now, and copies one song across.
// No Electron here, so it can be tested with temporary files.

import { DatabaseSync } from 'node:sqlite'
import { firstLinesOf, SONG_FIELDS, type BackupSong, type BackupSongList, type SongRestoreResult } from '../../shared/next/keep-logic'

type Row = Record<string, unknown>

const columns = (db: DatabaseSync, table: string): string[] => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)

function openBackup(file: string): DatabaseSync | null {
  try {
    const d = new DatabaseSync(file, { readOnly: true })
    d.prepare('SELECT COUNT(*) FROM songs').get()
    return d
  } catch {
    return null
  }
}

/** The song as it is now: found by its lasting id when the backup has one, otherwise by its number. */
function currentOf(db: DatabaseSync, old: Row): Row | undefined {
  if (typeof old.uuid === 'string' && old.uuid) {
    const byUuid = db.prepare('SELECT * FROM songs WHERE uuid = ?').get(old.uuid) as Row | undefined
    if (byUuid) return byUuid
    // Backups from before songs had lasting ids fall through to the number.
    return undefined
  }
  return db.prepare('SELECT * FROM songs WHERE id = ?').get(Number(old.id)) as Row | undefined
}

const differs = (old: Row, now: Row): boolean => SONG_FIELDS.some((f) => f in old && String(old[f] ?? '') !== String(now[f] ?? ''))

/** The songs in a backup that are gone or different now, by title. Null when the file is not a Zamar backup. */
export function backupSongs(db: DatabaseSync, backupFile: string): BackupSongList | null {
  const backup = openBackup(backupFile)
  if (!backup) return null
  try {
    const songs: BackupSong[] = []
    let same = 0
    for (const old of backup.prepare('SELECT * FROM songs ORDER BY title COLLATE NOCASE').all() as Row[]) {
      const now = currentOf(db, old)
      if (now && !differs(old, now)) {
        same++
        continue
      }
      songs.push({
        id: Number(old.id),
        title: String(old.title ?? ''),
        author: String(old.author ?? ''),
        state: now ? 'changed' : 'gone',
        firstLines: firstLinesOf(String(old.lyrics ?? ''))
      })
    }
    return { songs, same }
  } finally {
    backup.close()
  }
}

/**
 * Copy one song from the backup into Zamar. A song that still exists gets its
 * old words and details back (how it is now goes into the song's own history
 * first, so this can be undone there). A song that was deleted is added again,
 * with its old number when that is free, so lists that used it find it again.
 */
export function restoreSong(db: DatabaseSync, backupFile: string, songId: number): SongRestoreResult {
  const backup = openBackup(backupFile)
  if (!backup) return { ok: false, reason: 'broken' }
  let old: Row | undefined
  try {
    old = backup.prepare('SELECT * FROM songs WHERE id = ?').get(Number(songId)) as Row | undefined
  } finally {
    backup.close()
  }
  if (!old) return { ok: false, reason: 'gone' }

  const mine = columns(db, 'songs')
  const now = currentOf(db, old)
  const title = String(old.title ?? '')
  db.exec('BEGIN')
  try {
    let id: number
    let how: 'added' | 'replaced'
    if (now) {
      id = Number(now.id)
      how = 'replaced'
      const versionCols = columns(db, 'song_versions').filter((c) => c !== 'id' && c !== 'song_id' && c !== 'saved_at' && mine.includes(c))
      db.prepare(`INSERT INTO song_versions(song_id, ${versionCols.join(', ')}) SELECT id, ${versionCols.join(', ')} FROM songs WHERE id = ?`).run(id)
      const set = SONG_FIELDS.filter((f) => f in old! && mine.includes(f))
      db.prepare(`UPDATE songs SET ${set.map((f) => `${f} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...set.map((f) => old![f] as string | number), id)
    } else {
      how = 'added'
      // Every detail both databases know, so a backup from an older Zamar still fits.
      const cols = Object.keys(old).filter((c) => mine.includes(c) && c !== 'id' && c !== 'import_batch_id' && c !== 'updated_at')
      const idFree = !db.prepare('SELECT 1 FROM songs WHERE id = ?').get(Number(old.id))
      const names = [...(idFree ? ['id'] : []), ...cols]
      const values = [...(idFree ? [Number(old.id)] : []), ...cols.map((c) => old![c] as string | number | null)]
      const res = db.prepare(`INSERT INTO songs(${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...values)
      id = Number(res.lastInsertRowid)
      // Sharing between computers remembers deleted songs; this one is wanted again.
      if (typeof old.uuid === 'string' && old.uuid) {
        try {
          db.prepare("DELETE FROM deleted_records WHERE kind = 'song' AND uuid = ?").run(old.uuid)
        } catch {
          // a database from before sharing has no such note
        }
      }
    }
    db.exec('COMMIT')
    return { ok: true, how, id, title }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
