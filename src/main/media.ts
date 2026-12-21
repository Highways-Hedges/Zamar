// The church's pictures, videos and sound files. Files live in the library's
// media folder, named by their contents, so the same picture is stored once
// and everything still works on Sunday with no internet.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { MediaInfo, MediaKind, MediaPatch, MediaSource } from '../shared/types'
import { extensionForImageType, mediaKindOf, sniffImage } from '../shared/media'

interface Row {
  id: number
  file: string
  kind: string
  name: string
  source: string
  licence: string
  credit: string
  source_url: string
  free_to_use: number
  dim: number
  loop: number
  sound: number
  show_credit: number
  created_at: string
}

function toInfo(r: Row): MediaInfo {
  return {
    id: r.id,
    file: r.file,
    kind: r.kind as MediaKind,
    name: r.name,
    source: r.source as MediaSource,
    licence: r.licence,
    credit: r.credit,
    sourceUrl: r.source_url,
    freeToUse: !!r.free_to_use,
    dim: r.dim,
    loop: !!r.loop,
    sound: !!r.sound,
    showCredit: !!r.show_credit,
    createdAt: r.created_at
  }
}

/** Biggest file Zamar will download from the internet: 60 MB. */
export const MAX_DOWNLOAD = 60 * 1024 * 1024

/** Write bytes into the media folder under a name made from their contents. Returns the file name. */
export function storeBytes(mediaDir: string, bytes: Uint8Array, ext: string): string {
  const name = createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.' + ext.replace(/^\./, '').toLowerCase()
  const dest = path.join(mediaDir, name)
  if (!fs.existsSync(dest)) {
    const tmp = dest + '.part'
    fs.writeFileSync(tmp, bytes)
    fs.renameSync(tmp, dest)
  }
  return name
}

/** Copy a file from the computer into the media folder. Large videos are streamed, not read whole. */
export function storeFile(mediaDir: string, src: string): string {
  const ext = path.extname(src).toLowerCase()
  const hash = createHash('sha256')
  const fd = fs.openSync(src, 'r')
  try {
    const buf = Buffer.alloc(1024 * 1024)
    let n: number
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) hash.update(buf.subarray(0, n))
  } finally {
    fs.closeSync(fd)
  }
  const name = hash.digest('hex').slice(0, 32) + ext
  const dest = path.join(mediaDir, name)
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(src, dest + '.part')
    fs.renameSync(dest + '.part', dest)
  }
  return name
}

/** Decode a data: URL holding a picture (Google Images often uses these for previews). */
export function decodeDataUrl(url: string): { bytes: Uint8Array; ext: string } | null {
  const m = url.match(/^data:([^;,]+)?(;base64)?,(.*)$/s)
  if (!m) return null
  const bytes = m[2] ? new Uint8Array(Buffer.from(m[3], 'base64')) : new TextEncoder().encode(decodeURIComponent(m[3]))
  const ext = (m[1] && extensionForImageType(m[1])) || sniffImage(bytes)
  return ext ? { bytes, ext } : null
}

/** Work out what a downloaded file is; only pictures are accepted. */
export function pictureExtension(contentType: string | null, bytes: Uint8Array): string | null {
  return sniffImage(bytes) ?? (contentType ? extensionForImageType(contentType) : null)
}

export interface NewMedia {
  file: string
  kind: MediaKind
  name: string
  source?: MediaSource
  licence?: string
  credit?: string
  sourceUrl?: string
  freeToUse?: boolean
}

export function addMedia(db: DatabaseSync, m: NewMedia): MediaInfo {
  // The same file added twice is the same picture: keep one entry.
  const existing = db.prepare('SELECT * FROM media WHERE file = ?').get(m.file) as Row | undefined
  if (existing) return toInfo(existing)
  const res = db
    .prepare('INSERT INTO media(file, kind, name, source, licence, credit, source_url, free_to_use) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(m.file, m.kind, m.name.trim() || m.file, m.source ?? 'file', m.licence ?? '', m.credit ?? '', m.sourceUrl ?? '', m.freeToUse ? 1 : 0)
  return getMedia(db, Number(res.lastInsertRowid))!
}

/** Name to show for a file from the computer: its file name without the extension. */
export function nameFromPath(p: string): string {
  return path.basename(p, path.extname(p)).replace(/[_]+/g, ' ').trim()
}

export function addMediaFile(db: DatabaseSync, mediaDir: string, src: string): MediaInfo | null {
  const kind = mediaKindOf(src)
  if (!kind) return null
  const file = storeFile(mediaDir, src)
  return addMedia(db, { file, kind, name: nameFromPath(src), source: 'file' })
}

export function getMedia(db: DatabaseSync, id: number): MediaInfo | null {
  const r = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as Row | undefined
  return r ? toInfo(r) : null
}

/** Pictures and videos from add-ons that are turned off: left out of the list, but a service that uses one still works. */
export const hiddenMedia = new Set<number>()

export function listMedia(db: DatabaseSync, q = ''): MediaInfo[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const where = words.map(() => "(lower(name) LIKE ? ESCAPE '\\' OR lower(credit) LIKE ? ESCAPE '\\')").join(' AND ')
  const args = words.flatMap((w) => {
    const like = '%' + w.replace(/[\\%_]/g, (c) => '\\' + c) + '%'
    return [like, like]
  })
  const rows = db.prepare(`SELECT * FROM media ${where ? 'WHERE ' + where : ''} ORDER BY id DESC LIMIT 500`).all(...args) as unknown as Row[]
  return rows.filter((r) => !hiddenMedia.has(r.id)).map(toInfo)
}

export function updateMedia(db: DatabaseSync, id: number, patch: MediaPatch): MediaInfo | null {
  const cur = getMedia(db, id)
  if (!cur) return null
  const next = {
    name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim() : cur.name,
    dim: patch.dim === undefined ? cur.dim : Math.max(0, Math.min(80, Math.round(Number(patch.dim) || 0))),
    loop: patch.loop === undefined ? cur.loop : !!patch.loop,
    sound: patch.sound === undefined ? cur.sound : !!patch.sound,
    showCredit: patch.showCredit === undefined ? cur.showCredit : !!patch.showCredit
  }
  db.prepare('UPDATE media SET name = ?, dim = ?, loop = ?, sound = ?, show_credit = ? WHERE id = ?').run(
    next.name,
    next.dim,
    next.loop ? 1 : 0,
    next.sound ? 1 : 0,
    next.showCredit ? 1 : 0,
    id
  )
  return getMedia(db, id)
}

/** Point an entry at a new file (e.g. a cropped copy). The old file stays on disk for backups and old services. */
export function replaceMediaFile(db: DatabaseSync, id: number, file: string): MediaInfo | null {
  db.prepare('UPDATE media SET file = ? WHERE id = ?').run(file, id)
  return getMedia(db, id)
}

/** Remove from the list. The file is kept, because a background or an older service may still use it. */
export function removeMedia(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM media WHERE id = ?').run(id)
}
