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
  type PackedBible,
  type PackedFont,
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
import { buildItem } from '../items'
import * as services from '../services'
import { MAX_ZIP_BYTES, writeZip, ZipReader, type ZipSource } from './zipfile'
import { BIBLE_EXT, writeBibleFile, type BibleData } from '../bible-file'
import { cleanItemFx, type ItemFx } from '../../shared/next/edit-fx'
import { libraryFx, storeLibraryFx } from '../next/edit-fx'
import { familyNames, FONT_EXTENSIONS, fontFileName, mayTravel, safeFontName, type FontStore, type FoundFont } from '../v1b/fontfile'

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
  /** Font files on this computer for a family name (see v1b/fontfile.ts). Leave out to pack no fonts. */
  findFonts?: (family: string) => FoundFont[]
}

export interface Packed {
  manifest: ServiceManifest
  /** Media file names to put in the zip. */
  files: string[]
  skipped: string[]
  /** Font files to put in the zip: name inside fonts/ and the file on disk. */
  fontFiles: { name: string; path: string }[]
  fontsPacked: string[]
  fontsNotAllowed: string[]
}

/** Fonts that come with Zamar itself: every computer with Zamar has them. */
export const BUNDLED_FONTS = ['inter variable', 'inter']

/** The font families a look and its items ask for: the first one named in each font list. */
export function wantedFamilies(theme: Theme, extra: string[] = []): string[] {
  const out: string[] = []
  for (const css of [theme.fontFamily, ...extra]) {
    const first = familyNames(String(css ?? ''))[0]
    if (first && !BUNDLED_FONTS.includes(first.toLowerCase()) && !out.some((f) => f.toLowerCase() === first.toLowerCase())) out.push(first)
  }
  return out
}

/** Font lists used by the slides themselves (any "fontFamily" a slide carries). */
export function slideFonts(value: unknown, out: string[] = [], depth = 0): string[] {
  if (!value || typeof value !== 'object' || depth > 6) return out
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === 'fontFamily' && typeof v === 'string') out.push(v)
    else if (v && typeof v === 'object') slideFonts(v, out, depth + 1)
  }
  return out
}

/** Only the verses a passage shows, for the service file. Adds to what is already there. */
function packVerses(bibles: BibleStore, bibleId: string, ref: Extract<ItemRef, { kind: 'bible' }>['ref'], into: Map<string, PackedBible>): void {
  const info = bibles.get(bibleId)
  // Bibles that come with Zamar are on every computer: nothing to carry.
  if (!info || info.bundled) return
  const verses = bibles.verses(bibleId, ref)
  if (!verses.length) return
  let packed = into.get(bibleId)
  if (!packed) {
    packed = { bibleId, name: info.name, abbreviation: info.abbreviation, language: info.language, copyright: info.copyright, books: [] }
    into.set(bibleId, packed)
  }
  for (const v of verses) {
    let book = packed.books.find((b) => b.code === v.book)
    if (!book) {
      book = { code: v.book, name: bibles.bookName(bibleId, v.book), verses: [] }
      packed.books.push(book)
    }
    if (!book.verses.some((x) => x.chapter === v.chapter && x.verse === v.verse)) book.verses.push({ chapter: v.chapter, verse: v.verse, text: v.text })
  }
}

/** A song's or slide show's own word effects, or null (also for a library from before them). */
function ownFx(db: DatabaseSync, kind: 'song' | 'presentation', id: number): ItemFx | null {
  try {
    return libraryFx(db, kind, id)
  } catch {
    return null
  }
}

