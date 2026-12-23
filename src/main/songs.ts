import type { DatabaseSync } from 'node:sqlite'
import type { Song, SongInput, SongSummary, SongVersion } from '../shared/types'
import { firstLine } from '../shared/song'
import { cleanCapo, cleanSteps, plainLyrics } from '../shared/chords'
import { countTags, hasTags, parseSongQuery, splitTags } from '../shared/v1a'
import { hasNumber, parseNumberQuery } from '../shared/songbook'

interface SongRow {
  id: number
  title: string
  author: string
  copyright: string
  ccli: string
  tags: string
  lyrics: string
  arrangement: string
  lines_per_slide: number
  updated_at: string
  lyrics2: string
  song_key: string
  transpose: number
  capo?: number
}

function toSong(r: SongRow): Song {
  return {
    id: r.id,
    title: r.title,
    author: r.author,
    copyright: r.copyright,
    ccli: r.ccli,
    tags: r.tags,
    lyrics: r.lyrics,
    arrangement: r.arrangement,
    linesPerSlide: r.lines_per_slide,
    updatedAt: r.updated_at,
    lyrics2: r.lyrics2 ?? '',
    key: r.song_key ?? '',
    transpose: r.transpose ?? 0,
    capo: cleanCapo(r.capo)
  }
}

export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Arabic, Urdu, Persian or Hebrew letters: scripts written with optional vowel marks. */
export const MARKED_SCRIPT = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F]/
const VOWEL_MARKS = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g

/**
 * fold(), and also without the vowel marks of Arabic, Urdu and Hebrew, so words typed
 * without them find words written with them (and the other way round). The Arabic and
 * Urdu forms of yeh and kaf count as the same letter.
 */
