// Add-ons made by other people: checking, adding, turning off and taking out.
// No Electron here, so tests drive it with a real database and real files.
//
// Every add-on is unpacked into <library>/addons/<id>/ and recorded in the
// settings table, with exactly what it added (media rows, songs, Bible files,
// language codes). That record is what "Turn off" hides and "Remove" takes
// out, so nothing the church made itself is ever touched.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import {
  AddonError,
  checkListing,
  checkReferences,
  compareVersions,
  countContents,
  isVideoFile,
  MANIFEST_NAME,
  MAX_ADDON_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_TEXT_BYTES,
  MAX_BIBLE_BYTES,
  parseManifest,
  parseSongJson,
  referencedFiles,
  songPrint,
  type AddonLook,
  type AddonLookChoice,
  type AddonManifest,
  type AddonPreview,
  type AddonRecord,
  type AddonSong,
  type AddonSummary,
  type CatalogueEntry,
  type InstallResult,
  type RemoveResult
} from '../../shared/later/addons-manifest'
import { ZipReader } from '../safety/zipfile'
import { addMedia, hiddenMedia, removeMedia, storeFile } from '../media'
import { deleteSong, duplicateKey, existingDuplicateKeys, getSong, hiddenSongs, saveSong } from '../songs'
import { parseSongFile } from '../importers/songs'
import { parseBibleFiles } from '../importers/bibles'
import { BIBLE_EXT, writeBibleFile, type BibleData } from '../bible-file'
import { checkLanguageFile } from '../../shared/languages'
import { DatabaseSync as Sqlite } from 'node:sqlite'

export interface AddonStoreDeps {
  db: DatabaseSync
  /** <library>/addons */
  dir: string
  mediaDir: string
  biblesDir: string
  languagesDir: string
  zamarVersion: string
  load(): AddonRecord[]
  save(records: AddonRecord[]): void
  /** The Bible list changed on disk. */
  biblesChanged(): void
}

/** A checked add-on file waiting for "Add". */
interface Pending {
  file: string
  manifest: AddonManifest
  /** Delete the file when done (it was downloaded). */
  temporary: boolean
}

const bibleFileName = (id: string, n: number) => `addon-${id.replace(/[^a-z0-9-]/g, '-')}-${n}${BIBLE_EXT}`

export class AddonStore {
  private pending = new Map<string, Pending>()

  constructor(private d: AddonStoreDeps) {
    fs.mkdirSync(d.dir, { recursive: true })
    this.applyHidden()
  }

  list(): AddonSummary[] {
    return this.d.load().map(summary)
  }

  /** Looks from add-ons that are on, for Settings. */
  looks(): AddonLookChoice[] {
    return this.d
      .load()
      .filter((r) => r.on)
      .flatMap((r) => r.looks.map((l) => ({ addonId: r.id, addonName: r.name, name: l.name, look: l.look })))
  }

  // ---------------------------------------------------------------- checking

  /** Check an add-on file fully, without changing anything. */
  inspect(file: string, temporary = false): AddonPreview {
    let size: number
    try {
      size = fs.statSync(file).size
    } catch {
      throw new AddonError('notAddon')
    }
    if (size > MAX_ADDON_BYTES + 64 * 1024 * 1024) throw new AddonError('tooBig', '')
    let zip: ZipReader
    try {
      zip = new ZipReader(file)
    } catch {
      throw new AddonError('notAddon')
    }
    try {
      const files = checkListing(zip.entries)
      const entry = zip.find(MANIFEST_NAME)
      if (!entry) throw new AddonError('notAddon')
      if (entry.size > MAX_MANIFEST_BYTES) throw new AddonError('tooBig', MANIFEST_NAME)
      let text: string
      try {
        text = zip.read(entry, MAX_MANIFEST_BYTES).toString('utf8')
      } catch {
        throw new AddonError('damaged', MANIFEST_NAME)
      }
      const manifest = parseManifest(text, this.d.zamarVersion)
      checkReferences(manifest, files)
      const used = new Set(referencedFiles(manifest.contents))
      const unpacked = files.filter((f) => used.has(f.name) || f.name === MANIFEST_NAME).reduce((n, f) => n + f.size, 0)
      const token = randomUUID()
      this.pending.set(token, { file, manifest, temporary })
      const have = this.d.load().find((r) => r.id === manifest.id)
      const preview: AddonPreview = { token, manifest, size: unpacked, counts: countContents(manifest.contents) }
      if (have) {
        preview.replaces = have.version
        if (compareVersions(have.version, manifest.version) > 0) preview.older = true
      }
      return preview
    } finally {
      zip.close()
    }
  }

