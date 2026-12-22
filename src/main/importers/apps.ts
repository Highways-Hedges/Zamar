// Songs from other worship programs: OpenLP (song database and service
// files), FreeShow (.show), EasyWorship 6 and 7 (Songs.db with SongWords.db)
// ProPresenter 4 to 6 (.pro4, .pro5, .pro6) and 7 (.pro, .proBundle, see
// pro7.ts) and EasyWorship schedules (.ewsx, see ewsx.ts).

import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { unzipSync } from 'fflate'
import { cleanPastedLyrics, parseSections, sectionsToText, type Section } from '../../shared/song'
import { baseName, children, decodeText, descendants, emptySong, parseXmlTree, tidySpaces, type ParsedSong, type XNode } from './common'
import { openLyricsLabel, parseOpenLyrics } from './songs'
import { looksLikePro7, parsePro7, parseProBundle } from './pro7'
import { parseEasyWorshipSchedule } from './ewsx'

export interface AppFile {
  name: string
  data: Uint8Array
}

// ---------------------------------------------------------------- RTF

/** Plain text from RTF, enough for song words: paragraphs, line breaks, accents and Unicode. */
export function rtfToText(rtf: string): string {
  if (!rtf.trimStart().startsWith('{\\rtf')) return rtf
  let out = ''
  let i = 0
  const stack: { skip: boolean; uc: number }[] = []
  let skip = false
  let uc = 1
  let pendingSkip = 0
  const SKIP_DEST = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'mmathPr', 'pgdsctbl'])
  while (i < rtf.length) {
    const c = rtf[i]
    if (c === '{') {
      stack.push({ skip, uc })
      i++
      continue
    }
    if (c === '}') {
      const s = stack.pop()
      if (s) {
        skip = s.skip
        uc = s.uc
      }
      i++
      continue
    }
    if (c === '\\') {
      const next = rtf[i + 1]
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) out += next
        i += 2
        continue
      }
      if (next === '*') {
        skip = true
        i += 2
        continue
      }
      if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4)
        if (pendingSkip > 0) pendingSkip--
        else if (!skip) out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(hex, 16)]))
        i += 4
        continue
      }
      if (next === '\n' || next === '\r') {
        if (!skip) out += '\n'
        i += 2
        continue
      }
      if (next === '~') {
        if (!skip) out += ' '
        i += 2
        continue
      }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 40))
      if (!m) {
        i += 2
        continue
      }
      i += m[0].length
      const word = m[1]
      const arg = m[2] !== undefined ? Number(m[2]) : undefined
      if (SKIP_DEST.has(word)) skip = true
      else if (skip) continue
      else if (word === 'par' || word === 'line' || word === 'sect' || word === 'row') out += '\n'
      else if (word === 'tab') out += ' '
      else if (word === 'uc' && arg !== undefined) uc = arg
      else if (word === 'u' && arg !== undefined) {
        out += String.fromCharCode(arg < 0 ? arg + 65536 : arg)
        pendingSkip = uc
      } else if (word === 'emdash') out += '—'
      else if (word === 'endash') out += '–'
      else if (word === 'lquote') out += '‘'
      else if (word === 'rquote') out += '’'
      else if (word === 'ldblquote') out += '“'
      else if (word === 'rdblquote') out += '”'
      else if (word === 'bullet') out += '•'
      continue
    }
    if (c === '\r' || c === '\n') {
      i++
      continue
    }
    if (pendingSkip > 0) {
      pendingSkip--
      i++
      continue
    }
    if (!skip) out += c
    i++
  }
  return out.replace(/\u0000/g, '')
}

/** Lyrics with section headers, from text where headers sit on their own line ("Verse 1", "Chorus"). */
function lyricsFromText(text: string): string {
  return cleanPastedLyrics(text).text
}

// ---------------------------------------------------------------- SQLite helper

