// Bible importers: OSIS XML, Zefania XML and USFM (single file, several files, or a zip of books).
// SWORD modules, OpenLP and FreeShow Bibles are in bible-more.ts.

import { unzipSync } from 'fflate'
import { BOOKS, BOOK_BY_CODE, lookupBookCode, osisToCode } from '../../shared/books'
import type { BibleBookData, BibleData, BibleMeta } from '../bible-file'
import { decodeText, walkXml } from './common'
import { parseOtherBible } from './bible-more'

type VerseMap = Map<string, Map<string, string>> // book -> "c.v" -> text

function addVerse(map: VerseMap, book: string, chapter: number, verse: number, text: string): void {
  if (!book || !chapter || !verse) return
  let b = map.get(book)
  if (!b) map.set(book, (b = new Map()))
  const key = `${chapter}.${verse}`
  b.set(key, ((b.get(key) ?? '') + ' ' + text).trim())
}

function toBooks(map: VerseMap, names: Map<string, string>): BibleBookData[] {
  const books: BibleBookData[] = []
  for (const [code, verses] of map) {
    const list = [...verses.entries()]
      .map(([k, text]) => {
        const [c, v] = k.split('.').map(Number)
        return { chapter: c, verse: v, text: text.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim() }
      })
      .filter((v) => v.text)
      .sort((a, b) => a.chapter - b.chapter || a.verse - b.verse)
    if (list.length) books.push({ code, name: names.get(code) || BOOK_BY_CODE[code]?.name || code, verses: list })
  }
  books.sort((a, b) => (BOOK_BY_CODE[a.code]?.num ?? 999) - (BOOK_BY_CODE[b.code]?.num ?? 999))
  return books
}

function finish(meta: BibleMeta, map: VerseMap, names: Map<string, string>): BibleData {
  const books = toBooks(map, names).filter((b) => BOOK_BY_CODE[b.code])
  if (!books.length) throw new Error('No Bible verses were found in this file.')
  return { meta, books }
}

// ---------------------------------------------------------------- OSIS

const OSIS_SKIP = new Set(['note', 'title', 'reference', 'header', 'rdg', 'figure', 'milestone'])

export function parseOsis(xml: string): BibleData {
  if (!/<osis[\s>]/i.test(xml) && !/<osisText/i.test(xml)) throw new Error('This is not an OSIS Bible file.')
  const map: VerseMap = new Map()
  const meta: BibleMeta = { name: '', abbreviation: '', language: '', copyright: '' }
  let current: { book: string; chapter: number; verse: number } | null = null
  let skipDepth = 0
  const skipStack: string[] = []
  let inHeaderField: string | null = null
  let inWork = false

  walkXml(
    xml,
    (t) => {
      if (t.name === 'osisText' && !t.closing) {
        meta.language = t.attrs['xml:lang'] ?? t.attrs.lang ?? ''
        meta.abbreviation = t.attrs.osisIDWork ?? ''
      }
      if (t.name === 'work') inWork = !t.closing && !t.selfClosing
      if (inWork && ['title', 'rights', 'language'].includes(t.name)) {
        inHeaderField = t.closing ? null : t.name
        return
      }
      if (OSIS_SKIP.has(t.name) && !t.selfClosing) {
        if (t.closing) {
          if (skipStack[skipStack.length - 1] === t.name) {
            skipStack.pop()
            skipDepth--
          }
        } else {
          skipStack.push(t.name)
          skipDepth++
        }
        return
      }
      if (t.name === 'verse') {
        if (t.closing || t.attrs.eID) {
          current = null
          return
        }
        const id = (t.attrs.osisID ?? '').split(/\s+/)[0]
        const m = id.match(/^([\w]+)\.(\d+)\.(\d+)/)
        if (m) {
          const code = osisToCode(m[1]) ?? lookupBookCode(m[1])
          current = code ? { book: code, chapter: Number(m[2]), verse: Number(m[3]) } : null
        }
        return
      }
      if (t.name === 'lb' || (t.name === 'l' && t.closing)) {
        if (current && skipDepth === 0) addVerse(map, current.book, current.chapter, current.verse, ' ')
      }
    },
    (text) => {
      if (inHeaderField) {
        const v = text.trim()
        if (v) {
          if (inHeaderField === 'title' && !meta.name) meta.name = v
          if (inHeaderField === 'rights' && !meta.copyright) meta.copyright = v
          if (inHeaderField === 'language' && !meta.language) meta.language = v
        }
        return
      }
      if (current && skipDepth === 0 && text.trim()) addVerse(map, current.book, current.chapter, current.verse, text)
    }
  )
  if (!meta.name) meta.name = meta.abbreviation || 'Imported Bible'
  if (!meta.abbreviation) meta.abbreviation = abbreviate(meta.name)
  return finish(meta, map, new Map())
}

// ---------------------------------------------------------------- Zefania

