// Import flow: read files, show a preview with duplicates, save chosen items
// as one batch that can be undone in one click.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import type { ImportBatch, ImportKind, ImportOptions, ImportPreview, ImportPreviewSong, PictureTool, PresentationSlide } from '../shared/types'
import { parseSections } from '../shared/song'
import { decodeText, type ParsedSong } from './importers/common'
import { parsePlainText, parseSongFile } from './importers/songs'
import { parseBibleFiles, unzipFiles } from './importers/bibles'
import { parseDocxSong, deckWords, type DeckWords } from './importers/deck-words'
import { parseAppFiles } from './importers/apps'
import { readPptx, type Deck } from './importers/pptx'
import { deckVideos, type SlideVideo } from './importers/pptx-video'
import { videoHook } from './importers/video-hook'
import os from 'node:os'
import { parseEasyWorshipSchedule } from './importers/ewsx'
import { isOpenLpList, readOpenLpService } from './importers/openlp-service'
import { readFreeShowProject } from './importers/freeshow-project'
import { proBundleBackgrounds, readProPlaylist } from './importers/pro-playlist'
import { readPro6Playlist } from './importers/pro6-playlist'
import { listSongs, type BroughtList, type ListFile, type ListMedia } from './importers/service-list'
import { parseReference } from '../shared/reference'
import { cleanTextRef } from '../shared/v1a'
import type { BroughtLine } from '../shared/next/bring'
import type { ItemRef } from '../shared/types'
import { isFreeShowBible, isOpenLpBible, isSwordModule } from './importers/bible-more'
import { addMedia, removeMedia, storeBytes } from './media'
import { addServiceItem, createService, deleteService } from './services'
import { bibleStats, writeBibleFile, type BibleData } from './bible-file'
import { duplicateKey, existingDuplicateKeys, saveSong } from './songs'
import { isKinnorBook, parseKinnorBook } from './importers/kinnor'
import { savePresentation } from './presentations'
import type { BibleStore } from './bibles'

export const PRESENTATION_EXTENSIONS = ['pptx', 'ppt', 'pps', 'ppsx', 'key', 'odp', 'pdf']

/** How pictures are made, kept out of the importer so it can be tested without Electron. */
export interface PictureMaker {
  tools(ext: string): Promise<PictureTool[]>
  toPptx(file: string, tools: PictureTool[]): Promise<Uint8Array | null>
  pictures(file: string, tool: PictureTool, deck: Deck | null, onProgress: (done: number, total: number) => void): Promise<Uint8Array[]>
}

interface PendingPresentation {
  file: string
  ext: string
  deck: Deck | null
  words: DeckWords | null
  tools: PictureTool[]
  hash: string
  videos: SlideVideo[]
}

interface Pending {
  preview: ImportPreview
  songs: (ParsedSong | null)[]
  bible?: BibleData
  presentation?: PendingPresentation
  /** Service lists from another program, one per service file chosen: what to put in each list, in order. */
  services?: { name: string; entries: PendingEntry[] }[]
  /** Background pictures and videos to add to the media collection. */
  backgrounds?: ListMedia[]
}

/** One item of a service list waiting to be saved. Songs point at their row in the preview. */
type PendingEntry =
  | { kind: 'song'; key: number }
  | { kind: 'item'; ref: ItemRef; title: string }
  | { kind: 'media'; media: ListMedia }
  /** A PowerPoint file that was inside the service file: brought in as a slide show when the import is saved. */
  | { kind: 'slides'; title: string; file: ListFile }

/** What a slide show file became: the items to put in a service list. */
type MadeDeck = { ref: ItemRef; title: string }[]

/** Read a service list file from another program, or null when the file is not one. */
function readListFile(f: { name: string; data: Uint8Array }): BroughtList | null {
  const name = path.basename(f.name)
  if (/\.ewsx$/i.test(name)) {
    const s = parseEasyWorshipSchedule(f.data, name)
    return { name: s.name, entries: s.entries, skipped: s.skipped, backgrounds: s.backgrounds }
  }
  if (isOpenLpList(name, f.data)) return readOpenLpService(f.data, name)
  if (/\.project$/i.test(name)) return readFreeShowProject(f.data, name)
  if (/\.proplaylist$/i.test(name)) return readProPlaylist(f.data, name)
  if (/\.pro[456]plx$/i.test(name)) return readPro6Playlist(f.data, name)
  return null
}

const LIST_FILE = /\.(ewsx|osz|osj|project|proplaylist|pro[456]plx)$/i