  /** Forget a checked file the person chose not to add. */
  cancel(token: string): void {
    const p = this.pending.get(token)
    this.pending.delete(token)
    if (p?.temporary) fs.rmSync(p.file, { force: true })
  }

  // ---------------------------------------------------------------- adding

  /** Add (or update) a checked add-on. All of it goes in, or none of it does. */
  install(token: string): InstallResult {
    const p = this.pending.get(token)
    if (!p) throw new AddonError('notAddon')
    this.pending.delete(token)
    try {
      return this.installFile(p.file, p.manifest)
    } finally {
      if (p.temporary) fs.rmSync(p.file, { force: true })
    }
  }

  private installFile(file: string, m: AddonManifest): InstallResult {
    const records = this.d.load()
    const old = records.find((r) => r.id === m.id)
    if (old && compareVersions(old.version, m.version) > 0) throw new AddonError('older', old.version)

    // 1. Unpack and read everything first, so a damaged file fails before the library is touched.
    const work = path.join(this.d.dir, `.${m.id}.${process.pid}.new`)
    fs.rmSync(work, { recursive: true, force: true })
    fs.mkdirSync(work, { recursive: true })
    let prepared: Prepared
    try {
      unpack(file, work, referencedFiles(m.contents))
      prepared = prepare(work, m)
    } catch (e) {
      fs.rmSync(work, { recursive: true, force: true })
      throw e instanceof AddonError ? e : new AddonError('damaged', e instanceof Error ? e.message.slice(0, 120) : '')
    }

    // 2. An update takes the older version out first (keeping songs the church changed).
    let keptSongs = 0
    if (old) keptSongs = this.removeContents(old).keptSongs

    // 3. Add, remembering each thing as it goes in, so a failure part-way can take it all out again.
    const rec: AddonRecord = {
      id: m.id,
      name: m.name,
      version: m.version,
      author: m.author,
      description: m.description,
      ...(m.homepage ? { homepage: m.homepage } : {}),
      licence: m.licence,
      on: true,
      installedAt: new Date().toISOString(),
      looks: [],
      media: [],
      songs: [],
      bibles: [],
      languages: []
    }
    const home = path.join(this.d.dir, m.id)
    let skippedLanguages = 0
    try {
      fs.rmSync(home, { recursive: true, force: true })
      fs.mkdirSync(home, { recursive: true })
      fs.writeFileSync(path.join(home, MANIFEST_NAME), JSON.stringify(m, null, 2))
      const store = (rel: string) => storeFile(this.d.mediaDir, path.join(work, rel))

      for (const l of m.contents.looks) {
        const look = { ...l.look }
        if (look.backgroundImage) look.backgroundImage = store(look.backgroundImage)
        if (look.backgroundVideo) look.backgroundVideo = store(look.backgroundVideo)
        rec.looks.push({ name: l.name, look })
      }

      const credit = `From the add-on “${m.name}” by ${m.author}`
      for (const [kind, list] of [
        ['background', m.contents.backgrounds],
        ['countdown', m.contents.countdowns]
      ] as const) {
        for (const e of list) {
          const name = store(e.file)
          // The church may already have this exact picture: then it is theirs, not the add-on's.
          const had = this.d.db.prepare('SELECT id FROM media WHERE file = ?').get(name) as { id: number } | undefined
          if (had) continue
          const media = addMedia(this.d.db, {
            file: name,
            kind: isVideoFile(e.file) ? 'video' : 'image',
            name: e.name,
            source: 'file',
            licence: m.licence,
            credit: e.credit ? `${e.credit} · ${credit}` : credit,
            freeToUse: true
          })
          // Videos from an add-on are loops (backgrounds) or play once with sound (countdowns).
          if (media.kind === 'video') {
            this.d.db.prepare('UPDATE media SET loop = ?, sound = ? WHERE id = ?').run(kind === 'background' ? 1 : 0, kind === 'background' ? 0 : 1, media.id)
          }
          rec.media.push({ id: media.id, kind })
        }
      }

      const have = existingDuplicateKeys(this.d.db)
      let skipped = 0
      for (const s of prepared.songs) {
        const key = duplicateKey(s.title, s.lyrics)
        if (have.has(key)) {
          skipped++
          continue
        }
        have.add(key)
        const saved = saveSong(this.d.db, s)
        rec.songs.push({ id: saved.id, print: songPrint(saved) })
      }
      if (skipped) rec.skippedSongs = skipped

      fs.mkdirSync(this.d.biblesDir, { recursive: true })
      prepared.bibles.forEach((b, i) => {
        const name = bibleFileName(m.id, i + 1)
        writeBibleFile(path.join(this.d.biblesDir, name), b)
        rec.bibles.push(name)
      })

      fs.mkdirSync(this.d.languagesDir, { recursive: true })
      for (const l of prepared.languages) {
        const dest = this.languageFile(l.code)
        // A translation the church made or downloaded itself wins.
        if (fs.existsSync(dest)) {
          skippedLanguages++
          continue
        }
        const keep = path.join(home, 'languages', `${l.code}.json`)
        fs.mkdirSync(path.dirname(keep), { recursive: true })
        fs.writeFileSync(keep, l.text)
        fs.writeFileSync(dest, l.text)
        rec.languages.push({ code: l.code, file: path.relative(home, keep).split(path.sep).join('/') })
      }
    } catch (e) {
      this.removeContents(rec)
      fs.rmSync(home, { recursive: true, force: true })
      // The older version is already out, so the record must say so too.
      if (old) {
        this.d.save(records.filter((r) => r.id !== m.id))
        this.applyHidden()
      }
      throw e instanceof AddonError ? e : new AddonError('damaged', e instanceof Error ? e.message.slice(0, 120) : '')
    } finally {
      fs.rmSync(work, { recursive: true, force: true })
    }

    const next = records.filter((r) => r.id !== m.id)
    next.push(rec)
    next.sort((a, b) => a.name.localeCompare(b.name))
    this.d.save(next)
    this.applyHidden()
    if (rec.bibles.length || old?.bibles.length) this.d.biblesChanged()
    return { summary: summary(rec), skippedSongs: rec.skippedSongs ?? 0, skippedLanguages, keptSongs }
  }

