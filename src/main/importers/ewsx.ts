// EasyWorship schedules (.ewsx). An .ewsx file is a zip holding a small SQLite
// database (usually main.db) and the schedule's pictures and videos. The
// database has one row per schedule item ("presentation") and the words of
// each song, as RTF, either on the item itself or on its slides. Table and
// column names differ a little between EasyWorship versions, so this reader
// looks for the shapes it needs instead of fixed names, and explains clearly
// when it cannot find them.

import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { unzipSync } from 'fflate'
import { cleanPastedLyrics, parseHeader } from '../../shared/song'
import { baseName, decodeText, emptySong, tidySpaces, type ParsedSong } from './common'
import { rtfToText } from './apps'

export interface EwSchedule {
  /** The schedule's name, from its file name. */
  name: string
  songs: ParsedSong[]
  /** The schedule in order: an index into songs for each song item (a song may appear twice). */
  order: number[]
  /** Items that are not songs (Bible passages, videos, pictures) and were left out. */
  skipped: string[]
}

type Row = Record<string, unknown>

const NOT_A_SONG = /scripture|bible|media|video|image|picture|audio|sound|web|feed|pdf|powerpoint|presentation_file|dvd|camera/i

function q(name: string): string {
  return `"${name.replace(/"/g, '""')}"`
}

