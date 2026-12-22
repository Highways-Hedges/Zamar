import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import type { BibleInfo, BibleQueryResult } from '../shared/types'
import type { Verse } from '../shared/bible'
import { parseReference, formatReference, type ParsedRef, type ParseOptions } from '../shared/reference'
import { BIBLE_EXT } from './bible-file'
import { fold, foldMarks, MARKED_SCRIPT } from './songs'

interface OpenBible {
  info: BibleInfo
  db: DatabaseSync
  file: string
  verseCounts: Map<string, number>
}

export class BibleStore {
  private open = new Map<string, OpenBible>()

  constructor(
    private bundledDir: string | null,
    private libraryDir: string
  ) {
    this.refresh()
  }

  refresh(): void {
    for (const b of this.open.values()) b.db.close()
    this.open.clear()
    const add = (dir: string, bundled: boolean) => {
      if (!dir || !fs.existsSync(dir)) return
      for (const f of fs.readdirSync(dir).sort()) {
        if (!f.endsWith(BIBLE_EXT)) continue
        const id = (bundled ? '' : 'my-') + path.basename(f, BIBLE_EXT)
        try {
          this.load(id, path.join(dir, f), bundled)
        } catch (e) {
          console.error('Could not open Bible', f, e)
        }
      }
    }
    if (this.bundledDir) add(this.bundledDir, true)
    add(this.libraryDir, false)
  }