/** Files that are a Bible, even when they were dropped or chosen as songs. */
function looksLikeBible(files: { name: string; data: Uint8Array }[]): boolean {
  if (!files.length) return false
  if (files.every((f) => /\.fsb$/i.test(f.name) || (/\.json$/i.test(f.name) && isFreeShowBible(f)))) return true
  if (files.length === 1 && /\.(sqlite|db)$/i.test(files[0].name) && isOpenLpBible(files[0].data)) return true
  // USFM, OSIS and Zefania Bibles dropped on the window (they would otherwise be read as song files and refused).
  const usfm = (name: string) => /\.(usfm|sfm)$/i.test(name)
  const xmlBible = (f: { name: string; data: Uint8Array }) =>
    /\.osis$/i.test(f.name) || (/\.xml$/i.test(f.name) && /<(XMLBIBLE|osis|bible)[\s>]/i.test(decodeText(f.data.subarray(0, 4000))))
  if (files.every((f) => usfm(f.name)) || (files.length === 1 && xmlBible(files[0]))) return true
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
    try {
      const inside = unzipFiles(files[0].data)
      // A zip of USFM books (as ebible.org gives them), or of one Bible in XML.
      const books = inside.filter((f) => usfm(f.name)).length
      return isSwordModule(inside) || books > 0 || (inside.length <= 3 && inside.some(xmlBible))
    } catch {
      return false
    }
  }
  return false
}

type Row = { name: string; song?: ParsedSong; error?: string }

export class Importer {
  private pending = new Map<string, Pending>()

  constructor(
    private db: DatabaseSync,
    private bibles: BibleStore,
    private mediaDir: string,
    private maker: PictureMaker | null = null
  ) {}

  /** Song files: OpenLyrics, ChordPro, SongSelect, plain text and Word, or a zip of them. */
  previewSongs(files: { name: string; data: Uint8Array }[]): ImportPreview {
    if (looksLikeBible(files)) return this.previewBible(files)
    const expanded = files.flatMap((f) => (/\.zip$/i.test(f.name) ? unzipFiles(f.data) : [f]))
    const rows: Row[] = expanded.flatMap((f): Row[] => {
      const name = path.basename(f.name)
      try {
        if (/\.docx$/i.test(name)) return [{ name, song: parseDocxSong(f.data, name) }]
        const text = decodeText(f.data)
        // A whole songbook from Kinnor in one file: every song in it is a row.
        if (isKinnorBook(text)) {
          const songs = parseKinnorBook(text, name)
          if (!songs.length) throw new Error('No songs were found in this file.')
          return songs.map((song) => ({ name, song }))
        }
        return [{ name, song: parseSongFile(name, text) }]
      } catch (e) {
        return [{ name, error: e instanceof Error ? e.message : String(e) }]
      }
    })
    return this.songPreview(files, rows)
  }

  /** Songs and whole service lists from other worship programs (OpenLP, FreeShow, EasyWorship, ProPresenter). */
  previewApps(files: { name: string; data: Uint8Array }[]): ImportPreview {
    if (looksLikeBible(files)) return this.previewBible(files)
    const rows: Row[] = []
    // Every service file also becomes a service list of its own, in its own order.
    const found: { list: BroughtList; start: number; songs: ParsedSong[] }[] = []
    const backgrounds: ListMedia[] = []
    const lists = files.filter((f) => LIST_FILE.test(f.name))
    for (const f of lists) {
      const name = path.basename(f.name)
      try {
        const list = readListFile(f)
        if (!list) throw new Error('Zamar cannot read this kind of file yet.')
        const songs = listSongs(list)
        if (!list.entries.length) rows.push({ name, error: 'Nothing in this service could be brought in.' })
        if (list.entries.length) found.push({ list, start: rows.length, songs })
        for (const song of songs) rows.push({ name, song })
        backgrounds.push(...list.backgrounds)
      } catch (e) {
        rows.push({ name, error: e instanceof Error ? e.message : String(e) })
      }
    }
    const others = files.filter((f) => !lists.includes(f))
    for (const r of others.length ? parseAppFiles(others) : []) {
      if (r.error) rows.push({ name: r.name, error: r.error })
      else if (!r.songs.length) rows.push({ name: r.name, error: 'No songs were found in this file.' })
      else for (const song of r.songs) rows.push({ name: r.name, song })
    }
    for (const f of others) if (/\.probundle$/i.test(f.name)) backgrounds.push(...proBundleBackgrounds(f.data))
    const preview = this.songPreview(files, rows)
    const pending = this.pending.get(preview.id)!
    const takenNames = new Set<string>()
    for (const { list, start, songs } of found) {
      // Keys are row numbers, and songPreview keeps one row per song in the same order.
      const entries: PendingEntry[] = []
      const lines: BroughtLine[] = []
      const skipped = [...list.skipped]
      for (const e of list.entries) {
        if (e.kind === 'song') {
          const key = start + songs.indexOf(e.song)
          // A song with no words is an error row and cannot be in the list.
          if (pending.songs[key]) {
            entries.push({ kind: 'song', key })
            lines.push({ kind: 'song', title: e.song.title })
          } else skipped.push(e.song.title)
        } else if (e.kind === 'media') {
          entries.push({ kind: 'media', media: e.media })
          lines.push({ kind: 'media', title: e.media.name, media: e.media.kind })
        } else if (e.kind === 'text') {
          const ref = cleanTextRef({ title: e.title, slides: e.slides })
          entries.push({ kind: 'item', ref, title: ref.title || ref.slides[0].split('\n')[0].slice(0, 60) })
          lines.push({ kind: 'text', title: ref.title || ref.slides[0].split('\n')[0].slice(0, 60) })
        } else if (e.kind === 'slides') {
          // A PowerPoint file is opened now, so a damaged one is known before anything is saved.
          const count = this.slideCount(e.file)
          if (count === 0) skipped.push(e.title)
          else {
            entries.push({ kind: 'slides', title: e.title, file: e.file })
            lines.push({ kind: 'slides', title: e.title, ...(count ? { slides: count } : {}) })
          }
        } else {
          const p = this.passage(e)
          if (!p) skipped.push(e.title)
          else {
            entries.push({ kind: 'item', ref: p.ref, title: p.title })
            lines.push(p.line)
          }
        }
      }
      if (entries.length) {
        // Two files with the same name (e.g. "Sunday" from two programs) become two lists that can be told apart.
        let name = list.name
        for (let n = 2; takenNames.has(name.toLowerCase()); n++) name = `${list.name} (${n})`
        takenNames.add(name.toLowerCase())
        const service = { name, items: entries.length, skipped, lines }
        preview.service ??= service
        ;(preview.services ??= []).push(service)
        ;(pending.services ??= []).push({ name, entries })
      }
    }
    // The same background used by several songs is one picture.
    const seen = new Set<Uint8Array>()
    const unique = backgrounds.filter((m) => !seen.has(m.data) && !!seen.add(m.data))
    if (unique.length) {
      preview.backgrounds = unique.length
      pending.backgrounds = unique
    }
    this.forgetOldMedia(preview.id)
    return preview
  }

