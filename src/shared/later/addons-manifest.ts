// Add-ons made by other people: what an add-on file is allowed to hold, and the
// checks every one goes through before anything is added. No computer access
// here, so all of it is tested directly.
//
// An add-on is CONTENT, never code: a zip (".zamaraddon") with an addon.json
// list of slide looks, pictures and videos, songs, Bibles and translations.
// Nothing in it ever runs inside Zamar, so a bad add-on cannot break Sunday.

import type { Theme } from '../types'

export const ADDON_EXTENSION = 'zamaraddon'
export const ADDON_FORMAT = 1
export const MANIFEST_NAME = 'addon.json'

/** Where "Find add-ons" looks: the same place as "Get more languages". */
export const ADDONS_URL = 'https://raw.githubusercontent.com/Highways-Hedges/Zamar/main/addons/'

// ---------------------------------------------------------------- limits

/** Biggest add-on, unpacked. Big enough for a pack of looping videos. */
export const MAX_ADDON_BYTES = 500 * 1024 * 1024
export const MAX_FILES = 1000
export const MAX_MANIFEST_BYTES = 256 * 1024
/** Song lists and translations are read whole, so they stay small. */
export const MAX_TEXT_BYTES = 5 * 1024 * 1024
/** A whole Bible as one file. */
export const MAX_BIBLE_BYTES = 60 * 1024 * 1024
/** A file that unpacks to more than this many times its packed size is refused (a "zip bomb"). */
export const MAX_PACK_RATIO = 200
const MAX_PATH = 240

export const LIMITS = { looks: 50, backgrounds: 500, countdowns: 100, songs: 2000, bibles: 10, languages: 30 } as const

// ---------------------------------------------------------------- shapes

export type ContentKind = keyof typeof LIMITS
export const CONTENT_KINDS = Object.keys(LIMITS) as ContentKind[]

/** A slide look: a name, and the parts of the look it sets. Picture and video are file names inside the add-on. */
export interface AddonLook {
  name: string
  look: Partial<Theme>
}

export interface AddonMediaEntry {
  file: string
  name: string
  /** E.g. the photographer. */
  credit?: string
}

export interface AddonFileEntry {
  file: string
}

export interface AddonContents {
  looks: AddonLook[]
  backgrounds: AddonMediaEntry[]
  countdowns: AddonMediaEntry[]
  songs: AddonFileEntry[]
  bibles: AddonFileEntry[]
  languages: AddonFileEntry[]
}

export interface AddonManifest {
  zamarAddon: number
  id: string
  name: string
  version: string
  author: string
  description: string
  homepage?: string
  /** The oldest Zamar it works with. */
  minZamar: string
  licence: string
  contents: AddonContents
}

export type AddonCounts = Record<ContentKind, number>

/** What "Add" will do, shown before anything changes. */
export interface AddonPreview {
  /** Hands the checked file back to "Add" without the window ever sending a path. */
  token: string
  manifest: AddonManifest
  /** Unpacked size in bytes. */
  size: number
  counts: AddonCounts
  /** The version already added, when this one would replace it. */
  replaces?: string
  /** The one already added is newer: adding this would go backwards. */
  older?: boolean
}

/** What an installed add-on put into the church's Zamar, so it can be hidden or taken out exactly. */
export interface AddonRecord {
  id: string
  name: string
  version: string
  author: string
  description: string
  homepage?: string
  licence: string
  on: boolean
  installedAt: string
  /** Looks, with their pictures already copied into the media folder. */
  looks: AddonLook[]
  /** Rows in the media list (backgrounds and countdowns). */
  media: { id: number; kind: 'background' | 'countdown' }[]
  /** Songs, and a fingerprint of each as added, to tell if the church changed it since. */
  songs: { id: number; print: string }[]
  /** File names in the Bibles folder. */
  bibles: string[]
  /** Language codes, with the add-on's own copy kept so "Turn on" can put it back. */
  languages: { code: string; file: string }[]
  /** Songs the church already had, so they were not added again. */
  skippedSongs?: number
}

/** The installed list as the window sees it. */
export interface AddonSummary {
  id: string
  name: string
  version: string
  author: string
  description: string
  homepage?: string
  licence: string
  on: boolean
  counts: AddonCounts
}

export interface RemoveResult {
  /** Songs from the add-on the church changed: kept as the church's own. */
  keptSongs: number
}

export interface InstallResult {
  summary: AddonSummary
  /** Songs the church already had, so they were not added twice. */
  skippedSongs: number
  /** Translations skipped because the church already has its own file for that language. */
  skippedLanguages: number
  /** Songs from the version it replaced that the church had changed and so were kept. */
  keptSongs: number
}