function withDatabase<T>(data: Uint8Array, fn: (db: DatabaseSync) => T): T {
  const file = path.join(os.tmpdir(), `zamar-import-${randomUUID()}.db`)
  fs.writeFileSync(file, data)
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return fn(db)
  } finally {
    db.close()
    fs.rmSync(file, { force: true })
  }
}

function tables(db: DatabaseSync): Set<string> {
  return new Set((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name.toLowerCase()))
}

function columns(db: DatabaseSync, table: string): Set<string> {
  return new Set((db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((r) => r.name.toLowerCase()))
}

export function isSqlite(data: Uint8Array): boolean {
  return decodeText(data.subarray(0, 15)) === 'SQLite format 3'
}

// ---------------------------------------------------------------- OpenLP

const OPENLP_TYPE: Record<string, string> = { v: 'v', c: 'c', b: 'b', p: 'p', i: 'i', e: 'e', o: 'o' }

/** OpenLP's own lyrics XML (inside its database): <verse type="v" label="1"><![CDATA[...]]></verse>. */
function openLpLyrics(xml: string, verseOrder: string): { lyrics: string; arrangement: string } {
  const tree = parseXmlTree(xml)
  const sections: Section[] = []
  const labelOf = new Map<string, string>()
  for (const v of descendants(tree, 'verse')) {
    const type = OPENLP_TYPE[(v.attrs.type ?? 'v').toLowerCase()[0]] ?? 'v'
    const tag = type + (v.attrs.label ?? '1')
    const label = openLyricsLabel(tag)
    labelOf.set(tag.toLowerCase(), label)
    const lines = v.text
      .replace(/\{\/?[a-z0-9]+\}/gi, '')
      .replace(/\[---\]|\[-\]/g, '\n')
      .replace(/\[[^\]\n]{1,8}\]/g, '')
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    if (lines.length) sections.push({ code: '', label, lines })
  }
  const lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  const codes = new Map(parseSections(lyrics).map((s) => [s.label, s.code]))
  const arrangement = verseOrder
    .split(/\s+/)
    .map((t) => codes.get(labelOf.get(t.toLowerCase()) ?? openLyricsLabel(t)))
    .filter(Boolean)
    .join(' ')
  return { lyrics, arrangement }
}

/** OpenLP's song database (songs.sqlite). */
export function parseOpenLpDatabase(data: Uint8Array): ParsedSong[] {
  return withDatabase(data, (db) => {
    const t = tables(db)
    if (!t.has('songs') || !t.has('authors')) throw new Error('This is not an OpenLP song database.')
    const cols = columns(db, 'songs')
    const rows = db.prepare('SELECT * FROM songs').all() as Record<string, unknown>[]
    const authorRows = t.has('authors_songs')
      ? (db.prepare('SELECT s.song_id AS song_id, a.display_name AS name FROM authors_songs s JOIN authors a ON a.id = s.author_id').all() as { song_id: number; name: string }[])
      : []
    const authors = new Map<number, string[]>()
    for (const a of authorRows) authors.set(a.song_id, [...(authors.get(a.song_id) ?? []), a.name])
    const out: ParsedSong[] = []
    for (const r of rows) {
      const song = emptySong()
      song.title = String(r.title ?? '').trim()
      song.copyright = String(r.copyright ?? '').trim()
      song.ccli = cols.has('ccli_number') ? String(r.ccli_number ?? '').trim() : ''
      song.author = (authors.get(Number(r.id)) ?? []).join(', ')
      const raw = String(r.lyrics ?? '')
      const { lyrics, arrangement } = /<song\b/i.test(raw) && /<verse\b/i.test(raw) ? openLpLyrics(raw, String(r.verse_order ?? '')) : { lyrics: lyricsFromText(raw), arrangement: '' }
      song.lyrics = lyrics
      song.arrangement = arrangement
      if (song.title && song.lyrics.trim()) out.push(song)
    }
    return out
  })
}