/** Gather everything a service needs into a manifest. */
export function packService(ctx: PackContext, serviceId: number): Packed {
  const svc = services.listServices(ctx.db).find((s) => s.id === serviceId)
  if (!svc) throw new ServiceFileError('damaged')
  const songs: SongInput[] = []
  const songIndex = new Map<number, number>()
  const songFx: (ItemFx | null)[] = []
  const presentationFx: (ItemFx | null)[] = []
  const media: PackedMedia[] = []
  const mediaIndex = new Map<number, number>()
  const presentations: PackedPresentation[] = []
  const presentationIndex = new Map<number, number>()
  const files = new Set<string>()
  const skipped: string[] = []
  const items: ServiceManifest['items'] = []
  const packedBibles = new Map<string, PackedBible>()
  const itemFonts: string[] = []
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
          songs.push({ title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: s.tags, lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide, lyrics2: s.lyrics2, key: s.key, transpose: s.transpose, ...(s.capo ? { capo: s.capo } : {}) })
          songFx.push(ownFx(ctx.db, 'song', ref.songId))
        }
      }
      if (i !== undefined) packed = { kind: 'song', song: i }
    } else if (ref.kind === 'bible') {
      const info = ctx.bibles.get(ref.bibleId)
      const second = ref.parallelBibleId ? ctx.bibles.get(ref.parallelBibleId) : undefined
      packVerses(ctx.bibles, ref.bibleId, ref.ref, packedBibles)
      if (ref.parallelBibleId) packVerses(ctx.bibles, ref.parallelBibleId, ref.ref, packedBibles)
      packed = {
        kind: 'bible',
        bibleId: ref.bibleId,
        abbreviation: info?.abbreviation ?? '',
        name: info?.name ?? ref.bibleId,
        ref: ref.ref,
        ...(ref.parallelBibleId ? { parallel: { bibleId: ref.parallelBibleId, abbreviation: second?.abbreviation ?? '', name: second?.name ?? ref.parallelBibleId } } : {}),
        ...(ref.thirdBibleId ? { third: { bibleId: ref.thirdBibleId, abbreviation: ctx.bibles.get(ref.thirdBibleId)?.abbreviation ?? '', name: ctx.bibles.get(ref.thirdBibleId)?.name ?? ref.thirdBibleId } } : {}),
        ...(ref.versionsLayout === 'side' ? { versionsLayout: 'side' as const } : {}),
        ...(cleanItemFx(ref.fx) ? { fx: cleanItemFx(ref.fx)! } : {})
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
          presentationFx.push(ownFx(ctx.db, 'presentation', ref.presentationId))
          for (const s of p.slides) if (s.file) files.add(s.file)
        }
      }
      if (i !== undefined) packed = { kind: 'presentation', presentation: i }
    } else if (ref.kind === 'text') {
      const t = cleanTextRef(ref)
      const fx = cleanItemFx(ref.fx)
      packed = { kind: 'text', title: t.title, slides: t.slides, ...(fx ? { fx } : {}) }
    }
    if (packed) items.push({ title: it.title, ref: packed })
    else skipped.push(it.title)
    if (ctx.findFonts && ref.kind !== 'bible') {
      try {
        slideFonts(buildItem(ctx.db, ctx.bibles, ref, ctx.theme)?.slides, itemFonts)
      } catch {
        // no fonts to add from this item
      }
    }
  }

  // fonts the look uses, where their licence allows them to travel
  const fonts: PackedFont[] = []
  const fontFiles: Packed['fontFiles'] = []
  const fontsPacked: string[] = []
  const fontsNotAllowed: string[] = []
  if (ctx.findFonts) {
    for (const family of wantedFamilies(ctx.theme, itemFonts)) {
      const found = ctx.findFonts(family)
      if (!found.length) continue
      const allowed = found.filter((f) => mayTravel(f.embedding))
      if (!allowed.length) {
        fontsNotAllowed.push(family)
        continue
      }
      for (const f of allowed) {
        const ext = path.extname(f.file).slice(1).toLowerCase()
        if (!FONT_EXTENSIONS.includes(ext)) continue
        let name: string
        try {
          name = fontFileName(fs.readFileSync(f.file), ext)
        } catch {
          continue
        }
        if (!fontFiles.some((x) => x.name === name)) fontFiles.push({ name, path: f.file })
        fonts.push({ family, file: name })
      }
      if (fonts.some((x) => x.family === family)) fontsPacked.push(family)
    }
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
    logo: ctx.logo,
    bibles: [...packedBibles.values()],
    fonts,
    // Only when something has an effect of its own, so other files stay as they were.
    ...(songFx.some(Boolean) ? { songFx } : {}),
    ...(presentationFx.some(Boolean) ? { presentationFx } : {})
  }
  return { manifest, files: [...files], skipped, fontFiles, fontsPacked, fontsNotAllowed }
}

