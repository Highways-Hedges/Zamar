// The portable service file (.zamar): today's list with its songs, pictures,
// videos and look packed into one file, to carry to another computer.

import { cleanTextRef } from '../../shared/v1a'
import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { DEFAULT_LOGO, DEFAULT_THEME, type ItemRef, type LogoSettings, type SongInput, type Theme } from '../../shared/types'
import {
  checkManifest,
  safeMediaName,
  SERVICE_FILE_FORMAT,
  SERVICE_FILE_VERSION,
  type PackedMedia,
  type PackedPresentation,
  type PackedRef,
  type ServiceManifest
} from '../../shared/safety'
import { mediaKindOf } from '../../shared/media'
import type { BibleStore } from '../bibles'
import { duplicateKey, getSong, saveSong } from '../songs'
import { addMedia, getMedia, updateMedia } from '../media'
import { getPresentation, savePresentation } from '../presentations'
import * as services from '../services'
import { MAX_ZIP_BYTES, writeZip, ZipReader, type ZipSource } from './zipfile'

export class ServiceFileError extends Error {
  constructor(public code: 'notZamar' | 'newer' | 'tooBig' | 'damaged') {
    super(code)
  }
}

export interface PackContext {
  db: DatabaseSync
  bibles: BibleStore
  mediaDir: string
  appVersion: string
  theme: Theme
  logo: LogoSettings
}

export interface Packed {
  manifest: ServiceManifest
  /** Media file names to put in the zip. */
  files: string[]
  skipped: string[]
}

/** Gather everything a service needs into a manifest. */
export function packService(ctx: PackContext, serviceId: number): Packed {
  const svc = services.listServices(ctx.db).find((s) => s.id === serviceId)
  if (!svc) throw new ServiceFileError('damaged')
  const songs: SongInput[] = []
  const songIndex = new Map<number, number>()
  const media: PackedMedia[] = []
  const mediaIndex = new Map<number, number>()
  const presentations: PackedPresentation[] = []
  const presentationIndex = new Map<number, number>()
  const files = new Set<string>()
  const skipped: string[] = []
  const items: ServiceManifest['items'] = []
  const has = (file: string | null): file is string => !!file && fs.existsSync(path.join(ctx.mediaDir, file))

  for (const it of services.serviceItems(ctx.db, serviceId)) {
    const ref = it.ref as ItemRef & { parallelBibleId?: string; thirdBibleId?: string; versionsLayout?: 'under' | 'side' }
    let packed: PackedRef | null = null
    if (ref.kind === 'song') {
      let i = songIndex.get(ref.songId)
      if (i === undefined) {
        const s = getSong(ctx.db, ref.songId)
        if (s) {
          i = songs.length
          songIndex.set(ref.songId, i)
          songs.push({ title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: s.tags, lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide, lyrics2: s.lyrics2, key: s.key, transpose: s.transpose })
        }
      }
      if (i !== undefined) packed = { kind: 'song', song: i }
    } else if (ref.kind === 'bible') {
      const info = ctx.bibles.get(ref.bibleId)
      const second = ref.parallelBibleId ? ctx.bibles.get(ref.parallelBibleId) : undefined
      packed = {
        kind: 'bible',
        bibleId: ref.bibleId,
        abbreviation: info?.abbreviation ?? '',
        name: info?.name ?? ref.bibleId,
        ref: ref.ref,
        ...(ref.parallelBibleId ? { parallel: { bibleId: ref.parallelBibleId, abbreviation: second?.abbreviation ?? '', name: second?.name ?? ref.parallelBibleId } } : {}),
        ...(ref.thirdBibleId ? { third: { bibleId: ref.thirdBibleId, abbreviation: ctx.bibles.get(ref.thirdBibleId)?.abbreviation ?? '', name: ctx.bibles.get(ref.thirdBibleId)?.name ?? ref.thirdBibleId } } : {}),
        ...(ref.versionsLayout === 'side' ? { versionsLayout: 'side' as const } : {})
      }
    } else if (ref.kind === 'media') {
      let i = mediaIndex.get(ref.mediaId)
      if (i === undefined) {
        const m = getMedia(ctx.db, ref.mediaId)
        if (m && has(m.file)) {
          i = media.length
          mediaIndex.set(ref.mediaId, i)
          const { id: _id, createdAt: _at, ...rest } = m
          media.push(rest)
          files.add(m.file)
        }
      }
      if (i !== undefined) packed = { kind: 'media', media: i }
    } else if (ref.kind === 'presentation') {
      let i = presentationIndex.get(ref.presentationId)
      if (i === undefined) {
        const p = getPresentation(ctx.db, ref.presentationId)
        // A slide show travels only whole: every slide picture must still be here.
        if (p && p.slides.every((s) => !s.file || has(s.file))) {
          i = presentations.length
          presentationIndex.set(ref.presentationId, i)
          presentations.push({ title: p.title, source: p.source, mode: p.mode, slides: p.slides, notes: p.notes })
          for (const s of p.slides) if (s.file) files.add(s.file)
        }
      }
      if (i !== undefined) packed = { kind: 'presentation', presentation: i }
    } else if (ref.kind === 'text') {
      const t = cleanTextRef(ref)
      packed = { kind: 'text', title: t.title, slides: t.slides }
    }
    if (packed) items.push({ title: it.title, ref: packed })
    else skipped.push(it.title)
  }

  for (const f of [ctx.theme.backgroundImage, ctx.theme.backgroundVideo, ctx.logo.file]) if (has(f)) files.add(f)
  const manifest: ServiceManifest = {
    format: SERVICE_FILE_FORMAT,
    version: SERVICE_FILE_VERSION,
    app: ctx.appVersion,
    name: svc.name,
    date: svc.date,
    items,
    songs,
    media,
    presentations,
    theme: ctx.theme,
    logo: ctx.logo
  }
  return { manifest, files: [...files], skipped }
}