function columns(db: DatabaseSync, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${q(table)})`).all() as { name: string }[]).map((r) => r.name)
}

function pick(cols: string[], ...names: string[]): string | undefined {
  const lower = cols.map((c) => c.toLowerCase())
  for (const n of names) {
    const i = lower.indexOf(n)
    if (i >= 0) return cols[i]
  }
  return undefined
}

function text(v: unknown): string {
  if (v == null) return ''
  if (v instanceof Uint8Array) return decodeText(v)
  return String(v)
}

const ORDER_COLS = ['order_index', 'sort_order', 'display_order', 'position', 'order', 'sequence', 'idx', 'slide_index', 'item_order', 'ordinal']
const TITLE_COLS = ['title', 'name', 'song_title', 'caption']

function orderBy(cols: string[]): string {
  const o = pick(cols, ...ORDER_COLS)
  return o ? `ORDER BY ${q(o)}, rowid` : 'ORDER BY rowid'
}

/** A column whose values are RTF (or long text) in this table. */
function wordsColumn(db: DatabaseSync, table: string, cols: string[]): string | undefined {
  const named = pick(cols, 'words', 'rtf', 'rtf_content', 'content', 'text', 'lyrics', 'body')
  const candidates = named ? [named, ...cols.filter((c) => c !== named)] : cols
  for (const c of candidates) {
    try {
      const rows = db.prepare(`SELECT ${q(c)} AS v FROM ${q(table)} WHERE ${q(c)} IS NOT NULL LIMIT 20`).all() as { v: unknown }[]
      if (rows.some((r) => text(r.v).trimStart().startsWith('{\\rtf'))) return c
    } catch {
      // not readable: try the next column
    }
  }
  return named && /^(words|lyrics)$/i.test(named) ? named : undefined
}

function lyricsOf(parts: { label: string; rtf: string }[]): string {
  const blocks = parts
    .map((p) => {
      const body = rtfToText(p.rtf).replace(/\u2028|\u2029/g, '\n').trim()
      if (!body) return ''
      const label = p.label.trim()
      // Slide titles like "Verse 1" or "Chorus" become section headers.
      return label && parseHeader(label) && !parseHeader(body.split('\n')[0]) ? `${label}\n${body}` : body
    })
    .filter(Boolean)
  return cleanPastedLyrics(blocks.join('\n\n')).text
}

function readSchedule(db: DatabaseSync): { songs: { song: ParsedSong; key: string }[]; skipped: string[] } {
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name)
  const lower = new Map(tables.map((t) => [t.toLowerCase(), t]))
  const itemTable = ['presentation', 'presentations', 'schedule_item', 'schedule_items', 'item', 'items', 'song', 'songs'].map((n) => lower.get(n)).find(Boolean)
  if (!itemTable) {
    throw new Error(`Zamar could not find the songs in this EasyWorship schedule (tables: ${tables.join(', ') || 'none'}). Please send this file to the Zamar team so we can add it.`)
  }
  const itemCols = columns(db, itemTable)
  const titleCol = pick(itemCols, ...TITLE_COLS)
  if (!titleCol) throw new Error(`This EasyWorship schedule has no song titles that Zamar can read (table ${itemTable}).`)
  const typeCol = pick(itemCols, 'presentation_type', 'type', 'kind', 'item_type', 'content_type')
  const ownWords = wordsColumn(db, itemTable, itemCols)
  const fkNames = [`${itemTable.toLowerCase().replace(/s$/, '')}_id`, 'presentation_id', 'item_id', 'song_id', 'schedule_item_id', 'parent_id']

  // Slides that belong to an item, and maybe text elements that belong to a slide.
  let slideTable: string | undefined
  let slideFk: string | undefined
  let slideCols: string[] = []
  let slideWords: string | undefined
  let elementTable: string | undefined
  let elementFk: string | undefined
  let elementCols: string[] = []
  let elementWords: string | undefined
  if (!ownWords) {
    // Words on the slides of an item, or on the text elements of each slide.
    search: for (const t of tables) {
      if (t === itemTable) continue
      const cols = columns(db, t)
      const fk = pick(cols, ...fkNames)
      if (!fk) continue
      const w = wordsColumn(db, t, cols)
      if (w) {
        ;[slideTable, slideFk, slideCols, slideWords] = [t, fk, cols, w]
        break
      }
      const slideFkNames = [`${t.toLowerCase().replace(/s$/, '')}_id`, 'slide_id']
      for (const e of tables) {
        if (e === itemTable || e === t) continue
        const eCols = columns(db, e)
        const efk = pick(eCols, ...slideFkNames)
        const ew = efk ? wordsColumn(db, e, eCols) : undefined
        if (efk && ew) {
          ;[slideTable, slideFk, slideCols] = [t, fk, cols]
          ;[elementTable, elementFk, elementCols, elementWords] = [e, efk, eCols, ew]
          break search
        }
      }
    }
    if (!slideWords && !elementWords) {
      throw new Error(`Zamar could not find the song words in this EasyWorship schedule (tables: ${tables.join(', ')}). Please send this file to the Zamar team so we can add it.`)
    }
  }

  const songs: { song: ParsedSong; key: string }[] = []
  const skipped: string[] = []
  const items = db.prepare(`SELECT rowid AS zamar_rowid, * FROM ${q(itemTable)} ${orderBy(itemCols)}`).all() as Row[]
  const idCol = pick(itemCols, 'id', `${itemTable.toLowerCase()}_id`)
  for (const it of items) {
    const title = tidySpaces(text(it[titleCol]))
    const type = typeCol ? text(it[typeCol]) : ''
    if (type && Number.isNaN(Number(type)) && NOT_A_SONG.test(type)) {
      skipped.push(title || type)
      continue
    }
    const id = idCol ? it[idCol] : it.zamar_rowid
    let parts: { label: string; rtf: string }[] = []
    if (ownWords) parts = [{ label: '', rtf: text(it[ownWords]) }]
    else if (slideTable && slideFk) {
      const slides = db.prepare(`SELECT rowid AS zamar_rowid, * FROM ${q(slideTable)} WHERE ${q(slideFk)} = ? ${orderBy(slideCols)}`).all(id as number) as Row[]
      const slideTitle = pick(slideCols, ...TITLE_COLS, 'label')
      const slideId = pick(slideCols, 'id', `${slideTable.toLowerCase()}_id`)
      for (const s of slides) {
        const label = slideTitle ? text(s[slideTitle]) : ''
        if (slideWords) parts.push({ label, rtf: text(s[slideWords]) })
        else if (elementTable && elementFk && elementWords) {
          const els = db.prepare(`SELECT * FROM ${q(elementTable)} WHERE ${q(elementFk)} = ? ${orderBy(elementCols)}`).all((slideId ? s[slideId] : s.zamar_rowid) as number) as Row[]
          const rtf = els.map((e) => text(e[elementWords!])).filter((x) => x.trim())
          if (rtf.length) parts.push({ label, rtf: rtf.map((r) => rtfToText(r)).join('\n') })
        }
      }
    }
    const lyrics = lyricsOf(parts)
    if (!lyrics.trim()) {
      skipped.push(title || `Item ${songs.length + skipped.length + 1}`)
      continue
    }
    const song = emptySong()
    song.title = title || lyrics.split('\n').find((l) => l.trim() && !parseHeader(l)) || 'Untitled song'
    song.lyrics = lyrics
    const col = (...n: string[]) => {
      const c = pick(itemCols, ...n)
      return c ? tidySpaces(text(it[c])) : ''
    }
    song.author = col('author', 'authors', 'artist')
    song.copyright = col('copyright', 'copyright_info')
    song.ccli = col('reference_number', 'ccli_number', 'ccli', 'song_number')
    songs.push({ song, key: `${song.title}\n${song.lyrics}` })
  }
  return { songs, skipped }
}

/** Read an EasyWorship schedule (.ewsx): its songs, and the order they are used in. */
export function parseEasyWorshipSchedule(data: Uint8Array, fileName: string): EwSchedule {
  let dbs: Uint8Array[] = []
  const isDb = (b: Uint8Array) => b.length > 16 && decodeText(b.subarray(0, 15)) === 'SQLite format 3'
  if (isDb(data)) dbs = [data]
  else {
    let files: Record<string, Uint8Array>
    try {
      files = unzipSync(data)
    } catch {
      throw new Error('This EasyWorship schedule could not be opened. Zamar reads schedules from EasyWorship 6.1 and 7 (.ewsx).')
    }
    const names = Object.keys(files).filter((n) => isDb(files[n]))
    // main.db first, then any other database.
    names.sort((a, b) => Number(/main\.db$/i.test(b)) - Number(/main\.db$/i.test(a)))
    dbs = names.map((n) => files[n])
  }
  if (!dbs.length) throw new Error('There is no schedule inside this EasyWorship file.')
  let lastError: unknown = null
  for (const bytes of dbs) {
    const file = path.join(os.tmpdir(), `zamar-ewsx-${randomUUID()}.db`)
    fs.writeFileSync(file, bytes)
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      const { songs, skipped } = readSchedule(db)
      const unique: ParsedSong[] = []
      const index = new Map<string, number>()
      const order: number[] = []
      for (const s of songs) {
        if (!index.has(s.key)) {
          index.set(s.key, unique.length)
          unique.push(s.song)
        }
        order.push(index.get(s.key)!)
      }
      return { name: baseName(fileName), songs: unique, order, skipped }
    } catch (e) {
      lastError = e
    } finally {
      db.close()
      fs.rmSync(file, { force: true })
    }
  }
  throw lastError instanceof Error ? lastError : new Error('This EasyWorship schedule could not be read.')
}