  private load(id: string, file: string, bundled: boolean): void {
    const db = new DatabaseSync(file, { readOnly: true })
    const meta = Object.fromEntries(
      (db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]).map((r) => [r.key, r.value])
    )
    const books = db.prepare('SELECT code, name, chapters FROM books ORDER BY num').all() as BibleInfo['books']
    const counts = new Map<string, number>()
    for (const r of db.prepare('SELECT book, chapter, MAX(verse) AS n FROM verses GROUP BY book, chapter').all() as {
      book: string
      chapter: number
      n: number
    }[])
      counts.set(`${r.book}.${r.chapter}`, r.n)
    this.open.set(id, {
      info: {
        id,
        name: meta.name ?? id,
        abbreviation: meta.abbreviation ?? id.toUpperCase(),
        language: meta.language ?? '',
        copyright: meta.copyright ?? '',
        bundled,
        books
      },
      db,
      file,
      verseCounts: counts
    })
  }

  list(): BibleInfo[] {
    return [...this.open.values()].map((b) => b.info)
  }

  get(id: string): BibleInfo | undefined {
    return this.open.get(id)?.info
  }

  private options(b: OpenBible): ParseOptions {
    return {
      extraNames: b.info.books.map((x) => ({ code: x.code, name: x.name })),
      availableBooks: b.info.books.map((x) => x.code),
      chapterCount: (book) => b.info.books.find((x) => x.code === book)?.chapters ?? 0,
      verseCount: (book, ch) => b.verseCounts.get(`${book}.${ch}`) ?? 0
    }
  }

  bookName(id: string, code: string): string {
    return this.open.get(id)?.info.books.find((b) => b.code === code)?.name ?? code
  }

  label(id: string, ref: ParsedRef): string {
    return formatReference(ref, this.bookName(id, ref.book))
  }

  verses(id: string, ref: ParsedRef): Verse[] {
    const b = this.open.get(id)
    if (!b) return []
    const c1 = ref.chapter
    const c2 = ref.chapterEnd ?? ref.chapter
    const v1 = ref.verseStart ?? 1
    const v2 = ref.verseEnd ?? (ref.chapterEnd === undefined && ref.verseStart !== undefined ? ref.verseStart : 9999)
    return b.db
      .prepare(
        `SELECT book, chapter, verse, text FROM verses WHERE book = ?
         AND (chapter > ? OR (chapter = ? AND verse >= ?))
         AND (chapter < ? OR (chapter = ? AND verse <= ?))
         ORDER BY chapter, verse`
      )
      .all(ref.book, c1, c1, v1, c2, c2, v2) as unknown as Verse[]
  }

  query(id: string, q: string): BibleQueryResult {
    const b = this.open.get(id)
    if (!b) return { kind: 'none', message: 'That Bible is not available.' }
    const text = q.trim()
    if (!text) return { kind: 'none', message: '' }
    const ref = parseReference(text, this.options(b))
    if (ref) {
      const verses = this.verses(id, ref)
      if (verses.length) return { kind: 'passage', bibleId: id, ref, label: this.label(id, ref), verses }
    }
    const tokens = fold(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length > 1 && !/^\d+$/.test(t))
    if (!tokens.length) return { kind: 'none', message: 'No verse found. Try a reference like John 3:16.' }
    const match = tokens.map((t) => `"${t}"*`).join(' ')
    const rows = b.db
      .prepare(
        `SELECT v.book, v.chapter, v.verse, v.text FROM verses_fts f JOIN verses v ON v.id = f.rowid
         WHERE verses_fts MATCH ? ORDER BY rank LIMIT 60`
      )
      .all(match) as unknown as Verse[]
    // The search index splits Arabic, Urdu and Hebrew words at their vowel marks, so words typed
    // without the marks miss verses written with them (and the other way round). For those
    // scripts, also read through the verses, comparing without the marks.
    if (MARKED_SCRIPT.test(text) && rows.length < 60) {
      const want = foldMarks(text)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length > 1 && !/^\d+$/.test(t))
      const seen = new Set(rows.map((r) => `${r.book} ${r.chapter} ${r.verse}`))
      if (want.length) {
        for (const r of b.db.prepare('SELECT book, chapter, verse, text FROM verses').iterate() as unknown as Iterable<Verse>) {
          if (seen.has(`${r.book} ${r.chapter} ${r.verse}`)) continue
          const hay = foldMarks(r.text)
          if (want.every((t) => hay.includes(t))) rows.push(r)
          if (rows.length >= 60) break
        }
      }
    }
    if (!rows.length) return { kind: 'none', message: 'No verse found with those words.' }
    // Keep Bible order so results read naturally.
    const order = new Map(b.info.books.map((x, i) => [x.code, i]))
    rows.sort((x, y) => (order.get(x.book)! - order.get(y.book)!) || x.chapter - y.chapter || x.verse - y.verse)
    return {
      kind: 'search',
      bibleId: id,
      hits: rows.map((r) => {
        const ref: ParsedRef = { book: r.book, chapter: r.chapter, verseStart: r.verse }
        return { ref, label: this.label(id, ref), text: r.text }
      })
    }
  }

  /** Book names and chapter and verse counts of one Bible, for spotting references in speech. */
  parseOptions(id: string): ParseOptions | null {
    const b = this.open.get(id)
    return b ? this.options(b) : null
  }

  /** Verses with any of the words of a full-text query, best match first (for quoted verses heard). */
  searchAny(id: string, match: string, limit = 20): Verse[] {
    const b = this.open.get(id)
    if (!b) return []
    try {
      return b.db
        .prepare(
          `SELECT v.book, v.chapter, v.verse, v.text FROM verses_fts f JOIN verses v ON v.id = f.rowid
           WHERE verses_fts MATCH ? ORDER BY rank LIMIT ?`
        )
        .all(match, limit) as unknown as Verse[]
    } catch {
      return []
    }
  }

  remove(id: string): void {
    const b = this.open.get(id)
    if (!b || b.info.bundled) return
    b.db.close()
    this.open.delete(id)
    fs.rmSync(b.file, { force: true })
  }

  /** A free id for a new Bible file in the library, based on its abbreviation. */
  newFileFor(abbreviation: string): { id: string; file: string } {
    const base = abbreviation.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bible'
    let name = base
    let n = 2
    while (fs.existsSync(path.join(this.libraryDir, name + BIBLE_EXT))) name = `${base}-${n++}`
    return { id: 'my-' + name, file: path.join(this.libraryDir, name + BIBLE_EXT) }
  }

  closeAll(): void {
    for (const b of this.open.values()) b.db.close()
    this.open.clear()
  }
}
