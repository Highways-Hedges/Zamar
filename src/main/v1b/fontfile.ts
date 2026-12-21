// Font files: read a font's family name and whether its licence allows it to
// travel inside another file (the OS/2 table's fsType), find a font on this
// computer by name, and keep fonts that came in a service file in the
// library's own fonts folder. No Electron imports, so it can be tested.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'

export const FONT_EXTENSIONS = ['ttf', 'otf', 'ttc', 'otc']
const MAX_FONT_BYTES = 40 * 1024 * 1024

export type Embedding = 'installable' | 'editable' | 'preview' | 'restricted' | 'bitmap'

export interface FontFileInfo {
  /** Family names the font calls itself (typographic and legacy, any language). */
  families: string[]
  /** Full names, e.g. "Open Sans Bold". */
  fullNames: string[]
  embedding: Embedding
  bold: boolean
  italic: boolean
}

/** What the OS/2 fsType value says about putting the font inside a document. */
export function embeddingOf(fsType: number): Embedding {
  if (fsType & 0x0200) return 'bitmap'
  // The least restrictive bit wins when more than one is set.
  if ((fsType & 0x000f) === 0) return 'installable'
  if (fsType & 0x0008) return 'editable'
  if (fsType & 0x0004) return 'preview'
  return 'restricted'
}

/** A font may travel in a service file and be used on another computer only when installable or editable. */
export function mayTravel(e: Embedding): boolean {
  return e === 'installable' || e === 'editable'
}

function decodeName(buf: Buffer, platform: number, encoding: number): string | null {
  // Windows Unicode and Unicode platform names are UTF-16 big endian; Mac Roman is close enough to latin1.
  if (platform === 3 || platform === 0) {
    if (platform === 3 && encoding !== 1 && encoding !== 10 && encoding !== 0) return null
    const swapped = Buffer.from(buf)
    swapped.swap16()
    return swapped.toString('utf16le')
  }
  if (platform === 1 && encoding === 0) return buf.toString('latin1')
  return null
}

/** Read one font from an sfnt (TrueType or OpenType) starting at offset. */
function readSfnt(data: Buffer, offset: number): FontFileInfo | null {
  if (offset + 12 > data.length) return null
  const tag = data.readUInt32BE(offset)
  if (tag !== 0x00010000 && tag !== 0x4f54544f /* OTTO */ && tag !== 0x74727565 /* true */) return null
  const numTables = data.readUInt16BE(offset + 4)
  const tables = new Map<string, { off: number; len: number }>()
  for (let i = 0; i < numTables; i++) {
    const rec = offset + 12 + i * 16
    if (rec + 16 > data.length) return null
    tables.set(data.toString('latin1', rec, rec + 4), { off: data.readUInt32BE(rec + 8), len: data.readUInt32BE(rec + 12) })
  }
  const found: { text: string; full: boolean; rank: number }[] = []
  const name = tables.get('name')
  if (name && name.off + 6 <= data.length) {
    const count = data.readUInt16BE(name.off + 2)
    const strings = name.off + data.readUInt16BE(name.off + 4)
    for (let i = 0; i < count; i++) {
      const rec = name.off + 6 + i * 12
      if (rec + 12 > data.length) break
      const platform = data.readUInt16BE(rec)
      const encoding = data.readUInt16BE(rec + 2)
      const language = data.readUInt16BE(rec + 4)
      const nameId = data.readUInt16BE(rec + 6)
      const len = data.readUInt16BE(rec + 8)
      const off = strings + data.readUInt16BE(rec + 10)
      if (nameId !== 1 && nameId !== 4 && nameId !== 16) continue
      if (off + len > data.length) continue
      const text = decodeName(data.subarray(off, off + len), platform, encoding)?.replace(/\0/g, '').trim()
      if (!text) continue
      // English Windows names first, the typographic family (16) before the legacy one (1).
      const rank = (platform === 3 && language === 0x409 ? 0 : platform === 1 && language === 0 ? 1 : 2) * 2 + (nameId === 1 ? 1 : 0)
      found.push({ text, full: nameId === 4, rank })
    }
  }
  found.sort((a, b) => a.rank - b.rank)
  const families = new Set(found.filter((f) => !f.full).map((f) => f.text))
  const fullNames = new Set(found.filter((f) => f.full).map((f) => f.text))
  let fsType = 0
  let bold = false
  let italic = false
  const os2 = tables.get('OS/2')
  if (os2 && os2.off + 64 <= data.length) {
    fsType = data.readUInt16BE(os2.off + 8)
    const selection = data.readUInt16BE(os2.off + 62)
    italic = !!(selection & 0x01)
    bold = !!(selection & 0x20)
  }
  if (!families.size) return null
  return { families: [...families], fullNames: [...fullNames], embedding: embeddingOf(fsType), bold, italic }
}

/** Read the fonts in a font file's bytes (a .ttc holds several). */
export function readFontInfo(data: Buffer): FontFileInfo[] {
  if (data.length < 12) return []
  if (data.toString('latin1', 0, 4) === 'ttcf') {
    const n = Math.min(64, data.readUInt32BE(8))
    const out: FontFileInfo[] = []
    for (let i = 0; i < n; i++) {
      const at = 12 + i * 4
      if (at + 4 > data.length) break
      const f = readSfnt(data, data.readUInt32BE(at))
      if (f) out.push(f)
    }
    return out
  }
  const f = readSfnt(data, 0)
  return f ? [f] : []
}