export function parseZefania(xml: string): BibleData {
  if (!/<XMLBIBLE/i.test(xml)) throw new Error('This is not a Zefania Bible file.')
  const map: VerseMap = new Map()
  const names = new Map<string, string>()
  const meta: BibleMeta = { name: '', abbreviation: '', language: '', copyright: '' }
  let book = ''
  let chapter = 0
  let verse = 0
  let skip = 0
  let info: string | null = null
  let inInfo = false

  walkXml(
    xml,
    (t) => {
      const n = t.name.toUpperCase()
      if (n === 'XMLBIBLE' && !t.closing) meta.name = t.attrs.biblename ?? ''
      if (n === 'INFORMATION') inInfo = !t.closing
      if (inInfo && ['TITLE', 'IDENTIFIER', 'LANGUAGE', 'RIGHTS'].includes(n)) {
        info = t.closing ? null : n
        return
      }
      if (n === 'BIBLEBOOK') {
        if (t.closing) return void (book = '')
        const num = Number(t.attrs.bnumber)
        book = (num >= 1 && num <= 66 ? BOOKS[num - 1].code : undefined) ?? lookupBookCode(t.attrs.bname ?? '') ?? ''
        if (book && t.attrs.bname) names.set(book, t.attrs.bname)
      } else if (n === 'CHAPTER') {
        if (!t.closing) chapter = Number(t.attrs.cnumber)
      } else if (n === 'VERS') {
        if (t.closing) verse = 0
        else verse = Number(t.attrs.vnumber)
        if (t.selfClosing) verse = 0
      } else if (['NOTE', 'REMARK', 'XREF', 'CAPTION', 'MEDIA'].includes(n) && !t.selfClosing) {
        skip += t.closing ? -1 : 1
      } else if (n === 'BR' && verse) {
        addVerse(map, book, chapter, verse, ' ')
      }
    },
    (text) => {
      if (info) {
        const v = text.trim()
        if (!v) return
        if (info === 'TITLE' && !meta.name) meta.name = v
        if (info === 'IDENTIFIER' && !meta.abbreviation) meta.abbreviation = v
        if (info === 'LANGUAGE' && !meta.language) meta.language = v
        if (info === 'RIGHTS' && !meta.copyright) meta.copyright = v
        return
      }
      if (verse && skip <= 0 && text.trim()) addVerse(map, book, chapter, verse, text)
    }
  )
  if (!meta.name) meta.name = 'Imported Bible'
  if (!meta.abbreviation) meta.abbreviation = abbreviate(meta.name)
  return finish(meta, map, names)
}

// ---------------------------------------------------------------- Beblia

/** Beblia XML (beblia.com and the "Holy-Bible-XML-Format" collection): bible > testament > book > chapter > verse. */
export function parseBeblia(xml: string): BibleData {
  if (!/<bible[\s>]/i.test(xml) || !/<book\b[^>]*number=/i.test(xml)) throw new Error('This is not a Beblia Bible file.')
  const map: VerseMap = new Map()
  const meta: BibleMeta = { name: '', abbreviation: '', language: '', copyright: '' }
  let book = ''
  let chapter = 0
  let verse = 0
  walkXml(
    xml,
    (t) => {
      const n = t.name.toLowerCase()
      if (n === 'bible' && !t.closing) {
        meta.name = t.attrs.translation ?? t.attrs.name ?? ''
        meta.language = t.attrs.language ?? t.attrs.lang ?? ''
        meta.copyright = t.attrs.copyright ?? t.attrs.status ?? ''
        meta.abbreviation = t.attrs.abbreviation ?? t.attrs.abbr ?? ''
      } else if (n === 'book') {
        if (t.closing) return void (book = '')
        const num = Number(t.attrs.number)
        book = (num >= 1 && num <= 66 ? BOOKS[num - 1].code : undefined) ?? lookupBookCode(t.attrs.name ?? '') ?? ''
      } else if (n === 'chapter') {
        if (!t.closing) chapter = Number(t.attrs.number)
      } else if (n === 'verse') {
        verse = t.closing || t.selfClosing ? 0 : Number(t.attrs.number)
      }
    },
    (text) => {
      if (verse && text.trim()) addVerse(map, book, chapter, verse, text)
    }
  )
  if (!meta.name) meta.name = 'Imported Bible'
  if (!meta.abbreviation) meta.abbreviation = abbreviate(meta.name)
  return finish(meta, map, new Map())
}

// ---------------------------------------------------------------- USFM

/** Remove footnotes, cross references and figures, and unwrap character markers. */
export function cleanUsfmText(s: string): string {
  return s
    .replace(/\\(f|fe|x|ef|ex)\s[\s\S]*?\\\1\*/g, '')
    .replace(/\\fig\s[\s\S]*?\\fig\*/g, '')
    .replace(/\\\+?w\s([^\\|]*)(?:\|[^\\]*)?\\\+?w\*/g, '$1')
    .replace(/\|[a-z-]+="[^"]*"(\s+[a-z-]+="[^"]*")*/g, '')
    .replace(/\\\+?[a-z]+\d*\*/g, '')
    .replace(/\\\+?[a-z]+\d*\s?/g, '')
    .replace(/¶\s*/g, '')
    .replace(/[ \t]+/g, ' ')
}

