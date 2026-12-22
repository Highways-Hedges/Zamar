// Which alphabets each font on this computer has, read from the font files'
// character tables (cmap), for the script preview in the font picker.
// No Electron imports, so it can be tested.

import fs from 'node:fs'
import path from 'node:path'
import { scriptsCovered } from '../../shared/next/stage-scripts'
import { FONT_EXTENSIONS, readFontInfo, systemFontDirs } from '../v1b/fontfile'

const MAX_FONT_BYTES = 40 * 1024 * 1024

export interface SystemFont {
  family: string
  scripts: string[]
}

/** Where each font starts in the file (a .ttc holds several). */
function sfntOffsets(data: Buffer): number[] {
  if (data.length < 12) return []
  if (data.toString('latin1', 0, 4) !== 'ttcf') return [0]
  const n = Math.min(64, data.readUInt32BE(8))
  const out: number[] = []
  for (let i = 0; i < n && 16 + i * 4 <= data.length; i++) out.push(data.readUInt32BE(12 + i * 4))
  return out
}

/**
 * A test for "does this font have this letter", from the cmap table of the
 * font starting at offset. Reads formats 4 (the usual one) and 12 (letters past U+FFFF).
 * Returns null when the font has no table Zamar can read.
 */
export function cmapLookup(data: Buffer, offset = 0): ((codePoint: number) => boolean) | null {
  try {
    if (offset + 12 > data.length) return null
    const numTables = data.readUInt16BE(offset + 4)
    let cmap = -1
    for (let i = 0; i < numTables; i++) {
      const rec = offset + 12 + i * 16
      if (rec + 16 > data.length) return null
      if (data.toString('latin1', rec, rec + 4) === 'cmap') cmap = data.readUInt32BE(rec + 8)
    }
    if (cmap < 0 || cmap + 4 > data.length) return null
    const count = data.readUInt16BE(cmap + 2)
    let best = -1
    let bestFormat = 0
    for (let i = 0; i < count; i++) {
      const rec = cmap + 4 + i * 8
      if (rec + 8 > data.length) break
      const platform = data.readUInt16BE(rec)
      const encoding = data.readUInt16BE(rec + 2)
      const sub = cmap + data.readUInt32BE(rec + 4)
      if (sub + 4 > data.length) continue
      const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10))
      if (!unicode) continue
      const format = data.readUInt16BE(sub)
      if ((format === 12 || format === 4) && format > bestFormat) {
        best = sub
        bestFormat = format
      }
    }
    if (best < 0) return null
    const ranges: [number, number][] = []
    if (bestFormat === 12) {
      const groups = data.readUInt32BE(best + 12)
      for (let g = 0; g < groups; g++) {
        const at = best + 16 + g * 12
        if (at + 12 > data.length) break
        ranges.push([data.readUInt32BE(at), data.readUInt32BE(at + 4)])
      }
    } else {
      const segs = data.readUInt16BE(best + 6) / 2
      const ends = best + 14
      const starts = ends + segs * 2 + 2
      const deltas = starts + segs * 2
      const offsets = deltas + segs * 2
      if (offsets + segs * 2 > data.length) return null
      for (let s = 0; s < segs; s++) {
        const end = data.readUInt16BE(ends + s * 2)
        const start = data.readUInt16BE(starts + s * 2)
        if (start === 0xffff) continue
        const delta = data.readUInt16BE(deltas + s * 2)
        const rangeOffset = data.readUInt16BE(offsets + s * 2)
        if (!rangeOffset) {
          // Every letter in the range maps straight to a glyph; glyph 0 (missing) cannot be told apart cheaply and is rare.
          ranges.push([start, end])
          continue
        }
        // Letters map through a glyph list, where 0 means "not in this font".
        let from = -1
        for (let c = start; c <= end; c++) {
          const at = offsets + s * 2 + rangeOffset + (c - start) * 2
          const glyph = at + 2 <= data.length ? data.readUInt16BE(at) : 0
          const there = glyph !== 0 && ((glyph + delta) & 0xffff) !== 0
          if (there && from < 0) from = c
          if (!there && from >= 0) {
            ranges.push([from, c - 1])
            from = -1
          }
        }
        if (from >= 0) ranges.push([from, end])
      }
    }
    ranges.sort((a, b) => a[0] - b[0])
    return (cp) => {
      let lo = 0
      let hi = ranges.length - 1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (cp < ranges[mid][0]) hi = mid - 1
        else if (cp > ranges[mid][1]) lo = mid + 1
        else return true
      }
      return false
    }
  } catch {
    return null
  }
}

/** The fonts in one file's bytes, each with the alphabets it has. Bold and italic files add nothing new and are skipped. */
export function fontsInFile(data: Buffer): SystemFont[] {
  const infos = readFontInfo(data)
  if (!infos.length) return []
  const offsets = sfntOffsets(data)
  const out: SystemFont[] = []
  // When a file's fonts cannot be matched to their tables one to one, the first table speaks for all.
  const paired = offsets.length === infos.length
  infos.forEach((info, i) => {
    const family = info.families[0]
    if (!family) return
    const has = cmapLookup(data, paired ? offsets[i] : (offsets[0] ?? 0))
    if (!has) return
    out.push({ family, scripts: scriptsCovered(has) })
  })
  return out
}

/** Join fonts of the same family (regular, bold, …): the family has an alphabet when any of its files does. */
export function mergeFamilies(fonts: SystemFont[]): SystemFont[] {
  const by = new Map<string, SystemFont>()
  for (const f of fonts) {
    const key = f.family.toLowerCase()
    const cur = by.get(key)
    if (!cur) by.set(key, { family: f.family, scripts: [...f.scripts] })
    else for (const s of f.scripts) if (!cur.scripts.includes(s)) cur.scripts.push(s)
  }
  return [...by.values()].sort((a, b) => a.family.localeCompare(b.family))
}

/**
 * Every font family under these folders with its alphabets. Reads one file at a
 * time and lets other work run in between, so the window never freezes.
 */
export async function scanSystemFonts(dirs: string[] = systemFontDirs(), maxFiles = 4000): Promise<SystemFont[]> {
  const files: string[] = []
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (files.length >= maxFiles) return
      const full = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (depth < 4) await walk(full, depth + 1)
      } else if (FONT_EXTENSIONS.includes(path.extname(e.name).slice(1).toLowerCase())) files.push(full)
    }
  }
  for (const d of dirs) await walk(d, 0)
  const found: SystemFont[] = []
  for (const file of files) {
    try {
      const st = await fs.promises.stat(file)
      if (st.size > MAX_FONT_BYTES) continue
      found.push(...fontsInFile(await fs.promises.readFile(file)))
    } catch {
      // not a font we can read
    }
  }
  return mergeFamilies(found)
}
