// One SQLite file per Bible translation. This module has no Electron imports,
// so the build script that prepares the bundled Bibles can use it too.

import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import { BOOK_BY_CODE } from '../shared/books'

export interface BibleMeta {
  name: string
  abbreviation: string
  language: string
  copyright: string
  source?: string
}

export interface BibleBookData {
  code: string
  name: string
  verses: { chapter: number; verse: number; text: string }[]
}

export interface BibleData {
  meta: BibleMeta
  books: BibleBookData[]
}

export const BIBLE_EXT = '.zbible'

export function bibleStats(data: BibleData): { books: number; verses: number } {
  return { books: data.books.length, verses: data.books.reduce((n, b) => n + b.verses.length, 0) }
}

export function writeBibleFile(file: string, data: BibleData): void {
  if (fs.existsSync(file)) fs.rmSync(file)
  const db = new DatabaseSync(file)
  try {
    db.exec(`
      PRAGMA journal_mode = DELETE;
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE books (code TEXT PRIMARY KEY, num INTEGER NOT NULL, name TEXT NOT NULL, chapters INTEGER NOT NULL);
      CREATE TABLE verses (id INTEGER PRIMARY KEY, book TEXT NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL);
      CREATE UNIQUE INDEX verses_ref ON verses(book, chapter, verse);
      CREATE VIRTUAL TABLE verses_fts USING fts5(text, content='verses', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
    `)
    db.exec('BEGIN')
    const meta = db.prepare('INSERT INTO meta(key, value) VALUES (?, ?)')
    meta.run('format', '1')
    for (const [k, v] of Object.entries(data.meta)) if (v !== undefined) meta.run(k, String(v))
    const book = db.prepare('INSERT INTO books(code, num, name, chapters) VALUES (?, ?, ?, ?)')
    const verse = db.prepare('INSERT OR REPLACE INTO verses(book, chapter, verse, text) VALUES (?, ?, ?, ?)')
    const sorted = [...data.books].sort((a, b) => (BOOK_BY_CODE[a.code]?.num ?? 99) - (BOOK_BY_CODE[b.code]?.num ?? 99))
    sorted.forEach((b, i) => {
      if (!b.verses.length) return
      const chapters = Math.max(...b.verses.map((v) => v.chapter))
      book.run(b.code, BOOK_BY_CODE[b.code]?.num ?? 100 + i, b.name || BOOK_BY_CODE[b.code]?.name || b.code, chapters)
      for (const v of b.verses) {
        const text = v.text.replace(/\s+/g, ' ').trim()
        if (text) verse.run(b.code, v.chapter, v.verse, text)
      }
    })
    db.exec("INSERT INTO verses_fts(verses_fts) VALUES ('rebuild')")
    db.exec('COMMIT')
    db.exec('VACUUM')
  } finally {
    db.close()
  }
}