export interface OpenLpServiceItem {
  serviceitem?: { header?: Record<string, unknown>; data?: unknown[] }
}

/** The items of an OpenLP service file (.osz, or the .osj list inside it). */
export function openLpServiceItems(files: Record<string, Uint8Array>): OpenLpServiceItem[] {
  const osj = Object.keys(files).find((f) => /\.osj$/i.test(f))
  if (!osj) throw new Error('This is not an OpenLP service file.')
  const items = JSON.parse(decodeText(files[osj])) as unknown
  if (!Array.isArray(items)) throw new Error('This is not an OpenLP service file.')
  return items as OpenLpServiceItem[]
}

/** The song in one item of an OpenLP service, or null when the item is not a song or has no words. */
export function openLpServiceSong(it: OpenLpServiceItem): ParsedSong | null {
  const h = it.serviceitem?.header
  if (!h || h.name !== 'songs') return null
  const xml = typeof h.xml_version === 'string' ? h.xml_version : ''
  if (xml && /<song\b/i.test(xml)) {
    try {
      return /<lyrics\b/i.test(xml) && /<lines\b/i.test(xml) ? parseOpenLyrics(xml) : { ...emptySong(), title: String(h.title ?? ''), ...openLpLyrics(xml, '') }
    } catch {
      // fall back to the slides below
    }
  }
  const slides = (it.serviceitem?.data ?? []) as { raw_slide?: string; verseTag?: string }[]
  const sections: Section[] = slides.map((d, i) => ({
    code: '',
    label: d.verseTag ? openLyricsLabel(d.verseTag) : `Verse ${i + 1}`,
    lines: String(d.raw_slide ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  }))
  const song = emptySong()
  song.title = String(h.title ?? 'Untitled song')
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  const footer = Array.isArray(h.footer) ? (h.footer as string[]) : []
  song.copyright = footer.find((f) => /©|copyright/i.test(f)) ?? ''
  return song.lyrics.trim() ? song : null
}

/** An OpenLP service file (.osz): the songs inside it. */
export function parseOpenLpService(data: Uint8Array): ParsedSong[] {
  return openLpServiceItems(unzipSync(data))
    .map(openLpServiceSong)
    .filter((s): s is ParsedSong => !!s)
}

// ---------------------------------------------------------------- FreeShow

interface FsLine {
  text?: { value?: string }[]
}
export interface FsSlide {
  group?: string | null
  globalGroup?: string
  children?: string[]
  items?: { lines?: FsLine[] }[]
}
export interface FsShow {
  name?: string
  category?: string | null
  reference?: { type?: string; data?: Record<string, unknown> }
  meta?: Record<string, string>
  slides?: Record<string, FsSlide>
  layouts?: Record<string, { slides?: { id: string }[] }>
  settings?: { activeLayout?: string }
}

const FS_GROUP: Record<string, string> = { verse: 'Verse', chorus: 'Chorus', pre_chorus: 'Pre-Chorus', bridge: 'Bridge', intro: 'Intro', outro: 'Ending', tag: 'Tag', break: 'Interlude' }

export function fsSlideLines(s: FsSlide | undefined): string[] {
  if (!s) return []
  return (s.items ?? []).flatMap((it) =>
    (it.lines ?? [])
      .map((l) => (l.text ?? []).map((t) => t.value ?? '').join('').replace(/<br\s*\/?>/gi, '\n'))
      .flatMap((l) => l.split('\n'))
      .map((l) => l.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean)
  )
}

/** A FreeShow song (.show file). */
export function parseFreeShow(text: string, fileName: string): ParsedSong {
  const json = JSON.parse(text) as unknown
  return freeShowSong((Array.isArray(json) ? json[1] : json) as FsShow, fileName)
}

/** The slides of a FreeShow show in the order its layout plays them, each with its words. */
export function freeShowSlides(show: FsShow): string[] {
  const slides = show.slides ?? {}
  const layout = show.layouts?.[show.settings?.activeLayout ?? ''] ?? Object.values(show.layouts ?? {})[0]
  const parents = Object.entries(slides).filter(([, s]) => s.group !== null && s.group !== undefined).map(([id]) => id)
  const order = layout?.slides?.map((s) => s.id).filter((id) => slides[id]) ?? (parents.length ? parents : Object.keys(slides))
  return order.flatMap((id) => [id, ...(slides[id].children ?? [])]).map((id) => fsSlideLines(slides[id]).join('\n'))
}

/** A FreeShow show (already read from its JSON) as a song. */
export function freeShowSong(show: FsShow, fileName: string): ParsedSong {
  if (!show || typeof show !== 'object' || !show.slides) throw new Error('This is not a FreeShow song file.')
  const song = emptySong()
  const meta = show.meta ?? {}
  song.title = (meta.title || show.name || baseName(fileName)).trim()
  song.author = [meta.author, meta.artist, meta.composer].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ')
  song.copyright = meta.copyright ?? ''
  song.ccli = meta.CCLI ?? meta.ccli ?? ''
  const slides = show.slides
  const parents = Object.entries(slides).filter(([, s]) => s.group !== null && s.group !== undefined)
  const layout = show.layouts?.[show.settings?.activeLayout ?? ''] ?? Object.values(show.layouts ?? {})[0]
  const orderIds = layout?.slides?.map((s) => s.id).filter((id) => slides[id]) ?? parents.map(([id]) => id)
  const sections: Section[] = []
  const indexOf = new Map<string, number>()
  const used = new Map<string, number>()
  const firstSeen = orderIds.filter((id, i) => orderIds.indexOf(id) === i)
  for (const id of [...firstSeen, ...parents.map(([pid]) => pid).filter((pid) => !firstSeen.includes(pid))]) {
    const s = slides[id]
    const lines = [...fsSlideLines(s), ...(s.children ?? []).flatMap((c) => fsSlideLines(slides[c]))]
    if (!lines.length) continue
    const base = (s.group && s.group.trim()) || FS_GROUP[s.globalGroup ?? ''] || 'Verse'
    const n = (used.get(base) ?? 0) + 1
    used.set(base, n)
    sections.push({ code: '', label: /\d$/.test(base) ? base : `${base} ${n}`, lines })
    indexOf.set(id, sections.length - 1)
  }
  // "Chorus 1" when there is only one chorus reads better as "Chorus".
  for (const sec of sections) {
    const base = sec.label.replace(/ 1$/, '')
    if (sec.label.endsWith(' 1') && used.get(base) === 1 && base !== 'Verse') sec.label = base
  }
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  const coded = parseSections(song.lyrics)
  const arr = orderIds.map((id) => coded[indexOf.get(id) ?? -1]?.code).filter(Boolean)
  song.arrangement = arr.join(' ') === coded.map((c) => c.code).join(' ') ? '' : arr.join(' ')
  if (!song.lyrics.trim()) throw new Error('This FreeShow file has no words.')
  return song
}

// ---------------------------------------------------------------- EasyWorship 6 and 7

/** EasyWorship keeps titles in Songs.db and words in SongWords.db (both in its Databases\Data folder). */
export function parseEasyWorship(songsDb: Uint8Array, wordsDb: Uint8Array): ParsedSong[] {
  const words = withDatabase(wordsDb, (db) => {
    const t = tables(db)
    if (!t.has('word')) throw new Error('This is not EasyWorship’s SongWords.db.')
    const map = new Map<number, string>()
    for (const r of db.prepare('SELECT song_id, words FROM word').all() as { song_id: number; words: unknown }[]) {
      const w = r.words instanceof Uint8Array ? decodeText(r.words) : String(r.words ?? '')
      map.set(Number(r.song_id), w)
    }
    return map
  })
  return withDatabase(songsDb, (db) => {
    const t = tables(db)
    if (!t.has('song')) throw new Error('This is not EasyWorship’s Songs.db.')
    const cols = columns(db, 'song')
    const out: ParsedSong[] = []
    for (const r of db.prepare('SELECT rowid AS zamar_id, * FROM song').all() as Record<string, unknown>[]) {
      const song = emptySong()
      song.title = String(r.title ?? '').trim()
      song.author = String(r.author ?? '').trim()
      song.copyright = String(r.copyright ?? '').trim()
      if (cols.has('reference_number')) song.ccli = String(r.reference_number ?? '').trim()
      if (cols.has('ccli_number')) song.ccli = String(r.ccli_number ?? song.ccli).trim()
      const raw = words.get(Number(r.zamar_id)) ?? ''
      song.lyrics = lyricsFromText(rtfToText(raw))
      if (song.title && song.lyrics.trim()) out.push(song)
    }
    return out
  })
}

// ---------------------------------------------------------------- ProPresenter 4 to 6

function b64(s: string): string {
  try {
    return new TextDecoder('utf-8').decode(Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0)))
  } catch {
    return ''
  }
}