  // ---------------------------------------------------------------- on, off and out

  /** Turn an add-on off (its things are hidden, nothing is deleted) or back on. */
  setOn(id: string, on: boolean): AddonSummary {
    const records = this.d.load()
    const rec = records.find((r) => r.id === id)
    if (!rec) throw new AddonError('notAddon')
    if (rec.on === on) return summary(rec)
    const off = path.join(this.d.dir, id, 'off')
    // Bibles and translations are files Zamar finds by folder, so they move out of sight.
    for (const b of rec.bibles) {
      const live = path.join(this.d.biblesDir, b)
      const parked = path.join(off, b)
      if (on && fs.existsSync(parked)) fs.renameSync(parked, live)
      if (!on && fs.existsSync(live)) {
        fs.mkdirSync(off, { recursive: true })
        moveFile(live, parked)
      }
    }
    for (const l of rec.languages) {
      const dest = this.languageFile(l.code)
      if (on) {
        const src = path.join(this.d.dir, id, l.file)
        if (!fs.existsSync(dest) && fs.existsSync(src)) fs.copyFileSync(src, dest)
      } else fs.rmSync(dest, { force: true })
    }
    rec.on = on
    this.d.save(records)
    this.applyHidden()
    if (rec.bibles.length) this.d.biblesChanged()
    return summary(rec)
  }

  /** Take an add-on out: exactly what it added, except songs the church has changed since. */
  remove(id: string): RemoveResult {
    const records = this.d.load()
    const rec = records.find((r) => r.id === id)
    if (!rec) return { keptSongs: 0 }
    const res = this.removeContents(rec)
    fs.rmSync(path.join(this.d.dir, id), { recursive: true, force: true })
    this.d.save(records.filter((r) => r.id !== id))
    this.applyHidden()
    if (rec.bibles.length) this.d.biblesChanged()
    return res
  }