/** A look from an add-on that is turned on, ready for Settings. */
export interface AddonLookChoice {
  addonId: string
  addonName: string
  name: string
  look: Partial<Theme>
}

// ---------------------------------------------------------------- errors

export type AddonErrorCode =
  | 'notAddon'
  | 'damaged'
  | 'tooBig'
  | 'tooManyFiles'
  | 'badPath'
  | 'badType'
  | 'newerZamar'
  | 'badManifest'
  | 'missingFile'
  | 'empty'
  | 'older'
  | 'checksum'
  | 'offline'

/** A refusal with a code the window turns into plain words, and the detail (a field or a file name). */
export class AddonError extends Error {
  constructor(
    public code: AddonErrorCode,
    public detail = ''
  ) {
    super(`addon:${code}${detail ? ':' + detail : ''}`)
  }
}

/** Errors cross from the main process as text; get the code and detail back out. */
export function readAddonError(e: unknown): { code: AddonErrorCode; detail: string } | null {
  const m = String(e instanceof Error ? e.message : e).match(/addon:(\w+)(?::(.*))?$/)
  return m ? { code: m[1] as AddonErrorCode, detail: m[2] ?? '' } : null
}

// ---------------------------------------------------------------- versions

const SEMVER = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,40}))?$/

export function validVersion(v: unknown): v is string {
  return typeof v === 'string' && SEMVER.test(v)
}

/** Like semver: 1.2.0 < 1.10.0, and 2.0.0-beta < 2.0.0. */
export function compareVersions(a: string, b: string): number {
  const x = a.match(SEMVER)
  const y = b.match(SEMVER)
  if (!x || !y) return a.localeCompare(b)
  for (let i = 1; i <= 3; i++) {
    const d = Number(x[i]) - Number(y[i])
    if (d) return d < 0 ? -1 : 1
  }
  if (x[4] && !y[4]) return -1
  if (!x[4] && y[4]) return 1
  return (x[4] ?? '').localeCompare(y[4] ?? '')
}

// ---------------------------------------------------------------- file names and kinds

/** Reverse-domain style, e.g. org.gracechurch.easter-looks. Also the folder name, so it stays plain. */
export function validAddonId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 3 && id.length <= 100 && /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/.test(id)
}

/**
 * A name inside the zip that is safe to unpack: relative, forward slashes, no
 * "..", no drive letters. Catches "zip slip", where a file tries to land
 * outside the add-on's folder.
 */
export function safeEntryName(name: string): boolean {
  if (!name || name.length > MAX_PATH) return false
  if (name.startsWith('/') || name.includes('\\') || name.includes(':')) return false
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return false
  const parts = name.replace(/\/$/, '').split('/')
  return parts.every((p) => p !== '' && p !== '.' && p !== '..')
}

const ext = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '')

export const PICTURE_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'gif']
export const VIDEO_TYPES = ['mp4', 'm4v', 'webm', 'mov']
export const SONG_TYPES = ['xml', 'cho', 'chordpro', 'chopro', 'crd', 'txt', 'usr', 'json']
export const BIBLE_TYPES = ['zbible', 'xml', 'osis']
export const LANGUAGE_TYPES = ['json']
/** Notes for people (read-me, licence) that may sit in an add-on but are never used. */
const NOTE_TYPES = ['md', 'txt']

/**
 * Every file type an add-on may hold. Anything that could run (programs,
 * scripts, web pages, SVG pictures with scripts inside) is refused outright.
 */
export const ALLOWED_TYPES = new Set([...PICTURE_TYPES, ...VIDEO_TYPES, ...SONG_TYPES, ...BIBLE_TYPES, ...LANGUAGE_TYPES, ...NOTE_TYPES])

const KIND_TYPES: Record<Exclude<ContentKind, 'looks'>, string[]> = {
  backgrounds: [...PICTURE_TYPES, ...VIDEO_TYPES],
  countdowns: [...VIDEO_TYPES, ...PICTURE_TYPES],
  songs: SONG_TYPES,
  bibles: BIBLE_TYPES,
  languages: LANGUAGE_TYPES
}

export function isVideoFile(name: string): boolean {
  return VIDEO_TYPES.includes(ext(name))
}

// ---------------------------------------------------------------- the manifest

export interface ZipListing {
  name: string
  size: number
  compressedSize: number
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null)
const HEX = /^#[0-9a-fA-F]{6}$/
// Font names only: letters, spaces, quotes, commas. Nothing that could reach the internet.
const FONT = /^[\p{L}\p{N}\s"',.-]{1,200}$/u

function bad(field: string): never {
  throw new AddonError('badManifest', field)
}

function num(v: unknown, min: number, max: number, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) bad(field)
  return Math.round(v)
}