export function foldMarks(s: string): string {
  return fold(s)
    .replace(VOWEL_MARKS, '')
    .replace(/[\u064A\u0649]/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
}

function ftsQuery(q: string): string | null {
  const tokens = fold(q)
    .replace(/["'’]/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  if (!tokens.length) return null
  return tokens.map((t) => `"${t}"*`).join(' ')
}

/** Songs from add-ons that are turned off: left out of searches, but a service that uses one still works. */
export const hiddenSongs = new Set<number>()

export function searchSongs(db: DatabaseSync, q: string, limit = 300): SongSummary[] {
  // "#christmas joy" = songs tagged christmas (or christmas-something) with "joy" in them.
  const { tags, words } = parseSongQuery(q)
  const query = ftsQuery(words)
  // Narrow by tag in SQL first (a rough match), then exactly in code.
  const tagSql = tags.map(() => `lower(s.tags) LIKE ?`).join(' AND ')
  const tagArgs = tags.map((t) => `%${t.replace(/[%_]/g, '')}%`)
  let rows: SongRow[]
  if (!query) {
    rows = db
      .prepare(`SELECT s.* FROM songs s ${tagSql ? 'WHERE ' + tagSql : ''} ORDER BY s.title COLLATE NOCASE LIMIT ?`)
      .all(...tagArgs, tags.length ? limit * 4 : limit) as unknown as SongRow[]
  } else {
    rows = db
      .prepare(
        `SELECT s.* FROM songs_fts f JOIN songs s ON s.id = f.rowid
         WHERE songs_fts MATCH ? ${tagSql ? 'AND ' + tagSql : ''} ORDER BY bm25(songs_fts, 10.0, 2.0, 1.0) LIMIT ?`
      )
      .all(query, ...tagArgs, tags.length ? limit * 4 : limit) as unknown as SongRow[]
    // Plain words that are also a tag ("christmas") find the songs tagged with it too, after the others.
    if (!tags.length && words.length >= 3 && rows.length < limit) {
      const seen = new Set(rows.map((r) => r.id))
      const tagged = (db.prepare(`SELECT * FROM songs WHERE lower(tags) LIKE ? ORDER BY title COLLATE NOCASE LIMIT ?`).all(`%${fold(words).replace(/[%_]/g, '')}%`, limit) as unknown as SongRow[]).filter(
        (r) => !seen.has(r.id) && hasTags(r.tags, [fold(words)])
      )
      rows = [...rows, ...tagged].slice(0, limit)
    }
  }
  // A number, with or without its book ("108", "sda 108"): the songs with that number in a songbook come first.
  const byNumber = tags.length ? null : parseNumberQuery(words)
  if (byNumber) {
    const numbered = (db.prepare(`SELECT * FROM songs WHERE lower(tags) LIKE ? ORDER BY title COLLATE NOCASE`).all(`% ${byNumber.number}%`) as unknown as SongRow[]).filter((r) =>
      hasNumber(r.tags, byNumber)
    )
    const first = new Set(numbered.map((r) => r.id))
    rows = [...numbered, ...rows.filter((r) => !first.has(r.id))]
  }
  // The search index splits Arabic, Urdu and Hebrew words at their vowel marks, so words typed
  // without the marks miss songs written with them. For those scripts, also read through the songs.
  if (query && MARKED_SCRIPT.test(words) && rows.length < limit) {
    const want = foldMarks(words).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    const seen = new Set(rows.map((r) => r.id))
    const all = db.prepare(`SELECT s.* FROM songs s ${tagSql ? 'WHERE ' + tagSql : ''} ORDER BY s.title COLLATE NOCASE`).all(...tagArgs) as unknown as SongRow[]
    for (const r of all) {
      if (seen.has(r.id)) continue
      const hay = foldMarks(`${r.title}\n${r.author}\n${plainLyrics(r.lyrics)}\n${r.lyrics2 ? plainLyrics(r.lyrics2) : ''}`)
      if (want.length && want.every((t) => hay.includes(t))) rows.push(r)
    }
  }
  if (tags.length) rows = rows.filter((r) => hasTags(r.tags, tags)).slice(0, limit)
  else rows = rows.slice(0, limit)
  if (hiddenSongs.size) rows = rows.filter((r) => !hiddenSongs.has(r.id))
  const tokens = query ? foldMarks(words).split(/[^\p{L}\p{N}]+/u).filter(Boolean) : []
  const last = lastUsedFor(db, rows.map((r) => r.id))
  return rows.map((r) => {
    const summary: SongSummary = { id: r.id, title: r.title, author: r.author, firstLine: firstLine(r.lyrics) }
    const used = last.get(r.id)
    if (used) summary.lastUsed = used
    if (tokens.length && !tokens.every((t) => foldMarks(r.title).includes(t))) {
      const all = plainLyrics(r.lyrics2 ? `${r.lyrics}\n${r.lyrics2}` : r.lyrics)
      const line = all.split('\n').find((l) => !l.startsWith('[') && tokens.some((t) => foldMarks(l).includes(t)))
      if (line) summary.match = line.trim()
    }
    if (r.tags) summary.tags = splitTags(r.tags)
    return summary
  })
}

/** When each of these songs was last shown in a service. */
function lastUsedFor(db: DatabaseSync, ids: number[]): Map<number, string> {
  const out = new Map<number, string>()
  if (!ids.length) return out
  try {
    const rows = db
      .prepare(`SELECT song_id, MAX(used_at) AS used FROM song_usage WHERE song_id IN (${ids.map(() => '?').join(',')}) GROUP BY song_id`)
      .all(...ids) as { song_id: number; used: string }[]
    for (const r of rows) out.set(r.song_id, r.used)
  } catch {
    // an older library without song history
  }
  return out
}

/** Every tag used on a song, with how many songs carry it. */
export function songTags(db: DatabaseSync): { tag: string; count: number }[] {
  const rows = db.prepare(`SELECT tags FROM songs WHERE tags != ''`).all() as { tags: string }[]
  return countTags(rows.map((r) => r.tags))
}

export function getSong(db: DatabaseSync, id: number): Song | null {
  const r = db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as unknown as SongRow | undefined
  return r ? toSong(r) : null
}

function snapshot(db: DatabaseSync, id: number): void {
  db.prepare(
    `INSERT INTO song_versions(song_id, title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide, lyrics2, song_key, transpose)
     SELECT id, title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide, lyrics2, song_key, transpose FROM songs WHERE id = ?`
  ).run(id)
  // Keep the 50 most recent versions per song.
  db.prepare(
    `DELETE FROM song_versions WHERE song_id = ? AND id NOT IN
       (SELECT id FROM song_versions WHERE song_id = ? ORDER BY id DESC LIMIT 50)`
  ).run(id, id)
}

export function saveSong(db: DatabaseSync, s: SongInput, importBatchId: number | null = null): Song {
  const title = s.title.trim() || firstLine(s.lyrics) || 'Untitled song'
  const lps = Number.isFinite(s.linesPerSlide) ? Math.max(0, Math.min(12, Math.round(s.linesPerSlide))) : 2
  const cleanKey = (k: string | undefined) => (k ?? '').trim().slice(0, 8)
  if (s.id) {
    const existing = getSong(db, s.id)
    if (existing) {
      // Fields left out keep what the song has, so an older caller never wipes them.
      const lyrics2 = s.lyrics2 ?? existing.lyrics2
      const key = s.key === undefined ? existing.key : cleanKey(s.key)
      const transpose = s.transpose === undefined ? existing.transpose : cleanSteps(s.transpose)
      const capo = s.capo === undefined ? existing.capo : cleanCapo(s.capo)
      const changed =
        existing.title !== title ||
        existing.lyrics !== s.lyrics ||
        existing.author !== s.author ||
        existing.copyright !== s.copyright ||
        existing.ccli !== s.ccli ||
        existing.tags !== s.tags ||
        existing.arrangement !== s.arrangement ||
        existing.linesPerSlide !== lps ||
        existing.lyrics2 !== lyrics2 ||
        existing.key !== key ||
        existing.transpose !== transpose ||
        existing.capo !== capo
      if (!changed) return existing
      // One history entry per editing burst: skip if the last snapshot is under a minute old.
      const last = db
        .prepare(`SELECT (julianday('now') - julianday(saved_at)) * 86400 AS age FROM song_versions WHERE song_id = ? ORDER BY id DESC LIMIT 1`)
        .get(s.id) as { age: number } | undefined
      if (!last || last.age > 60) snapshot(db, s.id)
      db.prepare(
        `UPDATE songs SET title=?, author=?, copyright=?, ccli=?, tags=?, lyrics=?, arrangement=?, lines_per_slide=?,
         lyrics2=?, song_key=?, transpose=?, capo=?, updated_at=datetime('now') WHERE id=?`
      ).run(title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, lps, lyrics2, key, transpose, capo, s.id)
      return getSong(db, s.id)!
    }
  }
  const res = db
    .prepare(
      `INSERT INTO songs(title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide, import_batch_id, lyrics2, song_key, transpose, capo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, lps, importBatchId, s.lyrics2 ?? '', cleanKey(s.key), cleanSteps(s.transpose ?? 0), cleanCapo(s.capo))
  return getSong(db, Number(res.lastInsertRowid))!
}

export function deleteSong(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM songs WHERE id = ?').run(id)
}

export function songHistory(db: DatabaseSync, id: number): SongVersion[] {
  return (
    db
      .prepare('SELECT id, song_id, saved_at, title, lyrics FROM song_versions WHERE song_id = ? ORDER BY id DESC')
      .all(id) as { id: number; song_id: number; saved_at: string; title: string; lyrics: string }[]
  ).map((r) => ({ id: r.id, songId: r.song_id, savedAt: r.saved_at, title: r.title, lyrics: r.lyrics }))
}

export function restoreVersion(db: DatabaseSync, versionId: number): Song {
  const v = db.prepare('SELECT * FROM song_versions WHERE id = ?').get(versionId) as
    | (Omit<SongRow, 'id' | 'updated_at'> & { song_id: number })
    | undefined
  if (!v) throw new Error('That version no longer exists.')
  snapshot(db, v.song_id)
  db.prepare(
    `UPDATE songs SET title=?, author=?, copyright=?, ccli=?, tags=?, lyrics=?, arrangement=?, lines_per_slide=?,
     lyrics2=?, song_key=?, transpose=?, updated_at=datetime('now') WHERE id=?`
  ).run(v.title, v.author, v.copyright, v.ccli, v.tags, v.lyrics, v.arrangement, v.lines_per_slide, v.lyrics2 ?? '', v.song_key ?? '', v.transpose ?? 0, v.song_id)
  return getSong(db, v.song_id)!
}

/** Key used to spot a song that is already in the library. */
export function duplicateKey(title: string, lyrics: string): string {
  const clean = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '')
  return clean(title) + '|' + clean(firstLine(lyrics)).slice(0, 40)
}

export function existingDuplicateKeys(db: DatabaseSync): Set<string> {
  const rows = db.prepare('SELECT title, lyrics FROM songs').all() as { title: string; lyrics: string }[]
  return new Set(rows.map((r) => duplicateKey(r.title, r.lyrics)))
}