  private removeContents(rec: AddonRecord): RemoveResult {
    for (const m of rec.media) removeMedia(this.d.db, m.id)
    let keptSongs = 0
    for (const s of rec.songs) {
      const now = getSong(this.d.db, s.id)
      if (!now) continue
      if (songPrint(now) === s.print) deleteSong(this.d.db, s.id)
      else keptSongs++
    }
    for (const b of rec.bibles) {
      fs.rmSync(path.join(this.d.biblesDir, b), { force: true })
      fs.rmSync(path.join(this.d.dir, rec.id, 'off', b), { force: true })
    }
    if (rec.bibles.length) this.d.biblesChanged()
    for (const l of rec.languages) fs.rmSync(this.languageFile(l.code), { force: true })
    return { keptSongs }
  }

  /** Bring the "hidden" lists in line with which add-ons are off. */
  private applyHidden(): void {
    hiddenSongs.clear()
    hiddenMedia.clear()
    for (const r of this.d.load()) {
      if (r.on) continue
      for (const s of r.songs) hiddenSongs.add(s.id)
      for (const m of r.media) hiddenMedia.add(m.id)
    }
  }

  private languageFile(code: string): string {
    return path.join(this.d.languagesDir, `${code.toLowerCase().replace(/[^a-z0-9-]/g, '')}.json`)
  }
}

function summary(r: AddonRecord): AddonSummary {
  return {
    id: r.id,
    name: r.name,
    version: r.version,
    author: r.author,
    description: r.description,
    ...(r.homepage ? { homepage: r.homepage } : {}),
    licence: r.licence,
    on: r.on,
    counts: {
      looks: r.looks.length,
      backgrounds: r.media.filter((m) => m.kind === 'background').length,
      countdowns: r.media.filter((m) => m.kind === 'countdown').length,
      songs: r.songs.length,
      bibles: r.bibles.length,
      languages: r.languages.length
    }
  }
}

function moveFile(from: string, to: string): void {
  try {
    fs.renameSync(from, to)
  } catch {
    fs.copyFileSync(from, to)
    fs.rmSync(from, { force: true })
  }
}

// ---------------------------------------------------------------- unpacking and reading

/** Copy the files addon.json uses out of the zip into `dest`, never outside it. */
export function unpack(file: string, dest: string, names: string[]): void {
  const zip = new ZipReader(file)
  try {
    const root = path.resolve(dest)
    for (const name of names) {
      const e = zip.find(name)
      if (!e) throw new AddonError('missingFile', name)
      const out = path.resolve(root, ...name.split('/'))
      // Belt and braces: the names were checked already, but never write outside the folder.
      if (!out.startsWith(root + path.sep)) throw new AddonError('badPath', name)
      fs.mkdirSync(path.dirname(out), { recursive: true })
      const fd = fs.openSync(out, 'w')
      let written = 0
      try {
        zip.copy(e, (chunk) => {
          written += chunk.length
          if (written > e.size || written > MAX_ADDON_BYTES) throw new AddonError('tooBig', name)
          fs.writeSync(fd, chunk)
        })
      } finally {
        fs.closeSync(fd)
      }
      if (written !== e.size) throw new AddonError('damaged', name)
    }
  } finally {
    zip.close()
  }
}

interface Prepared {
  songs: AddonSong[]
  bibles: BibleData[]
  languages: { code: string; text: string }[]
}

const readText = (file: string, max: number): string => {
  if (fs.statSync(file).size > max) throw new AddonError('tooBig', path.basename(file))
  return fs.readFileSync(file, 'utf8')
}

