// Convert an old video (.wmv, .avi and the like) to an MP4 every computer
// plays. Uses ffmpeg, the tool streaming already downloads (record-tool.ts).
// The old file is never changed or removed: the new one is written beside it
// and the entry in the list of pictures and videos is pointed at it.
// No Electron here, so it can be tested with a real ffmpeg.

import type { DatabaseSync } from 'node:sqlite'
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { ItemRef, Theme } from '../../shared/types'
import { convertArgs, durationFrom, isOldVideo, progressFrom, type ConvertResult, type ConvertTarget, type OldVideo } from '../../shared/next/keep-logic'
import { getMedia, replaceMediaFile, storeFile } from '../media'
import { freeSpace } from '../v1b/folder'

export interface ConvertContext {
  db: DatabaseSync
  mediaDir: string
  theme(): Theme
}

/** The file a target points at now, and the entry to update afterwards. */
export function resolveTarget(ctx: ConvertContext, t: ConvertTarget): { file: string; mediaId: number | null; name: string } | null {
  if (t.kind === 'background') {
    const file = ctx.theme().backgroundVideo
    return file ? { file, mediaId: null, name: '' } : null
  }
  let mediaId: number | null = t.kind === 'media' ? Number(t.mediaId) : null
  if (t.kind === 'serviceItem') {
    const row = ctx.db.prepare('SELECT ref_json FROM service_items WHERE id = ?').get(Number(t.serviceItemId)) as { ref_json: string } | undefined
    try {
      const ref = row ? (JSON.parse(row.ref_json) as ItemRef) : null
      if (ref?.kind === 'media') mediaId = ref.mediaId
    } catch {
      // not a video from the list
    }
  }
  if (mediaId == null) return null
  const m = getMedia(ctx.db, mediaId)
  return m && m.kind === 'video' ? { file: m.file, mediaId, name: m.name } : null
}

/** Every video Zamar knows that is in an old format, and the moving background when it is one. */
export function oldVideos(ctx: ConvertContext, backgroundName: string): OldVideo[] {
  const out: OldVideo[] = []
  const size = (file: string): number | null => {
    try {
      return fs.statSync(path.join(ctx.mediaDir, file)).size
    } catch {
      return null
    }
  }
  const ext = (file: string) => path.extname(file).toUpperCase()
  const bg = ctx.theme().backgroundVideo
  if (bg && isOldVideo(bg)) {
    const bytes = size(bg)
    if (bytes !== null) out.push({ target: { kind: 'background' }, name: backgroundName, ext: ext(bg), bytes })
  }
  const rows = ctx.db.prepare("SELECT id, file, name FROM media WHERE kind = 'video' ORDER BY name COLLATE NOCASE").all() as { id: number; file: string; name: string }[]
  for (const r of rows) {
    if (!isOldVideo(r.file)) continue
    const bytes = size(r.file)
    if (bytes !== null) out.push({ target: { kind: 'media', mediaId: r.id }, name: r.name, ext: ext(r.file), bytes })
  }
  return out
}

export interface Running {
  done: Promise<ConvertResult>
  cancel(): void
}

/**
 * Run ffmpeg on one video (in the media folder or anywhere on the computer).
 * On success the MP4 is stored in the media folder under a name made from its
 * contents (like every other file there) and that name is returned. The
 * video it was made from is only read.
 */
export function convertFile(ffmpeg: string, mediaDir: string, input: string, onProgress: (p: number | null) => void = () => {}): Running {
  const temp = path.join(mediaDir, `converting-${process.pid}-${Date.now()}.mp4.part`)
  let child: ChildProcess | null = null
  let cancelled = false
  const done = new Promise<ConvertResult>((resolve) => {
    let bytes = 0
    try {
      bytes = fs.statSync(input).size
    } catch {
      return resolve({ ok: false, reason: 'missing' })
    }
    // An MP4 is usually smaller, but never assume: room for the same size again, twice (the copy into place).
    if (freeSpace(mediaDir) < bytes * 2 + 50_000_000) return resolve({ ok: false, reason: 'space' })
    let log = ''
    let duration: number | null = null
    const finish = (r: ConvertResult) => {
      fs.rmSync(temp, { force: true })
      resolve(r)
    }
    try {
      child = spawn(ffmpeg, convertArgs(input, temp), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      return finish({ ok: false, reason: 'failed', detail: e instanceof Error ? e.message : String(e) })
    }
    child.stderr?.on('data', (d: Buffer) => {
      log = (log + d.toString()).slice(-8000)
      duration ??= durationFrom(log)
    })
    child.stdout?.on('data', (d: Buffer) => onProgress(progressFrom(d.toString(), duration)))
    child.on('error', (e) => finish({ ok: false, reason: 'failed', detail: e.message }))
    child.on('close', (code) => {
      if (cancelled) return finish({ ok: false, reason: 'cancelled' })
      let size = 0
      try {
        size = fs.statSync(temp).size
      } catch {
        // nothing was written
      }
      if (code !== 0 || size < 1000) {
        const last = log.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ')
        return finish({ ok: false, reason: /No space left/i.test(log) ? 'space' : 'failed', detail: last.slice(0, 300) })
      }
      try {
        // storeFile names by what the file is called, so give it the right ending first.
        const ready = temp.replace(/\.part$/, '')
        fs.renameSync(temp, ready)
        try {
          const name = storeFile(mediaDir, ready)
          finish({ ok: true, file: name, bytes: size })
        } finally {
          fs.rmSync(ready, { force: true })
        }
      } catch (e) {
        finish({ ok: false, reason: 'failed', detail: e instanceof Error ? e.message : String(e) })
      }
    })
  })
  return {
    done,
    cancel() {
      cancelled = true
      child?.kill()
    }
  }
}

/** After a good conversion: the entry now shows the MP4. The old file stays in the media folder. */
export function pointAtNewFile(db: DatabaseSync, mediaId: number, file: string): void {
  replaceMediaFile(db, mediaId, file)
}