  /**
   * How a Bible passage from another program comes in: from the same Bible in
   * Zamar when there is one; else as typed slides with the other program's own
   * words; else, when the file has no words, from another Bible in Zamar.
   */
  private passage(e: { title: string; reference: string; version: string; slides: string[] }): { ref: ItemRef; title: string; line: BroughtLine } | null {
    const all = this.bibles.list()
    const want = e.version.trim().toLowerCase()
    const ref = e.reference ? parseReference(e.reference) : null
    const has = (b: (typeof all)[number]) => !!ref && this.bibles.verses(b.id, ref).length > 0
    const same = want ? all.find((b) => [b.abbreviation, b.name, b.id.replace(/^my-/, '')].some((x) => x.trim().toLowerCase() === want)) : undefined
    const item = (b: (typeof all)[number], how: 'same' | 'other') => {
      const title = `${this.bibles.label(b.id, ref!)} (${b.abbreviation})`
      return { ref: { kind: 'bible', bibleId: b.id, ref: ref! } as ItemRef, title, line: { kind: 'bible', title, passage: how, bible: b.abbreviation } as BroughtLine }
    }
    if (same && has(same)) return item(same, 'same')
    if (e.slides.length) {
      const text = cleanTextRef({ title: e.title, slides: e.slides })
      return { ref: text, title: text.title, line: { kind: 'bible', title: text.title, passage: 'typed' } }
    }
    const other = all.find(has)
    return other ? item(other, 'other') : null
  }

  /** Pictures and videos wait in memory until their import is saved: keep only the newest preview's. */
  private forgetOldMedia(keep: string): void {
    for (const [id, p] of this.pending) {
      if (id === keep) continue
      if (p.backgrounds?.length || p.services?.some((s) => s.entries.some((e) => e.kind === 'media' || e.kind === 'slides'))) this.pending.delete(id)
    }
  }

  private songPreview(files: { name: string }[], parsed: Row[]): ImportPreview {
    const existing = existingDuplicateKeys(this.db)
    const seen = new Set<string>()
    const songs: (ParsedSong | null)[] = []
    const rows: ImportPreviewSong[] = []
    for (const p of parsed) {
      try {
        if (!p.song) throw new Error(p.error ?? 'Could not read.')
        const s = p.song
        const sections = parseSections(s.lyrics)
        if (!sections.length) throw new Error('No lyrics found.')
        const key = duplicateKey(s.title, s.lyrics)
        const dup = existing.has(key) || seen.has(key)
        seen.add(key)
        rows.push({
          key: songs.length,
          title: s.number ? `${s.number}  ${s.title}` : s.title,
          sections: (s.arrangement || sections.map((x) => x.code).join(' ')).slice(0, 60),
          copyright: s.copyright,
          status: dup ? 'duplicate' : 'new',
          sourceFile: p.name
        })
        songs.push(s)
      } catch (e) {
        rows.push({
          key: songs.length,
          title: p.name,
          sections: '',
          copyright: '',
          status: 'error',
          message: e instanceof Error ? e.message : String(e),
          sourceFile: p.name
        })
        songs.push(null)
      }
    }
    return this.store({ id: randomUUID(), kind: 'songs', files: files.map((f) => path.basename(f.name)), songs: rows, errors: [] }, songs)
  }