function proSlideText(slide: XNode): string[] {
  const lines: string[] = []
  for (const el of descendants(slide, 'RVTextElement')) {
    const plain = children(el, 'NSString').find((n) => n.attrs.rvXMLIvarName === 'PlainText')
    const rtfNode = children(el, 'NSString').find((n) => n.attrs.rvXMLIvarName === 'RTFData')
    let text = plain ? b64(plain.text) : ''
    if (!text.trim()) text = rtfToText(rtfNode ? b64(rtfNode.text) : el.attrs.RTFData ? b64(el.attrs.RTFData) : '')
    if (!text.trim() && el.attrs.PlainText) text = b64(el.attrs.PlainText)
    lines.push(...text.split(/\r?\n|\u2028/).map((l) => l.trim()).filter(Boolean))
  }
  return lines
}

/** The words of each slide of a ProPresenter 4, 5 or 6 document, in order. Slides without words are left out. */
export function proPresenterSlides(xml: string): string[] {
  if (!/<RVPresentationDocument/i.test(xml)) return []
  return descendants(parseXmlTree(xml), 'RVDisplaySlide')
    .filter((s) => s.attrs.enabled !== 'false')
    .map((s) => proSlideText(s).join('\n'))
    .filter(Boolean)
}

/** The category ProPresenter 6 gives a document ("Song", "Bible", "Presentation"…), or ''. */
export function proPresenterCategory(xml: string): string {
  return (xml.match(/<RVPresentationDocument\b[^>]*?\bcategory="([^"]*)"/i)?.[1] ?? '').trim()
}

