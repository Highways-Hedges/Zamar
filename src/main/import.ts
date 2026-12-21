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
import { bibleStats, writeBibleFile, type BibleData } from './bible-file'
import { duplicateKey, existingDuplicateKeys, saveSong } from './songs'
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
}

interface Pending {
  preview: ImportPreview
  songs: (ParsedSong | null)[]
  bible?: BibleData
  presentation?: PendingPresentation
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
    const expanded = files.flatMap((f) => (/\.zip$/i.test(f.name) ? unzipFiles(f.data) : [f]))
    const rows: Row[] = expanded.map((f) => {
      const name = path.basename(f.name)
      try {
        if (/\.docx$/i.test(name)) return { name, song: parseDocxSong(f.data, name) }
        return { name, song: parseSongFile(name, decodeText(f.data)) }
      } catch (e) {
        return { name, error: e instanceof Error ? e.message : String(e) }
      }
    })
    return this.songPreview(files, rows)
  }

  /** Songs from other worship programs (OpenLP, FreeShow, EasyWorship, ProPresenter). */
  previewApps(files: { name: string; data: Uint8Array }[]): ImportPreview {
    const rows: Row[] = []
    for (const r of parseAppFiles(files)) {
      if (r.error) rows.push({ name: r.name, error: r.error })
      else if (!r.songs.length) rows.push({ name: r.name, error: 'No songs were found in this file.' })
      else for (const song of r.songs) rows.push({ name: r.name, song })
    }
    return this.songPreview(files, rows)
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
          title: s.title,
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
      remembered
    }
    if (preview.presentation.words.kind === 'none') {
      remembered.words = false
      remembered.pictures = tools.length > 0
    }
    if (!tools.length) {
      remembered.pictures = false
      remembered.words = true
    }
    this.pending.set(preview.id, { preview, songs: [], presentation: { file, ext, deck, words, tools, hash } })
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
    const chosen = keys.map((k) => p.songs[k]).filter((s): s is ParsedSong => !!s)
    this.db.exec('BEGIN')
    try {
      const res = this.db.prepare('INSERT INTO import_batches(kind, label, count) VALUES (?, ?, ?)').run('songs', label, chosen.length)
      const batchId = Number(res.lastInsertRowid)
      for (const s of chosen) {
        saveSong(
          this.db,
          { title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: '', lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide ?? 2, key: s.key },
          batchId
        )
      }
      this.db.exec('COMMIT')
      return this.batch(batchId)
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  private async commitPresentation(
    pp: PendingPresentation,
    label: string,
    options: ImportOptions,
    onProgress?: (done: number, total: number) => void
  ): Promise<ImportBatch> {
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
    this.rememberChoice(pp.hash, { words: wantWords, pictures: wantPictures })

    const notesOf = pp.deck ? pp.deck.slides.filter((s) => !s.hidden).map((s) => s.notes) : []
    const words = pp.words
    const title = words ? (words.kind === 'song' ? words.song.title : words.title) : path.basename(pp.file).replace(/\.[^.]+$/, '')
    this.db.exec('BEGIN')
    try {
      const res = this.db.prepare('INSERT INTO import_batches(kind, label, count) VALUES (?, ?, ?)').run('presentation', label, 0)
      const batchId = Number(res.lastInsertRowid)
      let count = 0
      if (wantWords && words) {
        if (words.kind === 'song') {
          const s = words.song
          saveSong(this.db, { title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: '', lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: s.linesPerSlide ?? 2, key: s.key }, batchId)
          notes.push('song')
        } else {
          savePresentation(this.db, { title, source: label, mode: 'words', slides: words.slides.map((x) => ({ label: x.label, text: x.text })), notes: notesOf }, batchId)
        }
        count++
      }
      if (wantPictures) {
        const slides: PresentationSlide[] = pictures.map((file, i) => ({ label: String(i + 1), file }))
        savePresentation(this.db, { title, source: label, mode: 'pictures', slides, notes: pictures.length === notesOf.length ? notesOf : [] }, batchId)
        count++
      }
      this.db.prepare('UPDATE import_batches SET count = ? WHERE id = ?').run(count, batchId)
      this.db.exec('COMMIT')
      return { ...this.batch(batchId), tool: used, notes }
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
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

  undo(batchId: number): void {
    const r = this.db.prepare('SELECT * FROM import_batches WHERE id = ?').get(batchId) as
      | { kind: ImportKind; bible_id: string | null; undone: number }
      | undefined
    if (!r || r.undone) return
    if (r.kind === 'bible' && r.bible_id) this.bibles.remove(r.bible_id)
    else {
      this.db.prepare('DELETE FROM songs WHERE import_batch_id = ?').run(batchId)
      this.db.prepare('DELETE FROM presentations WHERE import_batch_id = ?').run(batchId)
    }
    this.db.prepare('UPDATE import_batches SET undone = 1 WHERE id = ?').run(batchId)
  }
}

export function readFiles(paths: string[]): { name: string; data: Uint8Array }[] {
  return paths.map((p) => ({ name: p, data: new Uint8Array(fs.readFileSync(p)) }))
}