/** The font families named in a CSS font-family list, without quotes. Generic names are left out. */
export function familyNames(css: string): string[] {
  const generic = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|math|emoji|fangsong|inherit|initial|unset)$/i
  return css
    .split(',')
    .map((s) => s.trim().replace(/^["']|["']$/g, '').trim())
    .filter((s) => s && !generic.test(s))
}

/** Folders where this computer keeps its fonts. */
export function systemFontDirs(platform = process.platform, home = os.homedir(), env = process.env): string[] {
  if (platform === 'win32') {
    const win = env.WINDIR || env.SystemRoot || 'C:\\Windows'
    const dirs = [path.join(win, 'Fonts')]
    if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'))
    return dirs
  }
  if (platform === 'darwin') return ['/System/Library/Fonts', '/Library/Fonts', path.join(home, 'Library', 'Fonts')]
  return ['/usr/share/fonts', '/usr/local/share/fonts', path.join(home, '.fonts'), path.join(home, '.local', 'share', 'fonts')]
}

export interface FoundFont extends FontFileInfo {
  file: string
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/** Every font file under these folders (a few levels deep), with its names. Unreadable files are skipped. */
export function scanFonts(dirs: string[], maxFiles = 6000): FoundFont[] {
  const out: FoundFont[] = []
  let seen = 0
  const walk = (dir: string, depth: number) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (seen >= maxFiles) return
      const full = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (depth < 4) walk(full, depth + 1)
        continue
      }
      const ext = path.extname(e.name).slice(1).toLowerCase()
      if (!FONT_EXTENSIONS.includes(ext)) continue
      seen++
      try {
        if (fs.statSync(full).size > MAX_FONT_BYTES) continue
        for (const info of readFontInfo(fs.readFileSync(full))) out.push({ ...info, file: full })
      } catch {
        // not a font we can read
      }
    }
  }
  for (const d of dirs) walk(d, 0)
  return out
}

/**
 * The font files for a family: the regular one first, then bold and italic.
 * A family can be spread over several files; all of them are returned (at most 4).
 */
export function filesForFamily(fonts: FoundFont[], family: string): FoundFont[] {
  const want = norm(family)
  const matches = fonts.filter((f) => f.families.some((n) => norm(n) === want) || f.fullNames.some((n) => norm(n) === want))
  const byFile = new Map<string, FoundFont>()
  for (const m of matches) if (!byFile.has(m.file)) byFile.set(m.file, m)
  const score = (f: FoundFont) => (f.bold ? 1 : 0) + (f.italic ? 2 : 0)
  return [...byFile.values()].sort((a, b) => score(a) - score(b)).slice(0, 4)
}

// ---------------------------------------------------------------- the library's own fonts

export interface LibraryFont {
  family: string
  /** File name inside the fonts folder. */
  file: string
  bold: boolean
  italic: boolean
}

/** Only names Zamar itself gives font files are used from the fonts folder or a service file. */
export function safeFontName(name: string): boolean {
  return /^[0-9a-f]{32}\.(ttf|otf|ttc|otc)$/.test(name)
}

export function fontFileName(data: Buffer, ext: string): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 32) + '.' + ext.toLowerCase().replace(/^\./, '')
}

/** Fonts kept in the library (they came inside service files). */
export class FontStore {
  constructor(readonly dir: string) {}

  list(): LibraryFont[] {
    let names: string[] = []
    try {
      names = fs.readdirSync(this.dir).filter(safeFontName)
    } catch {
      return []
    }
    const out: LibraryFont[] = []
    for (const file of names.sort()) {
      try {
        const info = readFontInfo(fs.readFileSync(path.join(this.dir, file)))[0]
        if (info) out.push({ family: info.families[0], file, bold: info.bold, italic: info.italic })
      } catch {
        // skip
      }
    }
    return out
  }

  read(file: string): Buffer | null {
    if (!safeFontName(file)) return null
    try {
      return fs.readFileSync(path.join(this.dir, file))
    } catch {
      return null
    }
  }

  /** Keep a font's bytes. Returns its family, or null when it is not a font or may not be used this way. */
  add(data: Buffer, ext: string): LibraryFont | null {
    if (data.length > MAX_FONT_BYTES || !FONT_EXTENSIONS.includes(ext.toLowerCase())) return null
    const info = readFontInfo(data)[0]
    if (!info || !mayTravel(info.embedding)) return null
    const file = fontFileName(data, ext)
    fs.mkdirSync(this.dir, { recursive: true })
    const dest = path.join(this.dir, file)
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, data)
    return { family: info.families[0], file, bold: info.bold, italic: info.italic }
  }
}

/**
 * A script that adds the library's fonts to a Zamar window, so slides can use
 * them like installed fonts. Fonts already added are skipped, and the page is
 * told to measure its text again once they are in.
 */
export function fontLoadScript(fonts: { family: string; file: string; bold: boolean; italic: boolean; data: Buffer }[]): string {
  const list = fonts.map((f) => ({ family: f.family, file: f.file, weight: f.bold ? '700' : '400', style: f.italic ? 'italic' : 'normal', data: f.data.toString('base64') }))
  return `(async () => {
  const done = (window.__zamarFonts = window.__zamarFonts || {});
  let added = 0;
  for (const f of ${JSON.stringify(list)}) {
    if (done[f.file]) continue;
    done[f.file] = true;
    try {
      const bin = atob(f.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const face = new FontFace(f.family, bytes, { weight: f.weight, style: f.style });
      await face.load();
      document.fonts.add(face);
      added++;
    } catch (e) {}
  }
  if (added) window.dispatchEvent(new Event('resize'));
  return added;
})()`
}