export function saveServiceFile(ctx: PackContext, serviceId: number, dest: string): Packed {
  const packed = packService(ctx, serviceId)
  let total = 0
  for (const f of packed.files) total += fs.statSync(path.join(ctx.mediaDir, f)).size
  for (const f of packed.fontFiles) total += fs.statSync(f.path).size
  if (total > MAX_ZIP_BYTES) throw new ServiceFileError('tooBig')
  const sources: ZipSource[] = [
    { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(packed.manifest, null, 2)) },
    ...packed.files.map((f) => ({ name: `media/${f}`, path: path.join(ctx.mediaDir, f) })),
    ...packed.fontFiles.map((f) => ({ name: `fonts/${f.name}`, path: f.path }))
  ]
  writeZip(dest, sources)
  return packed
}

export interface UnpackContext {
  db: DatabaseSync
  bibles: BibleStore
  mediaDir: string
  /** The library's Bible folder: verses that came in the file are kept here when their Bible is missing. Leave out to skip. */
  biblesDir?: string
  /** The library's fonts: fonts that came in the file are kept here. Leave out to skip. */
  fonts?: FontStore
  /** The name a Bible made only of verses from service files gets. */
  partialName?: (name: string) => string
}

/** A Bible made only of verses that came in service files has its id end with this. */
export const PARTIAL_BIBLE = '-from-services'

export function isPartialBible(id: string): boolean {
  return id.endsWith(PARTIAL_BIBLE)
}

const clean = (v: unknown, max: number) => str(v, max).replace(/[\u0000-\u001f]/g, ' ').trim()

/**
 * Keep the verses a service file carries for a Bible this computer lacks, in a
 * small Bible of its own (merged with verses from earlier files). Returns its id.
 */