const USFM_SKIP_LINE = /^\\(h|toc\d|mt\d?|mte\d?|ms\d?|mr|s\d?|sr|r|d|sp|cl|cp|ca|cd|is\d?|ip|imt\d?|ili\d?|io\d?|iot|ib|ie|rem|ide|sts|usfm|periph)\b/

export function parseUsfmBook(text: string): { code: string; name: string; verses: Map<string, string> } | null {
  const id = text.match(/\\id\s+([A-Z0-9]{3})/)
  if (!id) return null
  const code = id[1]
  const name =
    text.match(/^\\toc2\s+(.+)$/m)?.[1]?.trim() ?? text.match(/^\\h\s+(.+)$/m)?.[1]?.trim() ?? BOOK_BY_CODE[code]?.name ?? code
  const verses = new Map<string, string>()
  let chapter = 0
  let verse = 0
  // Normalise so that every marker that starts a paragraph or verse begins a line.
  const flat = text.replace(/\r\n?/g, '\n').replace(/\s*(\\(?:c|v)\s)/g, '\n$1')
  for (const raw of flat.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const c = line.match(/^\\c\s+(\d+)/)
    if (c) {
      chapter = Number(c[1])
      verse = 0
      continue
    }
    if (USFM_SKIP_LINE.test(line)) continue
    const v = line.match(/^\\v\s+(\d+)(?:[-,]\d+)?[a-z]?\s*([\s\S]*)$/)
    let body = line
    if (v) {
      verse = Number(v[1])
      body = v[2]
    }
    if (!chapter || !verse) continue
    const clean = cleanUsfmText(body).trim()
    if (!clean) continue
    const key = `${chapter}.${verse}`
    verses.set(key, ((verses.get(key) ?? '') + ' ' + clean).trim())
  }
  return { code, name, verses }
}

export function parseUsfmFiles(files: { name: string; data: Uint8Array }[], meta?: Partial<BibleMeta>): BibleData {
  const map: VerseMap = new Map()
  const names = new Map<string, string>()
  for (const f of files) {
    if (!/\.(usfm|sfm|ptx|txt)$/i.test(f.name) && !/\\id\s/.test(decodeText(f.data.subarray(0, 200)))) continue
    const book = parseUsfmBook(decodeText(f.data))
    if (!book || !BOOK_BY_CODE[book.code]) continue
    names.set(book.code, book.name)
    map.set(book.code, book.verses)
  }
  return finish(
    {
      name: meta?.name || 'Imported Bible',
      abbreviation: meta?.abbreviation || abbreviate(meta?.name || 'Imported Bible'),
      language: meta?.language || '',
      copyright: meta?.copyright || '',
      source: meta?.source
    },
    map,
    names
  )
}

export function unzipFiles(data: Uint8Array): { name: string; data: Uint8Array }[] {
  const entries = unzipSync(data)
  return Object.entries(entries)
    .filter(([name]) => !name.endsWith('/') && !name.startsWith('__MACOSX'))
    .map(([name, d]) => ({ name, data: d }))
}

/** Pick the right Bible importer for a set of files (one XML, or USFM books, or a zip of them). */
export function parseBibleFiles(files: { name: string; data: Uint8Array }[]): BibleData {
  const expanded = files.flatMap((f) => (/\.zip$/i.test(f.name) ? unzipFiles(f.data) : [f]))
  // SWORD modules, OpenLP Bible databases and FreeShow Bibles.
  const other = parseOtherBible(expanded)
  if (other) return other
  const xml = expanded.find((f) => /\.(xml|osis)$/i.test(f.name))
  if (xml) {
    const text = decodeText(xml.data)
    if (/<XMLBIBLE/i.test(text)) return parseZefania(text)
    if (/<osis/i.test(text)) return parseOsis(text)
    if (/<bible[\s>]/i.test(text)) return parseBeblia(text)
  }
  // eBible.org USFM zips include a metadata.xml or copr.htm we can mine for the name.
  const metaFile = expanded.find((f) => /metadata\.xml$/i.test(f.name))
  let meta: Partial<BibleMeta> | undefined
  if (metaFile) {
    const t = decodeText(metaFile.data)
    meta = {
      name: t.match(/<nameLocal>([^<]+)<\/nameLocal>/)?.[1] ?? t.match(/<name>([^<]+)<\/name>/)?.[1],
      abbreviation: t.match(/<abbreviationLocal>([^<]+)</)?.[1] ?? t.match(/<abbreviation>([^<]+)</)?.[1],
      language: t.match(/<iso>([^<]+)<\/iso>/)?.[1],
      copyright: t.match(/<statement[^>]*>([\s\S]*?)<\/statement>/)?.[1]?.replace(/<[^>]+>/g, '').trim()
    }
  }
  return parseUsfmFiles(expanded, meta)
}

function abbreviate(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[\p{Lu}\d]/u.test(w))
  const a = words.map((w) => w[0]).join('')
  return (a.length >= 2 ? a : name.slice(0, 4)).toUpperCase()
}
