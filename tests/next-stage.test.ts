// Piece C of the 15 new features: Bible versions on the singers' screen,
// the Urdu Nastaliq font and the script preview in the font picker.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import type { Slide } from '../src/shared/types'
import { cleanVersionsChoice, stageVersions, versionShares } from '../src/shared/next/stage-versions'
import {
  BUILT_IN_FONTS,
  NASTALIQ_FAMILY,
  NASTALIQ_FONT,
  SCRIPT_SAMPLES,
  firstFamily,
  pickerFonts,
  sameFont,
  scriptSample,
  scriptsCovered,
  systemFontCss,
  usesNastaliq
} from '../src/shared/next/stage-scripts'
import { blockDir, isRtl, withScriptFonts } from '../src/shared/scripts'
import { cmapLookup, fontsInFile, mergeFamilies, scanSystemFonts } from '../src/main/next/stage-fonts'
import { STAGE_HELP, STAGE_WORDS } from '../src/shared/next/stage'

const chunk = (verse: number, text: string) => ({ verse, text }) as never
const bible = (extra: object = {}): Slide => ({
  label: '',
  content: { kind: 'bible', chunks: [chunk(16, 'For God so loved the world,'), chunk(17, 'For God sent not his Son')], reference: 'John 3:16-17', footer: 'KJV', abbreviation: 'KJV', ...extra }
})
const second = { abbreviation: 'URD', chunks: [chunk(16, 'کیونکہ خُدا نے دُنیا سے اَیسی محبّت رکھّی')] }
const third = { abbreviation: 'RVR', chunks: [chunk(16, 'Porque de tal manera amó Dios al mundo')] }

describe("Bible versions on the singers' screen", () => {
  it('has nothing extra for one version, a song or no slide', () => {
    expect(stageVersions(bible(), 'all')).toBeUndefined()
    expect(stageVersions({ label: 'Verse 1', content: { kind: 'song', text: 'Amazing grace' } as never }, 'all')).toBeUndefined()
    expect(stageVersions(undefined, 'all')).toBeUndefined()
  })

  it('carries the second and third versions under their short names', () => {
    const v = stageVersions(bible({ parallel: second, third }), undefined)!
    expect(v.first).toBe('KJV')
    expect(v.others.map((o) => o.abbreviation)).toEqual(['URD', 'RVR'])
    expect(v.others[0].text).toBe('کیونکہ خُدا نے دُنیا سے اَیسی محبّت رکھّی')
    expect(v.side).toBe(false)
  })

  it('finds the first short name in the footer when the slide does not carry it', () => {
    const stacked = bible({ parallel: second, abbreviation: undefined, footer: 'KJV + URD · Public domain · Sample verses' })
    expect(stageVersions(stacked, 'all')!.first).toBe('KJV')
    expect(stageVersions(bible({ parallel: second, abbreviation: undefined, footer: 'Public domain' }), 'all')!.first).toBe('')
  })

  it('follows the slide when the versions are side by side', () => {
    expect(stageVersions(bible({ parallel: second, columns: true }), 'all')!.side).toBe(true)
  })

  it('shows only the first version when the church asks for that', () => {
    expect(stageVersions(bible({ parallel: second, third }), 'first')).toBeUndefined()
  })

  it('leaves out a version that has no words for these verses', () => {
    const v = stageVersions(bible({ parallel: { abbreviation: 'NT', chunks: [chunk(16, '  ')] }, third }), 'all')!
    expect(v.others.map((o) => o.abbreviation)).toEqual(['RVR'])
    expect(stageVersions(bible({ parallel: { abbreviation: 'NT', chunks: [] } }), 'all')).toBeUndefined()
  })

  it('treats any odd saved setting as "all"', () => {
    expect(cleanVersionsChoice('first')).toBe('first')
    for (const odd of [undefined, null, 'ALL', 3, {}]) expect(cleanVersionsChoice(odd)).toBe('all')
  })

  it('gives the first version a little more room when stacked, equal room side by side', () => {
    expect(versionShares(1, false)).toEqual([1])
    expect(versionShares(3, false)).toEqual([1.25, 1, 1])
    expect(versionShares(3, true)).toEqual([1, 1, 1])
  })
})

