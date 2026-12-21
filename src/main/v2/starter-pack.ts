// The free starter pack, without Electron, so the tests can use it: copy the
// pack's files into the media folder and add them to the media list once.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import type { MediaInfo } from '../../shared/types'
import { STARTER_CREDIT, STARTER_LICENCE, STARTER_PACK, type StarterAddResult, type StarterStatus } from '../../shared/v2/starter'
import { addMedia, storeFile, updateMedia } from '../media'

/** The pack's files that exist in the folder. */
function present(packDir: string) {
  return STARTER_PACK.filter((a) => fs.existsSync(path.join(packDir, a.file)))
}

/** Copy the pack's files into the media folder (each is stored once, by its contents). Pack file -> media file. */
export function storePack(packDir: string, mediaDir: string, only?: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const a of present(packDir)) {
    if (only && !only.includes(a.file)) continue
    const src = path.join(packDir, a.file)
    // Reading 10 MB each time the media list opens is wasteful: remember the name.
    const known = stored.get(src)
    out[a.file] = known && fs.existsSync(path.join(mediaDir, known)) ? known : storeFile(mediaDir, src)
    stored.set(src, out[a.file])
  }
  return out
}

const stored = new Map<string, string>()

export function packStatus(db: DatabaseSync, packDir: string, mediaDir: string): StarterStatus {
  const files = storePack(packDir, mediaDir)
  const stored = Object.values(files)
  const q = db.prepare('SELECT 1 FROM media WHERE file = ?')
  const added = stored.filter((f) => q.get(f)).length
  return { available: stored.length > 0, total: STARTER_PACK.length, added }
}

/**
 * Add the whole pack to the media list. Pressing it twice adds nothing new:
 * files are named by their contents and the list keeps one entry per file.
 */
export function addPack(db: DatabaseSync, packDir: string, mediaDir: string, only?: string[]): StarterAddResult {
  const files = storePack(packDir, mediaDir, only)
  const has = db.prepare('SELECT 1 FROM media WHERE file = ?')
  const items: MediaInfo[] = []
  let added = 0
  // Added last-first, so the newest-first media list shows them in the pack's order.
  for (const a of [...STARTER_PACK].reverse()) {
    const file = files[a.file]
    if (!file) continue
    const isNew = !has.get(file)
    let m = addMedia(db, { file, kind: a.kind, name: a.name, source: 'free', licence: STARTER_LICENCE, credit: STARTER_CREDIT, sourceUrl: '', freeToUse: true })
    if (isNew) {
      added++
      // Zamar's own pictures need no credit line on the big screen; moving ones go round and round, silently.
      m = updateMedia(db, m.id, a.kind === 'video' ? { showCredit: false, loop: true, sound: false } : { showCredit: false }) ?? m
    }
    items.unshift(m)
  }
  return { items, added }
}