function keepPackedBible(ctx: UnpackContext, b: PackedBible): string | null {
  if (!ctx.biblesDir || !b || !Array.isArray(b.books)) return null
  const abbreviation = clean(b.abbreviation, 40) || clean(b.bibleId, 40) || 'Bible'
  const base = abbreviation.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bible'
  const fileName = base + PARTIAL_BIBLE + BIBLE_EXT
  const id = 'my-' + base + PARTIAL_BIBLE
  const dest = path.join(ctx.biblesDir, fileName)
  const name = clean(b.name, 120) || abbreviation
  const books = new Map<string, BibleData['books'][number]>()
  // what earlier files brought
  const before = ctx.bibles.get(id)
  if (before) {
    for (const bk of before.books) {
      const verses = ctx.bibles.verses(id, { book: bk.code, chapter: 1, chapterEnd: 9999 } as never)
      books.set(bk.code, { code: bk.code, name: bk.name, verses: verses.map((v) => ({ chapter: v.chapter, verse: v.verse, text: v.text })) })
    }
  }
  let added = 0
  for (const bk of b.books.slice(0, 100)) {
    const code = clean(bk?.code, 8).toUpperCase()
    if (!/^[1-4A-Z][A-Z0-9]{2}$/.test(code) || !Array.isArray(bk.verses)) continue
    let into = books.get(code)
    if (!into) {
      into = { code, name: clean(bk.name, 80) || code, verses: [] }
      books.set(code, into)
    }
    for (const v of bk.verses.slice(0, 5000)) {
      const chapter = Math.round(Number(v?.chapter))
      const verse = Math.round(Number(v?.verse))
      const text = str(v?.text, 5000).trim()
      if (!(chapter > 0 && chapter < 200 && verse > 0 && verse < 200 && text)) continue
      const same = into.verses.find((x) => x.chapter === chapter && x.verse === verse)
      if (same) continue
      into.verses.push({ chapter, verse, text })
      added++
    }
  }
  if (!books.size) return null
  if (!added && before) return id
  for (const bk of books.values()) bk.verses.sort((x, y) => x.chapter - y.chapter || x.verse - y.verse)
  fs.mkdirSync(ctx.biblesDir, { recursive: true })
  const tmp = dest + '.part'
  writeBibleFile(tmp, {
    meta: {
      name: ctx.partialName ? ctx.partialName(name) : `${name} (service file verses only)`,
      abbreviation,
      language: clean(b.language, 20),
      copyright: clean(b.copyright, 500),
      source: 'service file'
    },
    books: [...books.values()]
  })
  // The open copy must be closed before it is replaced (Windows will not replace an open file).
  ctx.bibles.closeAll()
  fs.renameSync(tmp, dest)
  ctx.bibles.refresh()
  return ctx.bibles.get(id) ? id : null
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
  biblesFromFile: string[]
  fontsAdded: string[]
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
  if (bibles.get(id) && !isPartialBible(id)) return id
  const abbr = abbreviation.trim().toLowerCase()
  // A whole Bible wins over one made of verses from service files.
  return (abbr && bibles.list().find((b) => !isPartialBible(b.id) && b.abbreviation.trim().toLowerCase() === abbr)?.id) || null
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

    /**
     * The own word effects a song or slide show came with. A song this computer
     * already had keeps the choices made here; it takes the file's only when it has none.
     */
    const takeFx = (kind: 'song' | 'presentation', id: number, raw: unknown, isNew: boolean) => {
      const fx = cleanItemFx(raw)
      if (!fx) return
      try {
        if (isNew || !libraryFx(ctx.db, kind, id)) storeLibraryFx(ctx.db, kind, id, fx)
      } catch {
        // a library from before own effects
      }
    }
    const songFx = Array.isArray(m.songFx) ? m.songFx : []
    const presentationFx = Array.isArray(m.presentationFx) ? m.presentationFx : []

    // songs
    let songsAdded = 0
    let songsMatched = 0
    const songIds = m.songs.map((s, index) => {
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
        transpose: Math.round(Number(s?.transpose) || 0),
        capo: Math.round(Number(s?.capo) || 0)
      }
      const existing = findSong(ctx.db, song)
      if (existing !== null) {
        songsMatched++
        takeFx('song', existing, songFx[index], false)
        return existing
      }
      songsAdded++
      const id = saveSong(ctx.db, song).id
      takeFx('song', id, songFx[index], true)
      return id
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
    const presentationIds = (Array.isArray(m.presentations) ? m.presentations : []).map((p, index) => {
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
      if (same) {
        takeFx('presentation', same.id, presentationFx[index], false)
        return same.id
      }
      slidesAdded++
      const made = savePresentation(ctx.db, {
        title,
        source: str(p.source, 300),
        mode: p.mode === 'pictures' ? 'pictures' : 'words',
        slides,
        notes: Array.isArray(p.notes) ? p.notes.map((n) => str(n, 20_000)) : []
      })
      takeFx('presentation', made, presentationFx[index], true)
      return made
    })

    // the list itself
    const taken = new Set(services.listServices(ctx.db).map((s) => s.name))
    const base = str(m.name, 120).trim() || 'Service'
    let name = base
    for (let n = 2; taken.has(name); n++) name = `${base} (${n})`
    const svc = services.createService(ctx.db, name)
    const skipped: string[] = []
    const biblesMissing = new Set<string>()
    const biblesFromFile = new Set<string>()
    const packedBibles = Array.isArray(m.bibles) ? m.bibles : []
    const fromFile = new Map<string, string | null>()
    /** A Bible this computer lacks: use the verses that came in the file, if any. */
    const missing = (bibleId: string, abbreviation: string, name: string): string | null => {
      const label = name || abbreviation || bibleId
      if (!fromFile.has(bibleId)) {
        const b = packedBibles.find((x) => x && str(x.bibleId, 200) === bibleId)
        fromFile.set(bibleId, b ? keepPackedBible(ctx, b) : null)
      }
      const id = fromFile.get(bibleId) ?? null
      if (id) biblesFromFile.add(label)
      else biblesMissing.add(label)
      return id
    }
    let count = 0
    for (const it of m.items) {
      const title = str(it?.title, 300) || '?'
      const r = it?.ref
      let ref: (ItemRef & { parallelBibleId?: string; thirdBibleId?: string; versionsLayout?: 'under' | 'side' }) | null = null
      if (r?.kind === 'song' && songIds[r.song] !== undefined) ref = { kind: 'song', songId: songIds[r.song] }
      else if (r?.kind === 'media' && mediaIds[r.media] != null) ref = { kind: 'media', mediaId: mediaIds[r.media]! }
      else if (r?.kind === 'presentation' && presentationIds[r.presentation] != null) ref = { kind: 'presentation', presentationId: presentationIds[r.presentation]! }
      else if (r?.kind === 'text') {
        const fx = cleanItemFx(r.fx)
        ref = { ...cleanTextRef(r), ...(fx ? { fx } : {}) }
      } else if (r?.kind === 'bible' && r.ref && typeof r.ref.book === 'string') {
        const id = findBible(ctx.bibles, str(r.bibleId, 200), str(r.abbreviation, 40)) ?? missing(str(r.bibleId, 200), str(r.abbreviation, 40), str(r.name, 120))
        ref = { kind: 'bible', bibleId: id ?? str(r.bibleId, 200), ref: r.ref }
        if (r.parallel) {
          const second =
            findBible(ctx.bibles, str(r.parallel.bibleId, 200), str(r.parallel.abbreviation, 40)) ??
            missing(str(r.parallel.bibleId, 200), str(r.parallel.abbreviation, 40), str(r.parallel.name, 120))
          if (second) ref.parallelBibleId = second
        }
        if (r.third) {
          const third = findBible(ctx.bibles, str(r.third.bibleId, 200), str(r.third.abbreviation, 40))
          if (third) ref.thirdBibleId = third
          else biblesMissing.add(str(r.third.name, 120) || str(r.third.abbreviation, 40))
        }
        if (r.versionsLayout === 'side') ref.versionsLayout = 'side'
        const fx = cleanItemFx(r.fx)
        if (fx) ref.fx = fx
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
    // fonts the look uses
    const fontsAdded = new Set<string>()
    if (ctx.fonts && Array.isArray(m.fonts)) {
      for (const f of m.fonts.slice(0, 40)) {
        const name = str(f?.file, 60)
        if (!safeFontName(name)) continue
        const entry = zip.find(`fonts/${name}`)
        if (!entry || entry.size > 40 * 1024 * 1024) continue
        let data: Buffer
        try {
          data = zip.read(entry)
        } catch {
          continue
        }
        // The contents must match the name, like media files.
        if (fontFileName(data, path.extname(name).slice(1)) !== name) continue
        const kept = ctx.fonts.add(data, path.extname(name).slice(1))
        if (kept) fontsAdded.add(str(f.family, 120) || kept.family)
      }
    }
    return {
      serviceId: svc.id,
      name,
      items: count,
      songsAdded,
      songsMatched,
      mediaAdded,
      slidesAdded,
      biblesMissing: [...biblesMissing],
      biblesFromFile: [...biblesFromFile],
      fontsAdded: [...fontsAdded],
      skipped,
      look
    }
  } finally {
    zip.close()
  }
}