/** ProPresenter 4, 5 and 6 documents (.pro4, .pro5, .pro6). ProPresenter 7 files are read in pro7.ts. */
export function parseProPresenter(xml: string, fileName: string): ParsedSong {
  if (!/<RVPresentationDocument/i.test(xml)) {
    throw new Error('This ProPresenter file cannot be read: it may be damaged. Zamar reads songs from ProPresenter 4, 5, 6 and ProPresenter 7.')
  }
  const tree = parseXmlTree(xml)
  const doc = tree.name === 'RVPresentationDocument' ? tree : descendants(tree, 'RVPresentationDocument')[0]
  const song = emptySong()
  const a = doc.attrs
  song.title = tidySpaces(a.CCLISongTitle || baseName(fileName))
  song.author = tidySpaces(a.CCLIAuthor ?? a.CCLIArtistCredits ?? '')
  const year = a.CCLICopyrightYear ?? a.CCLICopyrightInfo ?? ''
  song.copyright = tidySpaces([year && `© ${year}`, a.CCLIPublisher].filter(Boolean).join(' '))
  song.ccli = tidySpaces(a.CCLISongNumber ?? '')
  const sections: Section[] = []
  const byUuid = new Map<string, number>()
  const used = new Map<string, number>()
  for (const g of descendants(doc, 'RVSlideGrouping')) {
    const lines = descendants(g, 'RVDisplaySlide')
      .filter((s) => s.attrs.enabled !== 'false')
      .flatMap((s) => proSlideText(s))
    if (!lines.length) continue
    let label = (g.attrs.name ?? '').trim() || 'Verse'
    const n = (used.get(label) ?? 0) + 1
    used.set(label, n)
    if (n > 1) label = `${label} (${n})`
    sections.push({ code: '', label, lines })
    byUuid.set(g.attrs.uuid ?? '', sections.length - 1)
  }
  // Old files without groups: one section per slide.
  if (!sections.length) {
    descendants(doc, 'RVDisplaySlide').forEach((s, i) => {
      const lines = proSlideText(s)
      if (lines.length) sections.push({ code: '', label: `Verse ${i + 1}`, lines })
    })
  }
  song.lyrics = sectionsToText(parseSections(sectionsToText(sections)))
  const coded = parseSections(song.lyrics)
  const arrangement = descendants(doc, 'RVSongArrangement')[0]
  if (arrangement) {
    const ids = descendants(arrangement, 'NSMutableString').concat(descendants(arrangement, 'NSString')).map((n) => n.text.trim())
    song.arrangement = ids.map((id) => coded[byUuid.get(id) ?? -1]?.code).filter(Boolean).join(' ')
  }
  if (!song.lyrics.trim()) throw new Error('This ProPresenter file has no words.')
  return song
}