/** A look's settings, checked one by one. Unknown settings are dropped. */
export function cleanLook(raw: unknown, field: string): Partial<Theme> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad(field)
  const r = raw as Record<string, unknown>
  const out: Partial<Theme> = {}
  if (r.fontFamily !== undefined) {
    if (typeof r.fontFamily !== 'string' || !FONT.test(r.fontFamily)) bad(`${field}.fontFamily`)
    out.fontFamily = r.fontFamily
  }
  if (r.maxFontSize !== undefined) out.maxFontSize = num(r.maxFontSize, 40, 140, `${field}.maxFontSize`)
  for (const k of ['color', 'background'] as const) {
    if (r[k] === undefined) continue
    if (typeof r[k] !== 'string' || !HEX.test(r[k] as string)) bad(`${field}.${k}`)
    out[k] = (r[k] as string).toUpperCase()
  }
  for (const k of ['shadow', 'showVerseNumbers', 'contrastGuard'] as const) {
    if (r[k] === undefined) continue
    if (typeof r[k] !== 'boolean') bad(`${field}.${k}`)
    out[k] = r[k] as boolean
  }
  if (r.align !== undefined) {
    if (r.align !== 'center' && r.align !== 'left') bad(`${field}.align`)
    out.align = r.align
  }
  if (r.bibleMaxChars !== undefined) out.bibleMaxChars = num(r.bibleMaxChars, 120, 600, `${field}.bibleMaxChars`)
  if (r.backgroundDim !== undefined) out.backgroundDim = num(r.backgroundDim, 0, 80, `${field}.backgroundDim`)
  if (r.safeBottom !== undefined) out.safeBottom = num(r.safeBottom, 0, 25, `${field}.safeBottom`)
  for (const k of ['backgroundImage', 'backgroundVideo'] as const) {
    if (r[k] === undefined || r[k] === null) continue
    const f = r[k]
    const types = k === 'backgroundImage' ? PICTURE_TYPES : VIDEO_TYPES
    if (typeof f !== 'string' || !safeEntryName(f) || !types.includes(ext(f))) bad(`${field}.${k}`)
    out[k] = f
  }
  return out
}

function list(raw: unknown, kind: ContentKind): unknown[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) bad(`contents.${kind}`)
  if (raw.length > LIMITS[kind]) bad(`contents.${kind}`)
  return raw
}

function fileEntry(raw: unknown, kind: Exclude<ContentKind, 'looks'>, i: number): string {
  const field = `contents.${kind}[${i}].file`
  const f = raw && typeof raw === 'object' ? (raw as { file?: unknown }).file : undefined
  if (typeof f !== 'string' || !safeEntryName(f)) bad(field)
  if (!KIND_TYPES[kind].includes(ext(f))) throw new AddonError('badType', f)
  return f
}

function mediaEntry(raw: unknown, kind: 'backgrounds' | 'countdowns', i: number): AddonMediaEntry {
  const file = fileEntry(raw, kind, i)
  const r = raw as { name?: unknown; credit?: unknown }
  const name = str(r.name, 120) ?? file.split('/').pop()!.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
  const credit = r.credit === undefined ? undefined : (str(r.credit, 200) ?? undefined)
  return credit ? { file, name, credit } : { file, name }
}

/** Every file the manifest points at. */
export function referencedFiles(c: AddonContents): string[] {
  const out = new Set<string>()
  for (const l of c.looks) {
    if (l.look.backgroundImage) out.add(l.look.backgroundImage)
    if (l.look.backgroundVideo) out.add(l.look.backgroundVideo)
  }
  for (const e of [...c.backgrounds, ...c.countdowns, ...c.songs, ...c.bibles, ...c.languages]) out.add(e.file)
  return [...out]
}

export function countContents(c: AddonContents): AddonCounts {
  return { looks: c.looks.length, backgrounds: c.backgrounds.length, countdowns: c.countdowns.length, songs: c.songs.length, bibles: c.bibles.length, languages: c.languages.length }
}