export function saveServiceFile(ctx: PackContext, serviceId: number, dest: string): Packed {
  const packed = packService(ctx, serviceId)
  let total = 0
  for (const f of packed.files) total += fs.statSync(path.join(ctx.mediaDir, f)).size
  if (total > MAX_ZIP_BYTES) throw new ServiceFileError('tooBig')
  const sources: ZipSource[] = [
    { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(packed.manifest, null, 2)) },
    ...packed.files.map((f) => ({ name: `media/${f}`, path: path.join(ctx.mediaDir, f) }))
  ]
  writeZip(dest, sources)
  return packed
}

export interface UnpackContext {
  db: DatabaseSync
  bibles: BibleStore
  mediaDir: string
}

export interface Unpacked {
  serviceId: number
  name: string
  items: number
  songsAdded: number
  songsMatched: number
  mediaAdded: number
  slidesAdded: number
  biblesMissing: string[]
  skipped: string[]
  look: { theme: Theme; logo: LogoSettings } | null
}

const str = (v: unknown, max = 200_000): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** Copy one media file out of the zip, checking that its contents match its name. */
function extractMedia(zip: ZipReader, mediaDir: string, name: string): boolean {
  if (!safeMediaName(name) || !mediaKindOf(name)) return false
  const dest = path.join(mediaDir, name)
  if (fs.existsSync(dest)) return true
  const entry = zip.find(`media/${name}`)
  if (!entry) return false
  const tmp = dest + '.part'
  const fd = fs.openSync(tmp, 'w')
  const hash = createHash('sha256')
  try {
    zip.copy(entry, (chunk) => {
      hash.update(chunk)
      fs.writeSync(fd, chunk)
    })
  } catch {
    fs.closeSync(fd)
    fs.rmSync(tmp, { force: true })
    return false
  }
  fs.closeSync(fd)
  if (hash.digest('hex').slice(0, 32) !== name.slice(0, 32)) {
    fs.rmSync(tmp, { force: true })
    return false
  }
  fs.renameSync(tmp, dest)
  return true
}