// ---------------------------------------------------------------- choose

export const APP_EXTENSIONS = ['sqlite', 'db', 'osz', 'show', 'project', 'pro4', 'pro5', 'pro6', 'pro', 'probundle', 'proplaylist', 'pro6plx', 'pro5plx', 'pro4plx', 'ewsx']

/**
 * Read files from other worship programs. EasyWorship needs Songs.db and SongWords.db together.
 * Returns one entry per file, each with its songs or the reason it could not be read.
 */
export function parseAppFiles(files: AppFile[]): { name: string; songs: ParsedSong[]; error?: string }[] {
  const out: { name: string; songs: ParsedSong[]; error?: string }[] = []
  const lower = (f: AppFile) => path.basename(f.name).toLowerCase()
  const ewSongs = files.find((f) => lower(f) === 'songs.db')
  const ewWords = files.find((f) => lower(f) === 'songwords.db')
  for (const f of files) {
    const name = path.basename(f.name)
    const ext = name.toLowerCase().split('.').pop() ?? ''
    try {
      if (f === ewWords && ewSongs) continue
      if (f === ewSongs || f === ewWords) {
        if (!ewSongs || !ewWords) throw new Error('For EasyWorship, choose both Songs.db and SongWords.db (they are in the same folder).')
        out.push({ name: 'EasyWorship', songs: parseEasyWorship(ewSongs.data, ewWords.data) })
      } else if (ext === 'osz') out.push({ name, songs: parseOpenLpService(f.data) })
      else if (ext === 'show') out.push({ name, songs: [parseFreeShow(decodeText(f.data), name)] })
      else if (ext === 'probundle') out.push({ name, songs: parseProBundle(f.data) })
      else if (ext === 'ewsx') out.push({ name, songs: parseEasyWorshipSchedule(f.data, name).songs })
      else if (ext === 'pro' && looksLikePro7(f.data)) out.push({ name, songs: [parsePro7(f.data, name)] })
      else if (ext === 'pro4' || ext === 'pro5' || ext === 'pro6' || ext === 'pro') out.push({ name, songs: [parseProPresenter(decodeText(f.data), name)] })
      else if (isSqlite(f.data)) out.push({ name, songs: parseOpenLpDatabase(f.data) })
      else throw new Error('Zamar cannot read this kind of file yet.')
    } catch (e) {
      out.push({ name, songs: [], error: e instanceof Error ? e.message : String(e) })
    }
  }
  return out
}