/** Read and check addon.json. Throws an AddonError naming the first problem. */
export function parseManifest(text: string, zamarVersion: string): AddonManifest {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new AddonError('badManifest', 'json')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new AddonError('badManifest', 'json')
  const r = raw as Record<string, unknown>
  if (r.zamarAddon !== ADDON_FORMAT) {
    if (typeof r.zamarAddon === 'number' && r.zamarAddon > ADDON_FORMAT) throw new AddonError('newerZamar', '')
    bad('zamarAddon')
  }
  if (!validAddonId(r.id)) bad('id')
  const name = str(r.name, 80) ?? bad('name')
  if (!validVersion(r.version)) bad('version')
  const author = str(r.author, 120) ?? bad('author')
  const description = str(r.description, 1000) ?? bad('description')
  const licence = str(r.licence ?? r.license, 200) ?? bad('licence')
  if (!validVersion(r.minZamar)) bad('minZamar')
  let homepage: string | undefined
  if (r.homepage !== undefined && r.homepage !== '') {
    const h = str(r.homepage, 300)
    if (!h || !/^https:\/\/[^\s]+$/i.test(h)) bad('homepage')
    homepage = h
  }
  if (compareVersions(r.minZamar as string, zamarVersion) > 0) throw new AddonError('newerZamar', r.minZamar as string)

  const c = (r.contents ?? {}) as Record<string, unknown>
  if (typeof c !== 'object' || Array.isArray(c)) bad('contents')
  const contents: AddonContents = {
    looks: list(c.looks, 'looks').map((l, i) => {
      const lr = (l ?? {}) as { name?: unknown; look?: unknown }
      return { name: str(lr.name, 80) ?? bad(`contents.looks[${i}].name`), look: cleanLook(lr.look, `contents.looks[${i}].look`) }
    }),
    backgrounds: list(c.backgrounds, 'backgrounds').map((e, i) => mediaEntry(e, 'backgrounds', i)),
    countdowns: list(c.countdowns, 'countdowns').map((e, i) => mediaEntry(e, 'countdowns', i)),
    songs: list(c.songs, 'songs').map((e, i) => ({ file: fileEntry(e, 'songs', i) })),
    bibles: list(c.bibles, 'bibles').map((e, i) => ({ file: fileEntry(e, 'bibles', i) })),
    languages: list(c.languages, 'languages').map((e, i) => ({ file: fileEntry(e, 'languages', i) }))
  }
  if (!CONTENT_KINDS.some((k) => contents[k].length)) throw new AddonError('empty')
  return { zamarAddon: ADDON_FORMAT, id: r.id as string, name, version: r.version as string, author, description, ...(homepage ? { homepage } : {}), minZamar: r.minZamar as string, licence, contents }
}

/**
 * Check the list of files in the zip before anything is unpacked: names,
 * types, sizes and how many. Returns the files that are not folders.
 */
export function checkListing(entries: ZipListing[]): ZipListing[] {
  const files = entries.filter((e) => !e.name.endsWith('/'))
  if (files.length > MAX_FILES) throw new AddonError('tooManyFiles', String(files.length))
  const seen = new Set<string>()
  let total = 0
  for (const e of entries) {
    if (!safeEntryName(e.name)) throw new AddonError('badPath', e.name)
    if (e.name.endsWith('/')) continue
    if (e.name.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(e.name)) continue
    const key = e.name.toLowerCase()
    if (seen.has(key)) throw new AddonError('badPath', e.name)
    seen.add(key)
    if (e.name !== MANIFEST_NAME && !ALLOWED_TYPES.has(ext(e.name))) throw new AddonError('badType', e.name)
    if (e.size < 0 || e.compressedSize < 0) throw new AddonError('damaged', e.name)
    if (e.size > MAX_ADDON_BYTES) throw new AddonError('tooBig', e.name)
    if (e.size > 1024 * 1024 && e.size / Math.max(1, e.compressedSize) > MAX_PACK_RATIO) throw new AddonError('tooBig', e.name)
    total += e.size
    if (total > MAX_ADDON_BYTES) throw new AddonError('tooBig', '')
  }
  return files.filter((e) => !e.name.startsWith('__MACOSX/') && !/(^|\/)\.DS_Store$/.test(e.name))
}

/** Every file addon.json points at must be in the zip. */
export function checkReferences(m: AddonManifest, files: ZipListing[]): void {
  const names = new Set(files.map((f) => f.name))
  for (const f of referencedFiles(m.contents)) if (!names.has(f)) throw new AddonError('missingFile', f)
  const size = (name: string) => files.find((f) => f.name === name)?.size ?? 0
  for (const s of [...m.contents.songs, ...m.contents.languages]) if (size(s.file) > MAX_TEXT_BYTES) throw new AddonError('tooBig', s.file)
  for (const b of m.contents.bibles) if (size(b.file) > MAX_BIBLE_BYTES) throw new AddonError('tooBig', b.file)
}

// ---------------------------------------------------------------- songs in Zamar's own shape