describe('the Urdu Nastaliq font', () => {
  const css = fs.readFileSync(path.join(__dirname, '../src/renderer/common/nastaliq.css'), 'utf8')

  it('reaches every window through the script fonts file they all load', () => {
    const all = fs.readFileSync(path.join(__dirname, '../src/renderer/common/scriptFonts.css'), 'utf8')
    expect(all).toContain("@import './nastaliq.css';")
    // An @import only works before every other rule.
    expect(all.indexOf('@import')).toBeLessThan(all.indexOf('@font-face'))
  })

  it('comes with Zamar: the font file is in the package and the page knows it', () => {
    const m = new RegExp(`font-family: '${NASTALIQ_FAMILY}';[^}]*url\\("([^"]+)"\\)`).exec(css)
    expect(m).not.toBeNull()
    const file = path.join(__dirname, '../node_modules', m![1])
    expect(fs.existsSync(file)).toBe(true)
    expect(fs.statSync(file).size).toBeGreaterThan(100_000)
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'))
    expect(pkg.devDependencies).toHaveProperty('@fontsource-variable/noto-nastaliq-urdu')
  })

  it('is only used for Arabic-script letters, so English keeps its own font', () => {
    const face = css.slice(css.indexOf(`font-family: '${NASTALIQ_FAMILY}'`))
    const range = /unicode-range: ([^;]+);/.exec(face)![1]
    expect(range).toContain('U+0600-06FF')
    expect(range).not.toMatch(/U\+00[0-9A-F]{2}\b/)
  })

  it('gives right-to-left lines taller lines wherever a Nastaliq font is the slide font', () => {
    expect(css).toMatch(/\.zamar-nastaliq :dir\(rtl\)\s*\{\s*line-height: [\d.]+ !important/)
    expect(usesNastaliq(NASTALIQ_FONT)).toBe(true)
    expect(usesNastaliq('"Jameel Noori Nastaleeq", sans-serif')).toBe(true)
    expect(usesNastaliq('"Noto Sans Arabic Variable", sans-serif')).toBe(false)
    expect(usesNastaliq(undefined)).toBe(false)
  })

  it('goes ahead of the built-in plain Arabic font and keeps Inter for the rest', () => {
    const list = withScriptFonts(NASTALIQ_FONT)
    expect(list.indexOf(NASTALIQ_FAMILY)).toBe(1)
    expect(list.indexOf('Inter Variable')).toBeGreaterThan(list.indexOf(NASTALIQ_FAMILY))
    expect(list.indexOf('Noto Sans Arabic Variable')).toBeGreaterThan(list.indexOf('Inter Variable'))
  })
})

describe('script preview in the font picker', () => {
  it('has a sample in each alphabet, written in that alphabet', () => {
    expect(SCRIPT_SAMPLES.length).toBeGreaterThanOrEqual(15)
    expect(new Set(SCRIPT_SAMPLES.map((s) => s.id)).size).toBe(SCRIPT_SAMPLES.length)
    for (const s of SCRIPT_SAMPLES) {
      expect(s.sample.length, s.id).toBeGreaterThan(8)
      expect(isRtl(s.sample), s.id).toBe(!!s.rtl)
      // Every probe letter is one a real sentence in that alphabet could use, and is not Latin (except for Latin itself).
      for (const ch of s.probe) expect(/[A-Za-z]/.test(ch), s.id).toBe(s.id === 'latin')
    }
    expect(blockDir('auto', [scriptSample('urdu').sample])).toBe('rtl')
    expect(scriptSample('nope').id).toBe('latin')
  })

  it('works out which alphabets a font has from its letters', () => {
    const latinOnly = (cp: number) => cp < 0x250
    expect(scriptsCovered(latinOnly)).toEqual(['latin'])
    const arabicBlock = (cp: number) => cp >= 0x600 && cp <= 0x6ff
    expect(scriptsCovered(arabicBlock).sort()).toEqual(['arabic', 'persian', 'urdu'])
    // Plain Arabic without the Urdu letters (ے ٹ ڑ) is not offered for Urdu.
    const basicArabic = (cp: number) => cp >= 0x621 && cp <= 0x64a
    expect(scriptsCovered(basicArabic)).toEqual(['arabic'])
  })

  it('lists Zamar’s own fonts first, then the computer’s by name, each once', () => {
    const system = [
      { family: 'Zed Sans', scripts: ['latin'] },
      { family: 'Alvi Nastaleeq', scripts: ['urdu', 'arabic'] },
      { family: 'alvi nastaleeq', scripts: ['urdu'] },
      { family: 'Inter', scripts: ['latin'] }
    ]
    expect(pickerFonts(system, 'urdu', false).map((f) => f.name)).toEqual(['Inter', 'Noto Nastaliq Urdu', 'Alvi Nastaleeq', 'Zed Sans'])
    expect(pickerFonts(system, 'urdu', true).map((f) => f.name)).toEqual(['Noto Nastaliq Urdu', 'Alvi Nastaleeq'])
    expect(pickerFonts([], 'tamil', true)).toEqual([])
    expect(BUILT_IN_FONTS.every((f) => f.builtIn)).toBe(true)
  })

  it('saves a computer font with Inter behind it and can tell which font is in use', () => {
    expect(systemFontCss('Alvi "Nastaleeq"')).toBe('"Alvi Nastaleeq", "Inter Variable", Inter, sans-serif')
    expect(firstFamily(NASTALIQ_FONT)).toBe(NASTALIQ_FAMILY.toLowerCase())
    expect(firstFamily('Arial, Helvetica, sans-serif')).toBe('arial')
    expect(sameFont(NASTALIQ_FONT, `'${NASTALIQ_FAMILY}', serif`)).toBe(true)
    expect(sameFont(NASTALIQ_FONT, BUILT_IN_FONTS[0].css)).toBe(false)
  })
})

// A tiny made-up font: just the tables the reader needs (name, OS/2 and cmap).
function tinyFont(family: string, cmap: Buffer): Buffer {
  const utf16: Buffer = Buffer.from(family, 'utf16le').swap16()
  const name = Buffer.alloc(6 + 12 + utf16.length)
  name.writeUInt16BE(0, 0)
  name.writeUInt16BE(1, 2)
  name.writeUInt16BE(18, 4)
  name.writeUInt16BE(3, 6) // Windows
  name.writeUInt16BE(1, 8) // Unicode
  name.writeUInt16BE(0x409, 10)
  name.writeUInt16BE(1, 12) // family
  name.writeUInt16BE(utf16.length, 14)
  name.writeUInt16BE(0, 16)
  utf16.copy(name, 18)
  const os2 = Buffer.alloc(78)
  const tables: [string, Buffer][] = [
    ['OS/2', os2],
    ['cmap', cmap],
    ['name', name]
  ]
  const head = Buffer.alloc(12 + tables.length * 16)
  head.writeUInt32BE(0x00010000, 0)
  head.writeUInt16BE(tables.length, 4)
  let at = head.length
  const parts: Buffer[] = [head]
  tables.forEach(([tag, data], i) => {
    head.write(tag, 12 + i * 16, 'latin1')
    head.writeUInt32BE(at, 12 + i * 16 + 8)
    head.writeUInt32BE(data.length, 12 + i * 16 + 12)
    parts.push(data)
    at += data.length
  })
  return Buffer.concat(parts)
}

/** A cmap with one format 4 table covering these ranges of letters. */
function cmap4(ranges: [number, number][]): Buffer {
  const segs = [...ranges, [0xffff, 0xffff] as [number, number]]
  const n = segs.length
  const sub = Buffer.alloc(16 + n * 8)
  sub.writeUInt16BE(4, 0)
  sub.writeUInt16BE(sub.length, 2)
  sub.writeUInt16BE(n * 2, 6)
  segs.forEach(([start, end], i) => {
    sub.writeUInt16BE(end, 14 + i * 2)
    sub.writeUInt16BE(start, 16 + n * 2 + i * 2)
    sub.writeUInt16BE(1, 16 + n * 4 + i * 2) // delta
  })
  const head = Buffer.alloc(12)
  head.writeUInt16BE(1, 2)
  head.writeUInt16BE(3, 4)
  head.writeUInt16BE(1, 6)
  head.writeUInt32BE(12, 8)
  return Buffer.concat([head, sub])
}

/** A cmap with one format 12 table. */
function cmap12(ranges: [number, number][]): Buffer {
  const sub = Buffer.alloc(16 + ranges.length * 12)
  sub.writeUInt16BE(12, 0)
  sub.writeUInt32BE(sub.length, 4)
  sub.writeUInt32BE(ranges.length, 12)
  ranges.forEach(([start, end], i) => {
    sub.writeUInt32BE(start, 16 + i * 12)
    sub.writeUInt32BE(end, 20 + i * 12)
    sub.writeUInt32BE(1, 24 + i * 12)
  })
  const head = Buffer.alloc(12)
  head.writeUInt16BE(1, 2)
  head.writeUInt16BE(3, 4)
  head.writeUInt16BE(10, 6)
  head.writeUInt32BE(12, 8)
  return Buffer.concat([head, sub])
}

describe('reading which alphabets a font file has', () => {
  it('reads the usual letter table', () => {
    const has = cmapLookup(tinyFont('Test Latin', cmap4([[0x20, 0x7e]])))!
    expect(has(0x41)).toBe(true)
    expect(has(0x7f)).toBe(false)
    expect(has(0x6d2)).toBe(false)
  })

  it('reads the table for letters past U+FFFF too', () => {
    const has = cmapLookup(tinyFont('Test Wide', cmap12([[0x600, 0x6ff], [0x1ee00, 0x1ee03]])))!
    expect(has(0x6d2)).toBe(true)
    expect(has(0x1ee01)).toBe(true)
    expect(has(0x41)).toBe(false)
  })

  it('names the font and its alphabets', () => {
    const urdu = tinyFont('Test Nastaleeq', cmap4([[0x600, 0x6ff]]))
    expect(fontsInFile(urdu)).toEqual([{ family: 'Test Nastaleeq', scripts: ['urdu', 'arabic', 'persian'] }])
    expect(fontsInFile(Buffer.from('not a font at all'))).toEqual([])
    expect(cmapLookup(Buffer.alloc(40))).toBeNull()
  })

  it('joins the files of one family and scans a folder without stopping on a bad file', async () => {
    expect(mergeFamilies([{ family: 'B', scripts: ['latin'] }, { family: 'b', scripts: ['urdu'] }, { family: 'A', scripts: [] }])).toEqual([
      { family: 'A', scripts: [] },
      { family: 'B', scripts: ['latin', 'urdu'] }
    ])
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zamar-fonts-'))
    try {
      fs.writeFileSync(path.join(dir, 'one.ttf'), tinyFont('Test Latin', cmap4([[0x20, 0x7e]])))
      fs.writeFileSync(path.join(dir, 'two.otf'), tinyFont('Test Nastaleeq', cmap4([[0x600, 0x6ff]])))
      fs.writeFileSync(path.join(dir, 'broken.ttf'), 'nothing useful')
      fs.writeFileSync(path.join(dir, 'notes.txt'), 'not a font')
      expect(await scanSystemFonts([dir, path.join(dir, 'missing')])).toEqual([
        { family: 'Test Latin', scripts: ['latin'] },
        { family: 'Test Nastaleeq', scripts: ['urdu', 'arabic', 'persian'] }
      ])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('words and help for this piece', () => {
  it('has a help page that can be found by typing Urdu or Nastaliq', () => {
    expect(STAGE_HELP).toHaveLength(1)
    expect(STAGE_HELP[0].also).toMatch(/urdu/)
    expect(STAGE_HELP[0].also).toMatch(/nastaliq/)
    expect(Object.keys(STAGE_WORDS)).toContain(STAGE_HELP[0].title)
    expect(Object.keys(STAGE_WORDS)).toContain(STAGE_HELP[0].body)
  })
})