function findSong(db: DatabaseSync, s: SongInput): number | null {
  const key = duplicateKey(s.title, s.lyrics)
  const rows = db.prepare('SELECT id, title, lyrics FROM songs WHERE title = ? COLLATE NOCASE').all(s.title) as { id: number; title: string; lyrics: string }[]
  return rows.find((r) => duplicateKey(r.title, r.lyrics) === key)?.id ?? null
}

function findBible(bibles: BibleStore, id: string, abbreviation: string): string | null {
  if (bibles.get(id)) return id
  const abbr = abbreviation.trim().toLowerCase()
  return (abbr && bibles.list().find((b) => b.abbreviation.trim().toLowerCase() === abbr)?.id) || null
}

/** Open a service file and add its list, songs and pictures to this computer's Zamar. */
export function openServiceFile(ctx: UnpackContext, file: string): Unpacked {
  let zip: ZipReader
  try {
    zip = new ZipReader(file)
  } catch {
    throw new ServiceFileError('notZamar')
  }
  try {
    const entry = zip.find('manifest.json')
    if (!entry) throw new ServiceFileError('notZamar')
    let raw: unknown
    try {
      raw = JSON.parse(zip.read(entry).toString('utf8'))
    } catch {
      throw new ServiceFileError('damaged')
    }
    const m = checkManifest(raw)
    if (m === 'newer') throw new ServiceFileError('newer')
    if (!m) throw new ServiceFileError('notZamar')

    // songs
    let songsAdded = 0
    let songsMatched = 0
    const songIds = m.songs.map((s) => {
      const song: SongInput = {
        title: str(s?.title, 300).trim() || 'Song',
        author: str(s?.author, 300),
        copyright: str(s?.copyright, 500),
        ccli: str(s?.ccli, 40),
        tags: str(s?.tags, 300),
        lyrics: str(s?.lyrics),
        arrangement: str(s?.arrangement, 500),
        linesPerSlide: Math.max(0, Math.min(12, Math.round(Number(s?.linesPerSlide) || 0))),
        // Added in version 2; older files simply have none.
        lyrics2: str(s?.lyrics2),
        key: str(s?.key, 8),
        transpose: Math.round(Number(s?.transpose) || 0)
      }
      const existing = findSong(ctx.db, song)
      if (existing !== null) {
        songsMatched++
        return existing
      }
      songsAdded++
      return saveSong(ctx.db, song).id
    })

    // pictures, videos and sound
    let mediaAdded = 0
    const mediaIds = m.media.map((p) => {
      const name = str(p?.file, 60)
      if (!extractMedia(zip, ctx.mediaDir, name)) return null
      const kind = mediaKindOf(name)!
      const before = ctx.db.prepare('SELECT id FROM media WHERE file = ?').get(name) as { id: number } | undefined
      const row = addMedia(ctx.db, {
        file: name,
        kind,
        name: str(p.name, 120) || name,
        source: p.source === 'free' || p.source === 'web' || p.source === 'ai' ? p.source : 'file',
        licence: str(p.licence, 120),
        credit: str(p.credit, 300),
        sourceUrl: /^https?:\/\//.test(str(p.sourceUrl, 2000)) ? str(p.sourceUrl, 2000) : '',
        freeToUse: !!p.freeToUse
      })
      if (!before) {
        mediaAdded++
        updateMedia(ctx.db, row.id, { dim: Number(p.dim) || 0, loop: !!p.loop, sound: p.sound !== false, showCredit: p.showCredit !== false })
      }
      return row.id
    })

    // slide shows
    let slidesAdded = 0
    const presentationIds = (Array.isArray(m.presentations) ? m.presentations : []).map((p) => {
      if (!p || !Array.isArray(p.slides) || !p.slides.length) return null
      const slides = p.slides.map((s, i) => {
        const file = typeof s?.file === 'string' ? s.file : undefined
        return file ? { label: str(s.label, 80) || String(i + 1), file } : { label: str(s?.label, 80) || String(i + 1), text: str(s?.text, 20_000) }
      })
      if (!slides.every((s) => !s.file || extractMedia(zip, ctx.mediaDir, s.file))) return null
      const title = str(p.title, 300).trim() || 'Slides'
      const json = JSON.stringify(slides)
      const same = (ctx.db.prepare('SELECT id, slides_json FROM presentations WHERE title = ?').all(title) as { id: number; slides_json: string }[]).find(
        (r) => JSON.stringify(JSON.parse(r.slides_json)) === json
      )
      if (same) return same.id
      slidesAdded++
      return savePresentation(ctx.db, {
        title,
        source: str(p.source, 300),
        mode: p.mode === 'pictures' ? 'pictures' : 'words',
        slides,
        notes: Array.isArray(p.notes) ? p.notes.map((n) => str(n, 20_000)) : []
      })
    })

    // the list itself
    const taken = new Set(services.listServices(ctx.db).map((s) => s.name))
    const base = str(m.name, 120).trim() || 'Service'
    let name = base
    for (let n = 2; taken.has(name); n++) name = `${base} (${n})`
    const svc = services.createService(ctx.db, name)
    const skipped: string[] = []
    const biblesMissing = new Set<string>()
    let count = 0
    for (const it of m.items) {
      const title = str(it?.title, 300) || '?'
      const r = it?.ref
      let ref: (ItemRef & { parallelBibleId?: string; thirdBibleId?: string; versionsLayout?: 'under' | 'side' }) | null = null
      if (r?.kind === 'song' && songIds[r.song] !== undefined) ref = { kind: 'song', songId: songIds[r.song] }
      else if (r?.kind === 'media' && mediaIds[r.media] != null) ref = { kind: 'media', mediaId: mediaIds[r.media]! }
      else if (r?.kind === 'presentation' && presentationIds[r.presentation] != null) ref = { kind: 'presentation', presentationId: presentationIds[r.presentation]! }
      else if (r?.kind === 'text') ref = cleanTextRef(r)
      else if (r?.kind === 'bible' && r.ref && typeof r.ref.book === 'string') {
        const id = findBible(ctx.bibles, str(r.bibleId, 200), str(r.abbreviation, 40))
        if (!id) biblesMissing.add(str(r.name, 120) || str(r.abbreviation, 40) || str(r.bibleId, 200))
        ref = { kind: 'bible', bibleId: id ?? str(r.bibleId, 200), ref: r.ref }
        if (r.parallel) {
          const second = findBible(ctx.bibles, str(r.parallel.bibleId, 200), str(r.parallel.abbreviation, 40))
          if (second) ref.parallelBibleId = second
          else biblesMissing.add(str(r.parallel.name, 120) || str(r.parallel.abbreviation, 40))
        }
        if (r.third) {
          const third = findBible(ctx.bibles, str(r.third.bibleId, 200), str(r.third.abbreviation, 40))
          if (third) ref.thirdBibleId = third
          else biblesMissing.add(str(r.third.name, 120) || str(r.third.abbreviation, 40))
        }
        if (r.versionsLayout === 'side') ref.versionsLayout = 'side'
      }
      if (!ref) {
        skipped.push(title)
        continue
      }
      services.addServiceItem(ctx.db, svc.id, ref, title)
      count++
    }

    // the look: only kept when its files came across
    let look: Unpacked['look'] = null
    if (m.theme && typeof m.theme === 'object') {
      const theme: Theme = { ...DEFAULT_THEME, ...m.theme }
      const file = (f: unknown): string | null => (typeof f === 'string' && extractMedia(zip, ctx.mediaDir, f) ? f : null)
      theme.backgroundImage = file(theme.backgroundImage)
      theme.backgroundVideo = file(theme.backgroundVideo)
      const logo: LogoSettings = { ...DEFAULT_LOGO, ...(m.logo && typeof m.logo === 'object' ? m.logo : {}) }
      logo.file = file(logo.file)
      look = { theme, logo }
    }
    return { serviceId: svc.id, name, items: count, songsAdded, songsMatched, mediaAdded, slidesAdded, biblesMissing: [...biblesMissing], skipped, look }
  } finally {
    zip.close()
  }
}
