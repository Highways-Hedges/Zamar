// More Bible formats: SWORD modules (the zip files CrossWire, Xiphos, BibleTime
// and AndBible use), OpenLP Bible databases (.sqlite) and FreeShow Bibles (.fsb).

import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { unzlibSync } from 'fflate'
import { BOOKS, BOOK_BY_CODE, lookupBookCode, osisToCode } from '../../shared/books'
import type { BibleBookData, BibleData, BibleMeta } from '../bible-file'
import { decodeEntities, decodeText } from './common'
import { SWORD_CANONS } from './sword-canons'

type NamedFile = { name: string; data: Uint8Array }

function abbreviate(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[\p{Lu}\d]/u.test(w))
  const a = words.map((w) => w[0]).join('')
  return (a.length >= 2 ? a : name.slice(0, 4)).toUpperCase()
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim()
}

function sortBooks(books: BibleBookData[]): BibleData['books'] {
  return books
    .filter((b) => BOOK_BY_CODE[b.code] && b.verses.length)
    .map((b) => ({ ...b, verses: [...b.verses].sort((x, y) => x.chapter - y.chapter || x.verse - y.verse) }))
    .sort((a, b) => BOOK_BY_CODE[a.code].num - BOOK_BY_CODE[b.code].num)
}

function done(meta: BibleMeta, books: BibleBookData[]): BibleData {
  const sorted = sortBooks(books)
  if (!sorted.length) throw new Error('No Bible verses were found in this file.')
  if (!meta.name) meta.name = 'Imported Bible'
  if (!meta.abbreviation) meta.abbreviation = abbreviate(meta.name)
  return { meta, books: sorted }
}

// ---------------------------------------------------------------- markup

/**
 * Plain verse text from SWORD's markup: OSIS, GBF or ThML. Notes, cross
 * references and headings are dropped; words inside Strong's tags are kept.
 */