export interface AddonSong {
  title: string
  author: string
  copyright: string
  ccli: string
  tags: string
  lyrics: string
  arrangement: string
  linesPerSlide: number
}

/** A .json song file: one song or a list, in the same shape Zamar saves songs in. */
export function parseSongJson(text: string, file: string): AddonSong[] {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new AddonError('badManifest', file)
  }
  const items = Array.isArray(raw) ? raw : [raw]
  if (items.length > LIMITS.songs) throw new AddonError('badManifest', file)
  return items.map((s, i) => {
    const r = (s ?? {}) as Record<string, unknown>
    const field = `${file}[${i}]`
    const title = str(r.title, 200) ?? bad(`${field}.title`)
    const lyrics = typeof r.lyrics === 'string' && r.lyrics.trim() && r.lyrics.length <= 100_000 ? r.lyrics : bad(`${field}.lyrics`)
    const opt = (k: string, max = 500) => (typeof r[k] === 'string' ? (r[k] as string).slice(0, max) : '')
    const lps = typeof r.linesPerSlide === 'number' && Number.isFinite(r.linesPerSlide) ? Math.max(0, Math.min(12, Math.round(r.linesPerSlide))) : 2
    return { title, lyrics, author: opt('author'), copyright: opt('copyright'), ccli: opt('ccli', 40), tags: opt('tags'), arrangement: opt('arrangement', 2000), linesPerSlide: lps }
  })
}

/** Fingerprint of a song's words and details, to tell later whether the church changed it. */
export function songPrint(s: Pick<AddonSong, 'title' | 'author' | 'copyright' | 'ccli' | 'tags' | 'lyrics' | 'arrangement' | 'linesPerSlide'>): string {
  const text = [s.title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, String(s.linesPerSlide)].join('\u0001')
  // FNV-1a twice with different seeds: enough to spot an edit, no crypto needed in shared code.
  let a = 0x811c9dc5
  let b = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0') + text.length.toString(16)
}

// ---------------------------------------------------------------- the online list

export interface CatalogueEntry {
  id: string
  name: string
  description: string
  author: string
  version: string
  /** Bytes to download. */
  size: number
  /** Where to download it (https only). */
  url: string
  sha256: string
  minZamar?: string
  /** What it adds, for the list. */
  counts?: Partial<AddonCounts>
}

/** Read addons/index.json. Entries that are not right are left out rather than failing the whole list. */
export function readCatalogue(text: string, base = ADDONS_URL): CatalogueEntry[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return []
  }
  const items = raw && typeof raw === 'object' && Array.isArray((raw as { addons?: unknown }).addons) ? (raw as { addons: unknown[] }).addons : []
  const out: CatalogueEntry[] = []
  for (const it of items) {
    const r = (it ?? {}) as Record<string, unknown>
    const name = str(r.name, 80)
    const description = str(r.description, 1000) ?? ''
    const author = str(r.author, 120)
    const sha = typeof r.sha256 === 'string' ? r.sha256.toLowerCase() : ''
    const size = typeof r.size === 'number' && Number.isFinite(r.size) && r.size > 0 && r.size <= MAX_ADDON_BYTES ? Math.round(r.size) : 0
    let url = ''
    try {
      url = typeof r.url === 'string' ? new URL(r.url, base).toString() : ''
    } catch {
      url = ''
    }
    if (!validAddonId(r.id) || !name || !author || !validVersion(r.version) || !/^[a-f0-9]{64}$/.test(sha) || !size || !url.startsWith('https://')) continue
    const e: CatalogueEntry = { id: r.id, name, description, author, version: r.version, size, url, sha256: sha }
    if (validVersion(r.minZamar)) e.minZamar = r.minZamar
    if (r.counts && typeof r.counts === 'object') {
      const counts: Partial<AddonCounts> = {}
      for (const k of CONTENT_KINDS) {
        const n = (r.counts as Record<string, unknown>)[k]
        if (typeof n === 'number' && n > 0) counts[k] = Math.round(n)
      }
      e.counts = counts
    }
    out.push(e)
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** "12 MB", "640 KB". */
export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** A theme with an add-on look put on top: anything the look leaves out stays as it was. */
export function applyLook(theme: Theme, look: Partial<Theme>): Theme {
  const next = { ...theme, ...look }
  // A look with its own picture or video replaces the background fully; one without uses its colour alone.
  if (look.backgroundVideo) next.backgroundImage = look.backgroundImage ?? null
  else if (look.backgroundImage) next.backgroundVideo = null
  else if (look.background) {
    next.backgroundImage = null
    next.backgroundVideo = null
  }
  return next
}
