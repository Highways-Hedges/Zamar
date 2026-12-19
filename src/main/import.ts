// Import flow: read files, show a preview with duplicates, save chosen items
// as one batch that can be undone in one click.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ImportBatch, ImportKind, ImportPreview, ImportPreviewSong } from '../shared/types'
import { parseSections } from '../shared/song'
import { decodeText, type ParsedSong } from './importers/common'
import { parsePlainText, parseSongFile } from './importers/songs'
import { parseBibleFiles, unzipFiles } from './importers/bibles'
import { bibleStats, writeBibleFile, type BibleData } from './bible-file'
import { duplicateKey, existingDuplicateKeys, saveSong } from './songs'
import type { BibleStore } from './bibles'

interface Pending {
  preview: ImportPreview
  songs: (ParsedSong | null)[]
  bible?: BibleData
}

export class Importer {
  private pending = new Map<string, Pending>()

  constructor(
    private db: DatabaseSync,
    private bibles: BibleStore
  ) {}

  previewSongs(files: { name: string; data: Uint8Array }[]): ImportPreview {
    const expanded = files.flatMap((f) => (/\.zip$/i.test(f.name) ? unzipFiles(f.data) : [f]))
    const existing = existingDuplicateKeys(this.db)
    const seen = new Set<string>()
    const songs: (ParsedSong | null)[] = []
    const rows: ImportPreviewSong[] = []
    for (const f of expanded) {
      const name = path.basename(f.name)
      try {
        const s = parseSongFile(name, decodeText(f.data))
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
          sourceFile: name
        })
        songs.push(s)
      } catch (e) {
        rows.push({
          key: songs.length,
          title: name,
          sections: '',
          copyright: '',
          status: 'error',
          message: e instanceof Error ? e.message : String(e),
          sourceFile: name
        })
        songs.push(null)
      }
    }
    return this.store({ id: randomUUID(), kind: 'songs', files: files.map((f) => path.basename(f.name)), songs: rows, errors: [] }, songs)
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

  commit(previewId: string, keys: number[]): ImportBatch {
    const p = this.pending.get(previewId)
    if (!p) throw new Error('This import has expired. Please choose the files again.')
    this.pending.delete(previewId)
    const label = p.preview.files.length === 1 ? p.preview.files[0] : `${p.preview.files.length} files`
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
          { title: s.title, author: s.author, copyright: s.copyright, ccli: s.ccli, tags: '', lyrics: s.lyrics, arrangement: s.arrangement, linesPerSlide: 2 },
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
    else this.db.prepare('DELETE FROM songs WHERE import_batch_id = ?').run(batchId)
    this.db.prepare('UPDATE import_batches SET undone = 1 WHERE id = ?').run(batchId)
  }
}

export function readFiles(paths: string[]): { name: string; data: Uint8Array }[] {
  return paths.map((p) => ({ name: p, data: new Uint8Array(fs.readFileSync(p)) }))
}