export function cleanVerseMarkup(s: string): string {
  return decodeEntities(
    s
      // OSIS and ThML notes, headings and other readings.
      .replace(/<(note|title|rdg|figure|scripRef)\b[^>]*\/>/gi, '')
      .replace(/<(note|title|rdg|figure|header|scripRef)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      // GBF: footnotes <RF>..<Rf>, titles <TS>..<Ts>, Strong's and morphology <WH1234> <WTN-x>.
      .replace(/<RF>[\s\S]*?<Rf>/g, '')
      .replace(/<TS>[\s\S]*?<Ts>/g, '')
      .replace(/<CM>|<CL>|<br\s*\/?>|<lb\s*\/>|<\/l>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/¶/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------- SWORD

interface SwordConf {
  id: string
  values: Record<string, string>
}

/** A SWORD .conf file: [ModuleName] then Key=Value lines. */
export function parseSwordConf(text: string): SwordConf {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let id = ''
  const values: Record<string, string> = {}
  let last = ''
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    const sec = line.match(/^\[(.+)\]$/)
    if (sec) {
      if (!id) id = sec[1].trim()
      continue
    }
    const m = line.match(/^([\w.]+)\s*=\s*(.*)$/)
    if (m) {
      last = m[1].toLowerCase()
      // Repeated keys (e.g. GlobalOptionFilter) keep the first value.
      if (!(last in values)) values[last] = m[2]
    } else if (last && values[last]?.endsWith('\\')) {
      values[last] = values[last].slice(0, -1) + '\n' + line
    }
  }
  return { id, values }
}

/** The numbering table for a module's Versification line (any letter case), or null when Zamar has none. */
export function swordCanon(versification: string): readonly [string, string] | null {
  const want = versification.trim().toLowerCase()
  const key = Object.keys(SWORD_CANONS).find((k) => k.toLowerCase() === want)
  return key ? SWORD_CANONS[key] : null
}

/** The verse numberings Zamar can read from SWORD modules. */
export const SWORD_NUMBERINGS = Object.keys(SWORD_CANONS)

/**
 * Where each verse sits in SWORD's index files: [book, chapter, verse] per
 * index, for one testament of one numbering. Books Zamar does not show (the
 * deuterocanonical books of Catholic, Luther and similar Bibles) are counted,
 * so the books after them land in the right place, but are left out.
 */
export function swordIndexMap(canon: readonly [string, string], testament: 'ot' | 'nt'): Map<number, [string, number, number]> {
  const map = new Map<number, [string, number, number]>()
  const seen = new Set<string>()
  let offset = 1 // 0 is the module heading, 1 the testament heading
  for (const book of canon[testament === 'ot' ? 0 : 1].split(';')) {
    if (!book) continue
    const [osis, ...counts] = book.split(' ')
    const found = osisToCode(osis)
    const code = found && !seen.has(found) ? found : undefined
    if (code) seen.add(code)
    offset++ // book heading
    for (let c = 1; c <= counts.length; c++) {
      offset++ // chapter heading
      const verses = Number(counts[c - 1])
      if (code) for (let v = 1; v <= verses; v++) map.set(offset + v, [code, c, v])
      offset += verses
    }
  }
  return map
}

const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000
const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)

/** Read one testament of a zText (compressed) module: index number -> text bytes. */
function readZText(bzs: Uint8Array, bzv: Uint8Array, bzz: Uint8Array, four: boolean): Map<number, Uint8Array> {
  const out = new Map<number, Uint8Array>()
  const blocks = new Map<number, Uint8Array>()
  const block = (n: number): Uint8Array | null => {
    if (blocks.has(n)) return blocks.get(n)!
    const at = n * 12
    if (at + 12 > bzs.length) return null
    const offset = u32(bzs, at)
    const size = u32(bzs, at + 4)
    if (!size || offset + size > bzz.length) return null
    let raw: Uint8Array
    try {
      raw = unzlibSync(bzz.subarray(offset, offset + size))
    } catch {
      throw new Error('Part of this Bible module could not be unpacked. It may be damaged.')
    }
    blocks.set(n, raw)
    return raw
  }
  const entry = four ? 12 : 10
  for (let i = 0; i * entry + entry <= bzv.length; i++) {
    const at = i * entry
    const blockNum = u32(bzv, at)
    const start = u32(bzv, at + 4)
    const size = four ? u32(bzv, at + 8) : u16(bzv, at + 8)
    if (!size) continue
    const raw = block(blockNum)
    if (!raw || start + size > raw.length) continue
    out.set(i, raw.subarray(start, start + size))
  }
  return out
}

/** Read one testament of a RawText (uncompressed) module. */
function readRawText(vss: Uint8Array, text: Uint8Array, four: boolean): Map<number, Uint8Array> {
  const out = new Map<number, Uint8Array>()
  const entry = four ? 8 : 6
  for (let i = 0; i * entry + entry <= vss.length; i++) {
    const start = u32(vss, i * entry)
    const size = four ? u32(vss, i * entry + 4) : u16(vss, i * entry + 4)
    if (size && start + size <= text.length) out.set(i, text.subarray(start, start + size))
  }
  return out
}

export function isSwordModule(files: NamedFile[]): boolean {
  return files.some((f) => /(^|\/)mods\.d\/[^/]+\.conf$/i.test(f.name))
}

/** A SWORD Bible module, as the files of its zip (mods.d/*.conf and modules/texts/...). */
export function parseSword(files: NamedFile[]): BibleData {
  const confs = files.filter((f) => /(^|\/)mods\.d\/[^/]+\.conf$/i.test(f.name)).map((f) => parseSwordConf(decodeText(f.data)))
  const isText = (c: SwordConf) => /^(ztext|ztext4|rawtext|rawtext4)$/i.test(c.values.moddrv ?? '')
  const conf = confs.find(isText)
  if (!conf) {
    const kinds = confs.map((c) => c.values.moddrv).filter(Boolean).join(', ')
    throw new Error(`This SWORD module is not a Bible${kinds ? ` (it is ${kinds})` : ''}. Choose a Bible module.`)
  }
  const v = conf.values
  // A CipherKey line (even an empty one) means the text is locked.
  if ('cipherkey' in v) {
    throw new Error('This Bible module is locked (it needs an unlock key from its publisher). Choose an unlocked one.')
  }
  const versification = (v.versification ?? 'KJV').trim()
  const canon = swordCanon(versification)
  if (!canon) {
    throw new Error(`This Bible module uses ${versification} verse numbering, which Zamar cannot read yet. Try the same Bible as an OSIS or Zefania file.`)
  }
  const driver = v.moddrv.toLowerCase()
  const compressed = driver.startsWith('ztext')
  if (compressed && (v.compresstype ?? 'ZIP').toUpperCase() !== 'ZIP') {
    throw new Error(`This Bible module is packed with ${v.compresstype}, which Zamar cannot unpack. Try the OSIS or Zefania version.`)
  }
  const four = driver.endsWith('4')
  const dataPath = (v.datapath ?? '').replace(/^\.\//, '').replace(/\/+$/, '').toLowerCase()
  const inDir = (name: string) => {
    const want = `${dataPath}/${name}`
    return files.find((f) => {
      const n = f.name.replace(/\\/g, '/').toLowerCase()
      return n === want || n.endsWith('/' + want)
    })?.data
  }
  const latin1 = !/utf-?8/i.test(v.encoding ?? '')
  const decoder = new TextDecoder(latin1 ? 'windows-1252' : 'utf-8')
  const byBook = new Map<string, BibleBookData>()
  let found = false
  for (const t of ['ot', 'nt'] as const) {
    let entries: Map<number, Uint8Array> | null = null
    if (compressed) {
      const bzs = inDir(`${t}.bzs`)
      const bzv = inDir(`${t}.bzv`)
      const bzz = inDir(`${t}.bzz`)
      if (bzs && bzv && bzz) entries = readZText(bzs, bzv, bzz, four)
    } else {
      const vss = inDir(`${t}.vss`)
      const text = inDir(t)
      if (vss && text) entries = readRawText(vss, text, four)
    }
    if (!entries) continue
    found = true
    const index = swordIndexMap(canon, t)
    for (const [i, bytes] of entries) {
      const at = index.get(i)
      if (!at) continue
      const text = cleanVerseMarkup(decoder.decode(bytes))
      if (!text) continue
      const [code, chapter, verse] = at
      let b = byBook.get(code)
      if (!b) byBook.set(code, (b = { code, name: BOOK_BY_CODE[code].name, verses: [] }))
      b.verses.push({ chapter, verse, text: tidy(text) })
    }
  }
  if (!found) throw new Error('The Bible text was not found inside this SWORD module. Choose the whole zip file.')
  const name = (v.description ?? '').trim() || conf.id
  return done(
    {
      name,
      abbreviation: (v.abbreviation ?? '').trim() || conf.id,
      language: (v.lang ?? '').trim(),
      copyright: [v.shortcopyright, v.copyright, v.distributionlicense].map((x) => (x ?? '').trim()).find(Boolean) ?? ''
    },
    [...byBook.values()]
  )
}

// ---------------------------------------------------------------- OpenLP

function openSqlite<T>(data: Uint8Array, fn: (db: DatabaseSync) => T): T {
  const file = path.join(os.tmpdir(), `zamar-bible-${randomUUID()}.sqlite`)
  fs.writeFileSync(file, data)
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return fn(db)
  } finally {
    db.close()
    fs.rmSync(file, { force: true })
  }
}

function tableNames(db: DatabaseSync): Set<string> {
  return new Set((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name.toLowerCase()))
}

export function isSqliteData(data: Uint8Array): boolean {
  return data.length > 16 && decodeText(data.subarray(0, 15)) === 'SQLite format 3'
}

/** Is this SQLite file an OpenLP Bible (tables book, verse and metadata)? */
export function isOpenLpBible(data: Uint8Array): boolean {
  if (!isSqliteData(data)) return false
  try {
    return openSqlite(data, (db) => {
      const t = tableNames(db)
      return t.has('book') && t.has('verse') && t.has('metadata')
    })
  } catch {
    return false
  }
}

/** An OpenLP Bible database (one .sqlite file per Bible). */
export function parseOpenLpBible(data: Uint8Array, fileName = ''): BibleData {
  return openSqlite(data, (db) => {
    const t = tableNames(db)
    if (!t.has('book') || !t.has('verse')) throw new Error('This is not an OpenLP Bible database.')
    const meta: Record<string, string> = {}
    if (t.has('metadata')) {
      for (const r of db.prepare('SELECT key, value FROM metadata').all() as { key: string; value: unknown }[]) meta[String(r.key).toLowerCase()] = String(r.value ?? '')
    }
    const books = new Map<number, BibleBookData>()
    for (const r of db.prepare('SELECT * FROM book').all() as Record<string, unknown>[]) {
      const ref = Number(r.book_reference_id)
      const name = String(r.name ?? '')
      const code = (ref >= 1 && ref <= 66 ? BOOKS[ref - 1].code : undefined) ?? lookupBookCode(name)
      if (code) books.set(Number(r.id), { code, name: name || BOOK_BY_CODE[code].name, verses: [] })
    }
    for (const r of db.prepare('SELECT book_id, chapter, verse, text FROM verse').all() as { book_id: number; chapter: number; verse: number; text: unknown }[]) {
      const b = books.get(Number(r.book_id))
      const text = tidy(cleanVerseMarkup(String(r.text ?? '')))
      if (b && text && r.chapter && r.verse) b.verses.push({ chapter: Number(r.chapter), verse: Number(r.verse), text })
    }
    const name = (meta.name || fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')).trim()
    return done(
      { name, abbreviation: (meta.abbreviation ?? '').trim(), language: (meta.language ?? meta.language_id ?? '').trim(), copyright: [meta.copyright, meta.permissions].filter(Boolean).join(' ').trim() },
      [...books.values()]
    )
  })
}

// ---------------------------------------------------------------- FreeShow

interface FsbVerse {
  number?: number | string
  id?: number | string
  text?: string
  value?: string
}
interface FsbChapter {
  number?: number | string
  verses?: FsbVerse[]
}
interface FsbBook {
  number?: number | string
  name?: string
  abbreviation?: string
  chapters?: FsbChapter[]
}
interface Fsb {
  name?: string
  metadata?: Record<string, unknown>
  books?: FsbBook[]
}

function fsbObject(text: string): Fsb | null {
  try {
    const json = JSON.parse(text.replace(/^\uFEFF/, '')) as unknown
    const obj = (Array.isArray(json) ? json.find((x) => x && typeof x === 'object' && 'books' in x) : json) as Fsb | undefined
    return obj && Array.isArray(obj.books) ? obj : null
  } catch {
    return null
  }
}

export function isFreeShowBible(f: NamedFile): boolean {
  if (/\.fsb$/i.test(f.name)) return true
  if (!/\.json$/i.test(f.name)) return false
  return !!fsbObject(decodeText(f.data))
}

/** A FreeShow Bible (.fsb): JSON with books, chapters and verses. */
export function parseFreeShowBible(text: string, fileName = ''): BibleData {
  const bible = fsbObject(text)
  if (!bible) throw new Error('This is not a FreeShow Bible file.')
  const m = bible.metadata ?? {}
  const s = (k: string) => (typeof m[k] === 'string' ? (m[k] as string).trim() : '')
  const books: BibleBookData[] = []
  bible.books!.forEach((b, i) => {
    const num = Number(b.number) || i + 1
    const code = (num >= 1 && num <= 66 ? BOOKS[num - 1].code : undefined) ?? lookupBookCode(b.name ?? '') ?? osisToCode(b.abbreviation ?? '')
    if (!code) return
    const verses: BibleBookData['verses'] = []
    ;(b.chapters ?? []).forEach((c, ci) => {
      const chapter = Number(c.number) || ci + 1
      ;(c.verses ?? []).forEach((v, vi) => {
        const verse = Number(v.number ?? v.id) || vi + 1
        const text = tidy(cleanVerseMarkup(String(v.text ?? v.value ?? '')))
        if (text) verses.push({ chapter, verse, text })
      })
    })
    books.push({ code, name: (b.name ?? '').trim() || BOOK_BY_CODE[code].name, verses })
  })
  const name = (bible.name ?? '').trim() || s('title') || fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  return done({ name, abbreviation: s('abbreviation') || s('identifier'), language: s('language'), copyright: s('copyright') }, books)
}

// ---------------------------------------------------------------- choose

/**
 * The Bible in these files, when they are a SWORD module, an OpenLP Bible or a
 * FreeShow Bible. Null when they are some other kind (OSIS, Zefania, USFM...).
 */
export function parseOtherBible(files: NamedFile[]): BibleData | null {
  if (isSwordModule(files)) return parseSword(files)
  const sqlite = files.find((f) => isSqliteData(f.data))
  if (sqlite) return parseOpenLpBible(sqlite.data, sqlite.name)
  const fsb = files.find(isFreeShowBible)
  if (fsb) return parseFreeShowBible(decodeText(fsb.data), fsb.name)
  return null
}