/** Read the songs, Bibles and translations with Zamar's own importers, before anything is added. */
function prepare(work: string, m: AddonManifest): Prepared {
  const at = (rel: string) => path.join(work, ...rel.split('/'))
  const songs: AddonSong[] = []
  for (const s of m.contents.songs) {
    const text = readText(at(s.file), MAX_TEXT_BYTES)
    if (s.file.toLowerCase().endsWith('.json')) songs.push(...parseSongJson(text, s.file))
    else {
      let parsed
      try {
        parsed = parseSongFile(s.file.split('/').pop()!, text)
      } catch {
        throw new AddonError('badType', s.file)
      }
      if (!parsed.lyrics.trim()) throw new AddonError('badManifest', s.file)
      songs.push({ title: parsed.title, author: parsed.author, copyright: parsed.copyright, ccli: parsed.ccli, tags: '', lyrics: parsed.lyrics, arrangement: parsed.arrangement, linesPerSlide: parsed.linesPerSlide ?? 2 })
    }
  }
  const bibles: BibleData[] = []
  for (const b of m.contents.bibles) {
    const file = at(b.file)
    if (fs.statSync(file).size > MAX_BIBLE_BYTES) throw new AddonError('tooBig', b.file)
    let data: BibleData
    try {
      data = b.file.toLowerCase().endsWith(BIBLE_EXT) ? readZbible(file) : parseBibleFiles([{ name: path.basename(file), data: new Uint8Array(fs.readFileSync(file)) }])
    } catch {
      throw new AddonError('badType', b.file)
    }
    if (!data.books.some((x) => x.verses.length)) throw new AddonError('badType', b.file)
    bibles.push(data)
  }
  const languages: { code: string; text: string }[] = []
  for (const l of m.contents.languages) {
    const text = readText(at(l.file), MAX_TEXT_BYTES)
    let code: string
    try {
      code = checkLanguageFile(text).pack.code
    } catch {
      throw new AddonError('badType', l.file)
    }
    languages.push({ code, text })
  }
  return { songs, bibles, languages }
}

/**
 * Read a Bible in Zamar's own format and copy the verses out, so the file
 * Zamar keeps is always one it wrote itself (nothing extra hidden inside).
 */
export function readZbible(file: string): BibleData {
  const db = new Sqlite(file, { readOnly: true })
  try {
    const meta = Object.fromEntries((db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]).map((r) => [String(r.key), String(r.value).slice(0, 500)]))
    const books = db.prepare('SELECT code, name FROM books ORDER BY num').all() as { code: string; name: string }[]
    const verse = db.prepare('SELECT chapter, verse, text FROM verses WHERE book = ? ORDER BY chapter, verse')
    return {
      meta: { name: meta.name ?? 'Bible', abbreviation: meta.abbreviation ?? '', language: meta.language ?? '', copyright: meta.copyright ?? '' },
      books: books.map((b) => ({
        code: String(b.code),
        name: String(b.name),
        verses: (verse.all(b.code) as { chapter: number; verse: number; text: string }[]).map((v) => ({ chapter: Number(v.chapter), verse: Number(v.verse), text: String(v.text) }))
      }))
    }
  } finally {
    db.close()
  }
}

// ---------------------------------------------------------------- downloading from the online list

type Fetch = (url: string) => Promise<Response>

/** Download an add-on from the list into `dir`, checking its size and fingerprint (sha256). Returns the file. */
export async function downloadAddon(fetch: Fetch, entry: CatalogueEntry, dir: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(entry.url)
  } catch {
    throw new AddonError('offline')
  }
  if (!res.ok || !res.body) throw new AddonError('offline')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${entry.id}-${randomUUID().slice(0, 8)}.zamaraddon`)
  const hash = createHash('sha256')
  const fd = fs.openSync(file, 'w')
  let got = 0
  try {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      got += value.length
      if (got > entry.size || got > MAX_ADDON_BYTES) {
        await reader.cancel().catch(() => {})
        throw new AddonError('checksum')
      }
      hash.update(value)
      fs.writeSync(fd, value)
    }
  } catch (e) {
    fs.closeSync(fd)
    fs.rmSync(file, { force: true })
    throw e instanceof AddonError ? e : new AddonError('offline')
  }
  fs.closeSync(fd)
  if (hash.digest('hex') !== entry.sha256) {
    fs.rmSync(file, { force: true })
    throw new AddonError('checksum')
  }
  return file
}

/** A record read back from settings, made safe (an older or hand-edited one may be missing parts). */
export function cleanRecords(raw: unknown): AddonRecord[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r): r is AddonRecord => !!r && typeof r === 'object' && typeof (r as AddonRecord).id === 'string')
    .map((r) => ({
      ...r,
      on: r.on !== false,
      looks: Array.isArray(r.looks) ? (r.looks as AddonLook[]) : [],
      media: Array.isArray(r.media) ? r.media : [],
      songs: Array.isArray(r.songs) ? r.songs : [],
      bibles: Array.isArray(r.bibles) ? r.bibles : [],
      languages: Array.isArray(r.languages) ? r.languages : []
    }))
}