  /** A PowerPoint, Keynote, OpenDocument or PDF file: read its words and find how to make pictures. */
  async previewPresentation(file: string): Promise<ImportPreview> {
    const name = path.basename(file)
    const ext = name.toLowerCase().split('.').pop() ?? ''
    const preview: ImportPreview = { id: randomUUID(), kind: 'presentation', files: [name], songs: [], errors: [] }
    const data = new Uint8Array(fs.readFileSync(file))
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 24)
    const tools = this.maker ? await this.maker.tools(ext) : ext === 'pptx' ? (['zamar'] as PictureTool[]) : ext === 'pdf' ? (['pdf'] as PictureTool[]) : []
    let deck: Deck | null = null
    try {
      if (ext === 'pptx' || ext === 'ppsx') deck = readPptx(data)
      else if (ext !== 'pdf' && this.maker) {
        const converted = await this.maker.toPptx(file, tools)
        if (converted) deck = readPptx(converted)
      }
    } catch (e) {
      if (ext === 'pptx' || ext === 'ppsx') preview.errors.push(e instanceof Error ? e.message : String(e))
    }
    if (preview.errors.length) return preview
    if (!deck && !tools.length) {
      preview.errors.push(
        ext === 'key'
          ? 'Keynote files can only be brought in on a Mac with Keynote installed.'
          : 'Zamar needs PowerPoint or LibreOffice (free) on this computer to open this kind of file. Or save it as .pptx and try again.'
      )
      return preview
    }
    const words = deck ? deckWords(deck, name) : null
    const shown = deck ? deck.slides.filter((s) => !s.hidden) : []
    let videos: SlideVideo[] = []
    try {
      const shownNumbers = new Set(shown.map((s) => s.number))
      videos = deck ? deckVideos(deck).filter((v) => shownNumbers.has(v.slide)) : []
    } catch (e) {
      console.error('Reading the videos of a presentation failed', e)
    }
    const remembered = this.choiceFor(hash)
    preview.presentation = {
      title: words?.kind === 'song' ? words.song.title : (words?.title ?? name.replace(/\.[^.]+$/, '')),
      slides: deck ? shown.length : 0,
      hidden: deck ? deck.slides.length - shown.length : 0,
      words: !words || !shown.some((s) => s.lines.length)
        ? { kind: 'none', title: '', parts: '', sample: [] }
        : words.kind === 'song'
          ? {
              kind: 'song',
              title: words.song.title,
              parts: words.song.arrangement || parseSections(words.song.lyrics).map((x) => x.code).join(' '),
              sample: parseSections(words.song.lyrics)[0]?.lines.slice(0, 3) ?? []
            }
          : { kind: 'slides', title: words.title, parts: String(words.slides.length), sample: words.slides.find((x) => x.text.trim())?.text.split('\n').slice(0, 3) ?? [] },
      tools,
      remembered,
      videos: videos.length
        ? (() => {
            // Old-format videos inside the file are made into MP4s on the way in, when the video tool is here.
            const old = videos.filter((v) => v.problem === 'format' && v.path).map((v) => v.name)
            const canConvert = !!videoHook.convert
            const odd = videos.filter((v) => v.problem === 'format' && !(canConvert && v.path)).map((v) => v.name)
            return {
              count: videos.filter((v) => !v.problem).length,
              missing: videos.filter((v) => v.problem === 'linked').map((v) => v.name),
              ...(odd.length ? { odd } : {}),
              ...(canConvert && old.length ? { convert: old, toolReady: !!videoHook.ready?.() } : {})
            }
          })()
        : undefined
    }
    if (preview.presentation.words.kind === 'none') {
      remembered.words = false
      remembered.pictures = tools.length > 0
    }
    if (!tools.length) {
      remembered.pictures = false
      remembered.words = true
    }
    this.pending.set(preview.id, { preview, songs: [], presentation: { file, ext, deck, words, tools, hash, videos } })
    return preview
  }

  private choiceFor(hash: string): { words: boolean; pictures: boolean } {
    const all = this.setting<Record<string, { words: boolean; pictures: boolean }>>('import.presentationChoice', {})
    return { ...(all[hash] ?? all.last ?? { words: true, pictures: false }) }
  }

  private rememberChoice(hash: string, choice: { words: boolean; pictures: boolean }): void {
    const all = this.setting<Record<string, { words: boolean; pictures: boolean }>>('import.presentationChoice', {})
    const keys = Object.keys(all).filter((k) => k !== 'last' && k !== hash)
    const next: Record<string, { words: boolean; pictures: boolean }> = {}
    for (const k of keys.slice(-200)) next[k] = all[k]
    next[hash] = choice
    next.last = choice
    this.db
      .prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('import.presentationChoice', JSON.stringify(next))
  }

  private setting<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    try {
      return row ? (JSON.parse(row.value) as T) : fallback
    } catch {
      return fallback
    }
  }

  /** Save a picture into the media folder, named by its contents. */
  private storePicture(png: Uint8Array): string {
    const name = createHash('sha256').update(png).digest('hex').slice(0, 32) + '.png'
    const dest = path.join(this.mediaDir, name)
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, png)
    return name
  }

  previewPaste(text: string): ImportPreview {
    const s = parsePlainText(text)
    const existing = existingDuplicateKeys(this.db)
    const sections = parseSections(s.lyrics)
    return this.store(
      {
        id: randomUUID(),
        kind: 'songs',
        files: ['Pasted text'],
        songs: [
          {
            key: 0,
            title: s.title,
            sections: sections.map((x) => x.code).join(' '),
            copyright: s.copyright,
            status: existing.has(duplicateKey(s.title, s.lyrics)) ? 'duplicate' : 'new',
            sourceFile: 'Pasted text'
          }
        ],
        errors: []
      },
      [s]
    )
  }

  previewBible(files: { name: string; data: Uint8Array }[]): ImportPreview {
    const preview: ImportPreview = { id: randomUUID(), kind: 'bible', files: files.map((f) => path.basename(f.name)), songs: [], errors: [] }
    try {
      const data = parseBibleFiles(files)
      const stats = bibleStats(data)
      const dup = this.bibles.list().find((b) => b.name === data.meta.name && b.abbreviation === data.meta.abbreviation)
      preview.bible = { ...data.meta, ...stats, duplicateOf: dup?.name }
      this.pending.set(preview.id, { preview, songs: [], bible: data })
    } catch (e) {
      preview.errors.push(e instanceof Error ? e.message : String(e))
    }
    return preview
  }

  private store(preview: ImportPreview, songs: (ParsedSong | null)[]): ImportPreview {
    this.pending.set(preview.id, { preview, songs })
    return preview
  }

  async commit(previewId: string, keys: number[], options: ImportOptions = {}, onProgress?: (done: number, total: number) => void): Promise<ImportBatch> {
    const p = this.pending.get(previewId)
    if (!p) throw new Error('This import has expired. Please choose the files again.')
    const label = p.preview.files.length === 1 ? p.preview.files[0] : `${p.preview.files.length} files`
    if (p.presentation) {
      const batch = await this.commitPresentation(p.presentation, label, options, onProgress)
      this.pending.delete(previewId)
      return batch
    }
    this.pending.delete(previewId)
    if (p.preview.kind === 'bible') {
      if (!p.bible) throw new Error('Nothing to import.')
      const { id, file } = this.bibles.newFileFor(p.bible.meta.abbreviation)
      writeBibleFile(file, p.bible)
      this.bibles.refresh()
      const res = this.db
        .prepare('INSERT INTO import_batches(kind, label, count, bible_id) VALUES (?, ?, ?, ?)')
        .run('bible', `${p.bible.meta.name} (${label})`, 1, id)
      return this.batch(Number(res.lastInsertRowid))
    }
    const chosenKeys = [...new Set(keys)].filter((k) => !!p.songs[k])
    const chosen = chosenKeys.map((k) => p.songs[k]!)
    // PowerPoint files inside a service file: making their pictures is slow, so it is done before anything is saved.
    const decks = new Map<ListFile, Awaited<ReturnType<Importer['prepareDeck']>>>()
    const notes: string[] = []
    for (const s of p.services ?? []) {
      for (const e of s.entries) {
        if (e.kind !== 'slides' || decks.has(e.file)) continue
        const deck = await this.prepareDeck(e.file, label, onProgress)
        decks.set(e.file, deck)
        if (!deck) notes.push(`slidesFailed:${e.title}`)
        else notes.push(...deck.notes.filter((n) => n.startsWith('video')))
      }
    }
    this.db.exec('BEGIN')
    try {
      const res = this.db.prepare('INSERT INTO import_batches(kind, label, count) VALUES (?, ?, ?)').run('songs', label, chosen.length)
      const batchId = Number(res.lastInsertRowid)
      const savedIds = new Map<number, number>()
      chosenKeys.forEach((k, i) => {
        const s = chosen[i]
        const saved = saveSong(
          this.db,
          { title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: s.tags ?? '', lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide ?? 2, key: s.key },
          batchId
        )
        savedIds.set(k, saved.id)
      })
      const added: number[] = []
      for (const m of p.backgrounds ?? []) this.keepMedia(m, added)
      const made = new Map<ListFile, MadeDeck>()
      for (const [file, deck] of decks) if (deck) made.set(file, deck.save(batchId).made)
      const serviceIds = (p.services ?? []).map((s) => this.makeService(p, s, savedIds, added, made)).filter((id): id is number => id !== undefined)
      if (serviceIds.length) this.remember('import.batchServices', batchId, serviceIds.length === 1 ? serviceIds[0] : serviceIds)
      if (added.length) this.remember('import.batchMedia', batchId, added)
      this.db.exec('COMMIT')
      return {
        ...this.batch(batchId),
        serviceId: serviceIds[0],
        ...(serviceIds.length > 1 ? { serviceIds } : {}),
        mediaAdded: added.length || undefined,
        ...(notes.length ? { notes } : {})
      }
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  /** Put a picture, video or sound from another program's file into the media collection. Returns its id. */
  private keepMedia(m: ListMedia, added: number[]): number {
    const file = storeBytes(this.mediaDir, m.data, m.ext)
    const before = this.db.prepare('SELECT id FROM media WHERE file = ?').get(file) as { id: number } | undefined
    if (before) return before.id
    const info = addMedia(this.db, { file, kind: m.kind, name: m.name })
    added.push(info.id)
    return info.id
  }

  /** Note something made by a batch, so that undoing the batch can take it away again. */
  private remember(key: string, batchId: number, value: unknown): void {
    const all = this.setting<Record<string, unknown>>(key, {})
    all[String(batchId)] = value
    this.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(all))
  }

  /**
   * The service list of another program's service file: every item in its
   * order. A song is the one just brought in, or the copy already in the
   * library when it was left unticked as a duplicate.
   */
  private makeService(p: Pending, service: { name: string; entries: PendingEntry[] }, savedIds: Map<number, number>, added: number[], decks: Map<ListFile, MadeDeck>): number | undefined {
    // Every song by its words: the oldest copy first. This also finds a song that
    // another of the chosen service files brought in a moment ago.
    const existing = new Map<string, number>()
    for (const r of this.db.prepare('SELECT id, title, lyrics FROM songs ORDER BY id').all() as { id: number; title: string; lyrics: string }[]) {
      const k = duplicateKey(r.title, r.lyrics)
      if (!existing.has(k)) existing.set(k, r.id)
    }
    const items: { ref: ItemRef; title: string }[] = []
    for (const e of service.entries) {
      if (e.kind === 'song') {
        const song = p.songs[e.key]
        if (!song) continue
        const id = savedIds.get(e.key) ?? existing.get(duplicateKey(song.title, song.lyrics))
        if (id) items.push({ ref: { kind: 'song', songId: id }, title: song.title })
      } else if (e.kind === 'media') {
        items.push({ ref: { kind: 'media', mediaId: this.keepMedia(e.media, added) }, title: e.media.name })
      } else if (e.kind === 'slides') {
        items.push(...(decks.get(e.file) ?? []))
      } else if (e.ref.kind !== 'bible' || this.bibles.get(e.ref.bibleId)) items.push({ ref: e.ref, title: e.title })
    }
    if (!items.length) return undefined
    const made = createService(this.db, service.name)
    for (const it of items) addServiceItem(this.db, made.id, it.ref, it.title)
    return made.id
  }

  /** How many slides a PowerPoint file has; 0 when it cannot be opened; null for kinds only another program can open. */
  private slideCount(file: ListFile): number | null {
    if (file.ext !== 'pptx' && file.ext !== 'ppsx') return null
    try {
      return readPptx(file.data).slides.filter((s) => !s.hidden).length
    } catch {
      return 0
    }
  }

  /**
   * Get a slide show file from inside a service file ready to be saved: as
   * pictures of the slides when this computer can make them (so it looks as it
   * did in the other program), else as its words. Null when neither works.
   */
  private async prepareDeck(file: ListFile, label: string, onProgress?: (done: number, total: number) => void) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-list-slides-'))
    const safe = path.basename(file.name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') || `slides.${file.ext}`
    const temp = path.join(dir, safe)
    try {
      fs.writeFileSync(temp, file.data)
      const preview = await this.previewPresentation(temp)
      const pp = this.pending.get(preview.id)?.presentation
      this.pending.delete(preview.id)
      if (!pp || preview.errors.length) return null
      const hasWords = preview.presentation?.words.kind !== 'none' && !!pp.words
      if (pp.tools.length) {
        try {
          return await this.preparePresentation(pp, label, { pictures: true }, onProgress, false)
        } catch (e) {
          if (!hasWords) throw e
        }
      }
      return hasWords ? await this.preparePresentation(pp, label, { words: true }, onProgress, false) : null
    } catch (e) {
      console.error('Bringing in a slide show from a service file failed', e)
      return null
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }

  private async commitPresentation(
    pp: PendingPresentation,
    label: string,
    options: ImportOptions,
    onProgress?: (done: number, total: number) => void
  ): Promise<ImportBatch> {
    const ready = await this.preparePresentation(pp, label, options, onProgress)
    this.db.exec('BEGIN')
    try {
      const res = this.db.prepare('INSERT INTO import_batches(kind, label, count) VALUES (?, ?, ?)').run('presentation', label, 0)
      const batchId = Number(res.lastInsertRowid)
      const { count } = ready.save(batchId)
      this.db.prepare('UPDATE import_batches SET count = ? WHERE id = ?').run(count, batchId)
      this.db.exec('COMMIT')
      return { ...this.batch(batchId), tool: ready.used, notes: ready.notes }
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  /**
   * The slow part of bringing in a presentation file (making pictures, copying
   * and converting videos), done before anything is saved. save() then writes
   * the song or slide shows into an import batch, inside the caller's transaction.
   */
  private async preparePresentation(
    pp: PendingPresentation,
    label: string,
    options: ImportOptions,
    onProgress?: (done: number, total: number) => void,
    remember = true
  ): Promise<{ notes: string[]; used?: PictureTool; save(batchId: number): { count: number; made: MadeDeck } }> {
    const wantWords = !!options.words && !!pp.words
    const wantPictures = !!options.pictures && pp.tools.length > 0
    if (!wantWords && !wantPictures) throw new Error('Choose at least one way to bring in this file.')
    const notes: string[] = []
    // Make the pictures first: it is the slow part and the part that can fail.
    let pictures: string[] = []
    let used: PictureTool | undefined
    if (wantPictures) {
      if (!this.maker) throw new Error('Pictures cannot be made here.')
      const start = Math.max(0, pp.tools.indexOf(options.tool ?? pp.tools[0]))
      const order = [...pp.tools.slice(start), ...pp.tools.slice(0, start)]
      let lastError: unknown = null
      for (const tool of order) {
        try {
          const pngs = await this.maker.pictures(pp.file, tool, pp.deck, (d, t) => onProgress?.(d, t))
          if (!pngs.length) throw new Error('No pictures were made.')
          pictures = pngs.map((png) => this.storePicture(png))
          used = tool
          break
        } catch (e) {
          lastError = e
          console.error(`Making pictures with ${tool} failed`, e)
        }
      }
      if (!used) throw new Error(`Zamar could not make pictures of these slides. ${lastError instanceof Error ? lastError.message : ''}`.trim())
      if (options.tool && used !== options.tool) notes.push(`fallback:${options.tool}`)
    }
    if (remember) this.rememberChoice(pp.hash, { words: wantWords, pictures: wantPictures })

    const notesOf = pp.deck ? pp.deck.slides.filter((s) => !s.hidden).map((s) => s.notes) : []
    const words = pp.words
    const title = words ? (words.kind === 'song' ? words.song.title : words.title) : path.basename(pp.file).replace(/\.[^.]+$/, '')
    // Videos inside the file: copy them into the media folder, and make their slides play them.
    const videoOf = new Map<number, string>() // index among the shown slides -> media file
    const shownNumbers = pp.deck ? pp.deck.slides.filter((s) => !s.hidden).map((s) => s.number) : []
    for (const v of pp.videos) {
      if (v.problem === 'linked') notes.push(`videoLinked:${v.name}`)
      const bytes = v.path ? pp.deck?.files[v.path] : undefined
      const index = shownNumbers.indexOf(v.slide)
      if (v.problem === 'format') {
        // An old-format video (.wmv, .avi…): make an MP4 of it, so its slide plays it like any other.
        const made = bytes && index >= 0 ? await this.convertSlideVideo(bytes, v.name) : 'cannot'
        if (made === 'cannot' || made === 'failed') notes.push(`videoFormat:${v.name}`)
        else if (made === 'noTool') notes.push(`videoNeedsTool:${v.name}`)
        else {
          addMedia(this.db, { file: made.file, kind: 'video', name: `${title} · ${index + 1}` })
          videoOf.set(index, made.file)
          notes.push(`videoConverted:${v.name}`)
        }
        continue
      }
      if (!bytes || index < 0) continue
      try {
        const file = storeBytes(this.mediaDir, bytes, v.name.split('.').pop() ?? 'mp4')
        addMedia(this.db, { file, kind: 'video', name: `${title} · ${index + 1}` })
        videoOf.set(index, file)
      } catch (e) {
        console.error('Copying a video from a presentation failed', e)
        notes.push(`videoFormat:${v.name}`)
      }
    }
    if (videoOf.size) notes.push(`videos:${videoOf.size}`)
    const withVideos = (slides: PresentationSlide[]): PresentationSlide[] =>
      slides.map((s, i) => (videoOf.has(i) ? { ...s, file: videoOf.get(i) } : s))
    const save = (batchId: number): { count: number; made: MadeDeck } => {
      const made: MadeDeck = []
      if (wantWords && words) {
        if (words.kind === 'song') {
          const s = words.song
          const song = saveSong(this.db, { title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: s.tags ?? '', lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide ?? 2, key: s.key }, batchId)
          if (!notes.includes('song')) notes.push('song')
          made.push({ ref: { kind: 'song', songId: song.id }, title: s.title })
        } else {
          const slides = words.slides.map((x) => ({ label: x.label, text: x.text }))
          const id = savePresentation(this.db, { title, source: label, mode: 'words', slides: slides.length === shownNumbers.length ? withVideos(slides) : slides, notes: notesOf }, batchId)
          made.push({ ref: { kind: 'presentation', presentationId: id }, title })
        }
      }
      if (wantPictures) {
        const pics: PresentationSlide[] = pictures.map((file, i) => ({ label: String(i + 1), file }))
        const slides = pictures.length === shownNumbers.length ? withVideos(pics) : pics
        const id = savePresentation(this.db, { title, source: label, mode: 'pictures', slides, notes: pictures.length === notesOf.length ? notesOf : [] }, batchId)
        made.push({ ref: { kind: 'presentation', presentationId: id }, title })
      }
      return { count: made.length, made }
    }
    return { notes, used, save }
  }

  /**
   * Make an MP4 of an old-format video that was inside a presentation file.
   * The bytes go to a temporary file for the converter and are removed again.
   */
  private async convertSlideVideo(bytes: Uint8Array, name: string): Promise<{ file: string } | 'noTool' | 'failed' | 'cannot'> {
    if (!videoHook.convert) return 'cannot'
    if (videoHook.ready && !videoHook.ready()) return 'noTool'
    const ext = (name.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1] ?? 'avi')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-slide-video-'))
    const temp = path.join(dir, `video.${ext}`)
    try {
      fs.writeFileSync(temp, bytes)
      const r = await videoHook.convert(temp)
      if (r.ok) return { file: r.file }
      if (r.reason === 'noTool') return 'noTool'
      console.error('Converting a video from a presentation failed', r.reason, r.detail ?? '')
      return 'failed'
    } catch (e) {
      console.error('Converting a video from a presentation failed', e)
      return 'failed'
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }

  private batch(id: number): ImportBatch {
    const r = this.db.prepare('SELECT * FROM import_batches WHERE id = ?').get(id) as {
      id: number
      kind: ImportKind
      label: string
      count: number
      created_at: string
      undone: number
    }
    return { id: r.id, kind: r.kind, label: r.label, count: r.count, createdAt: r.created_at, undone: !!r.undone }
  }

  batches(): ImportBatch[] {
    const ids = this.db.prepare('SELECT id FROM import_batches ORDER BY id DESC LIMIT 30').all() as { id: number }[]
    return ids.map((r) => this.batch(r.id))
  }

  /** Is this picture or video in any service list? */
  private mediaInUse(id: number): boolean {
    const rows = this.db.prepare("SELECT ref_json FROM service_items WHERE ref_json LIKE '%\"media\"%'").all() as { ref_json: string }[]
    return rows.some((r) => {
      try {
        const ref = JSON.parse(r.ref_json) as ItemRef
        return ref.kind === 'media' && ref.mediaId === id
      } catch {
        return false
      }
    })
  }

  undo(batchId: number): void {
    const r = this.db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId) as
      | { kind: ImportKind; bible_id: string | null; undone: number }
      | undefined
    if (!r || r.undone) return
    if (r.kind === 'bible' && r.bible_id) this.bibles.remove(r.bible_id)
    else {
      // A service list made from a schedule goes too.
      const services = this.setting<Record<string, number | number[]>>('import.batchServices', {})
      for (const id of [services[String(batchId)] ?? []].flat()) deleteService(this.db, id)
      // So do the pictures and videos it added, unless something else uses them now.
      const media = this.setting<Record<string, number[]>>('import.batchMedia', {})[String(batchId)] ?? []
      for (const id of media) if (!this.mediaInUse(id)) removeMedia(this.db, id)
      this.db.prepare('DELETE FROM songs WHERE import_batch_id = ?').run(batchId)
      this.db.prepare('DELETE FROM presentations WHERE import_batch_id = ?').run(batchId)
    }
    this.db.prepare('UPDATE import_batches SET undone = 1 WHERE id = ?').run(batchId)
  }
}

export function readFiles(paths: string[]): { name: string; data: Uint8Array }[] {
  return paths.map((p) => ({ name: p, data: new Uint8Array(fs.readFileSync(p)) }))
}
