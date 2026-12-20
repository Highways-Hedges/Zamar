// Finding pictures, videos and sound whose files have gone from the media
// folder (a half-copied library, a cleaned-up disk), and getting them back.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { LogoSettings, MediaKind, Theme } from '../../shared/types'
import type { LostFile } from '../../shared/safety'
import { mediaKindOf } from '../../shared/media'

export function listLost(db: DatabaseSync, mediaDir: string, theme: Theme, logo: LogoSettings): LostFile[] {
  const gone = (f: string) => !fs.existsSync(path.join(mediaDir, f))
  const out: LostFile[] = []
  const rows = db.prepare('SELECT id, file, kind, name FROM media ORDER BY id DESC').all() as { id: number; file: string; kind: string; name: string }[]
  for (const r of rows) if (gone(r.file)) out.push({ role: 'media', mediaId: r.id, name: r.name, file: r.file, kind: r.kind as MediaKind })
  // slide pictures of slide shows brought in from PowerPoint, Keynote or PDF
  let shows: { id: number; title: string; slides_json: string }[] = []
  try {
    shows = db.prepare('SELECT id, title, slides_json FROM presentations ORDER BY id DESC').all() as typeof shows
  } catch {
    // a library from before slide shows existed
  }
  for (const p of shows) {
    let slides: { file?: string }[] = []
    try {
      slides = JSON.parse(p.slides_json)
    } catch {
      continue
    }
    slides.forEach((s, i) => {
      if (s.file && gone(s.file)) out.push({ role: 'slide', mediaId: null, presentationId: p.id, name: `${p.title} · ${i + 1}`, file: s.file, kind: 'image' })
    })
  }
  const listed = new Set(out.map((l) => l.file))
  const look: [LostFile['role'], string | null, MediaKind][] = [
    ['background', theme.backgroundImage, 'image'],
    ['backgroundVideo', theme.backgroundVideo, 'video'],
    ['logo', logo.file, 'image']
  ]
  for (const [role, file, kind] of look) if (file && gone(file) && !listed.has(file)) out.push({ role, mediaId: null, name: '', file, kind })
  return out
}

/** The name Zamar would give a file: made from its contents. */
export async function contentName(file: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1024 * 1024 })) hash.update(chunk as Buffer)
  return hash.digest('hex').slice(0, 32) + path.extname(file).toLowerCase()
}

export const MAX_FILES_LOOKED_AT = 5000
const MAX_DEPTH = 6

/**
 * Look through a folder (and the folders inside it) for the lost files and copy
 * any that are found back into the media folder. A file matches when its
 * contents are exactly the lost file's, whatever it is called now.
 */
export async function searchFolder(folder: string, lost: LostFile[], mediaDir: string): Promise<{ found: number; lookedAt: number }> {
  const wanted = new Set(lost.map((l) => l.file))
  const extensions = new Set(lost.map((l) => path.extname(l.file).toLowerCase()))
  let found = 0
  let lookedAt = 0
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (!wanted.size || lookedAt >= MAX_FILES_LOOKED_AT || depth > MAX_DEPTH) return
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (!wanted.size || lookedAt >= MAX_FILES_LOOKED_AT) return
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (!e.name.startsWith('.') && e.name !== 'node_modules') await walk(p, depth + 1)
      } else if (e.isFile() && extensions.has(path.extname(e.name).toLowerCase()) && mediaKindOf(e.name)) {
        lookedAt++
        try {
          const real = await contentName(p)
          const name = wanted.has(real) ? real : ''
          if (name) {
            const dest = path.join(mediaDir, name)
            await fs.promises.copyFile(p, dest + '.part')
            await fs.promises.rename(dest + '.part', dest)
            wanted.delete(name)
            found++
          }
        } catch {
          // unreadable file: skip it
        }
      }
    }
  }
  await walk(folder, 0)
  return { found, lookedAt }
}
