import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { addMedia, storeBytes } from '../src/main/media'
import { addServiceItem, createService, serviceItems } from '../src/main/services'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { parseOsis } from '../src/main/importers/bibles'
import { buildItem } from '../src/main/items'
import { DEFAULT_LOGO, DEFAULT_THEME, type Theme } from '../src/shared/types'
import { runChecks, type CheckFacts, type CheckLine } from '../src/shared/safety'
import { ZipReader } from '../src/main/safety/zipfile'
import { isPartialBible, openServiceFile, saveServiceFile, wantedFamilies } from '../src/main/safety/servicefile'
import { deepCheckLines, fontsToTest, mediaFontScript, mediaToTest, mergeLines, type MediaTest } from '../src/main/safety/deepcheck'
import { embeddingOf, familyNames, filesForFamily, fontLoadScript, FontStore, mayTravel, readFontInfo, safeFontName, scanFonts, systemFontDirs } from '../src/main/v1b/fontfile'
import { onTranslationChange, setTranslation, word, WORDS, type WordKey } from '../src/shared/words'
import { checkLanguageFile, readLanguageList } from '../src/shared/languages'
import { missingKeys } from '../scripts/languages-missing'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-v1b-safety-'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

/** A Bible kept in the library (not one that comes with Zamar), so it is missing on another computer. */
function libraryBibles(dir: string, ...ids: string[]): BibleStore {
  const lib = path.join(dir, 'bibles')
  fs.mkdirSync(lib, { recursive: true })
  const data = parseOsis(fs.readFileSync(path.join(__dirname, 'fixtures', 'osis.xml'), 'utf8'))
  for (const id of ids) writeBibleFile(path.join(lib, `${id}.zbible`), { ...data, meta: { ...data.meta, abbreviation: id.toUpperCase(), name: `Bible ${id}`, copyright: `© ${id} society` } })
  return new BibleStore(null, lib)
}

/** The smallest font file the reader understands: a name table and an OS/2 table. */
function makeFont(family: string, fsType = 0, bold = false): Buffer {
  const utf16be = (s: string) => {
    const b = Buffer.from(s, 'utf16le')
    b.swap16()
    return b
  }
  const names = [
    { id: 1, text: utf16be(family) },
    { id: 4, text: utf16be(family + (bold ? ' Bold' : ' Regular')) }
  ]
  const strings = Buffer.concat(names.map((n) => n.text))
  const name = Buffer.alloc(6 + names.length * 12)
  name.writeUInt16BE(0, 0)
  name.writeUInt16BE(names.length, 2)
  name.writeUInt16BE(name.length, 4)
  let off = 0
  names.forEach((n, i) => {
    const r = 6 + i * 12
    name.writeUInt16BE(3, r)
    name.writeUInt16BE(1, r + 2)
    name.writeUInt16BE(0x409, r + 4)
    name.writeUInt16BE(n.id, r + 6)
    name.writeUInt16BE(n.text.length, r + 8)
    name.writeUInt16BE(off, r + 10)
    off += n.text.length
  })
  const nameTable = Buffer.concat([name, strings])
  const os2 = Buffer.alloc(78)
  os2.writeUInt16BE(4, 0)
  os2.writeUInt16BE(fsType, 8)
  os2.writeUInt16BE(bold ? 0x20 : 0x40, 62)
  const header = Buffer.alloc(12 + 2 * 16)
  header.writeUInt32BE(0x00010000, 0)
  header.writeUInt16BE(2, 4)
  const tables = [
    { tag: 'OS/2', data: os2 },
    { tag: 'name', data: nameTable }
  ]
  let at = header.length
  tables.forEach((t, i) => {
    const r = 12 + i * 16
    header.write(t.tag, r, 'latin1')
    header.writeUInt32BE(at, r + 8)
    header.writeUInt32BE(t.data.length, r + 12)
    at += t.data.length
  })
  return Buffer.concat([header, ...tables.map((t) => t.data)])
}

describe('font files', () => {
  it('reads the family name and what the licence allows', () => {
    const [info] = readFontInfo(makeFont('Test Sans', 0))
    expect(info.families).toEqual(['Test Sans'])
    expect(info.fullNames).toEqual(['Test Sans Regular'])
    expect(info.embedding).toBe('installable')
    expect(readFontInfo(makeFont('Heavy', 8, true))[0]).toMatchObject({ embedding: 'editable', bold: true })
    expect(readFontInfo(Buffer.from('not a font at all'))).toEqual([])
  })

  it('follows the OS/2 embedding rules', () => {
    expect(embeddingOf(0)).toBe('installable')
    expect(embeddingOf(2)).toBe('restricted')
    expect(embeddingOf(4)).toBe('preview')
    expect(embeddingOf(8)).toBe('editable')
    expect(embeddingOf(2 | 8)).toBe('editable')
    expect(embeddingOf(0x200)).toBe('bitmap')
    expect(['installable', 'editable', 'preview', 'restricted', 'bitmap'].map((e) => mayTravel(e as never))).toEqual([true, true, false, false, false])
  })

  it('reads font lists and finds fonts in folders', () => {
    expect(familyNames('"Open Sans", Arial, sans-serif')).toEqual(['Open Sans', 'Arial'])
    expect(familyNames("'Noto Serif Tamil',serif")).toEqual(['Noto Serif Tamil'])
    const dir = tmp()
    fs.mkdirSync(path.join(dir, 'sub'))
    fs.writeFileSync(path.join(dir, 'a.ttf'), makeFont('Test Sans'))
    fs.writeFileSync(path.join(dir, 'sub', 'b.otf'), makeFont('Test Sans', 0, true))
    fs.writeFileSync(path.join(dir, 'c.ttf'), makeFont('Other'))
    fs.writeFileSync(path.join(dir, 'broken.ttf'), 'nope')
    const found = scanFonts([dir, path.join(dir, 'missing')])
    expect(found.length).toBe(3)
    const files = filesForFamily(found, 'test  sans')
    expect(files.map((f) => path.basename(f.file))).toEqual(['a.ttf', 'b.otf'])
    expect(filesForFamily(found, 'Test Sans Regular').length).toBe(1)
    expect(systemFontDirs('win32', 'C:\\Users\\x', { WINDIR: 'C:\\Windows' })[0]).toContain('Fonts')
    expect(systemFontDirs('darwin', '/Users/x', {})).toContain('/Library/Fonts')
  })

  it('keeps only fonts that may be used this way, named by their contents', () => {
    const store = new FontStore(path.join(tmp(), 'fonts'))
    expect(store.list()).toEqual([])
    const kept = store.add(makeFont('Test Sans'), 'ttf')!
    expect(kept.family).toBe('Test Sans')
    expect(safeFontName(kept.file)).toBe(true)
    expect(store.add(makeFont('Locked', 2), 'ttf')).toBeNull()
    expect(store.add(Buffer.from('nope'), 'ttf')).toBeNull()
    expect(store.list().map((f) => f.family)).toEqual(['Test Sans'])
    expect(store.read('../../etc/passwd')).toBeNull()
    const script = fontLoadScript([{ ...kept, data: store.read(kept.file)! }])
    expect(script).toContain('"family":"Test Sans"')
    expect(() => new Function(`return ${script}`)).not.toThrow()
  })
})

describe('service files carry verses and fonts', () => {
  it('packs only the verses used, and the list works on a computer without that Bible', () => {
    const a = { dir: tmp(), db: db() }
    const aMedia = path.join(a.dir, 'media')
    fs.mkdirSync(aMedia)
    const aBibles = libraryBibles(a.dir, 'kjv', 'web')
    const svc = createService(a.db, 'Sunday')
    addServiceItem(a.db, svc.id, { kind: 'bible', bibleId: 'my-kjv', ref: { book: 'JHN', chapter: 3, verseStart: 16 }, parallelBibleId: 'my-web' } as never, 'John 3:16')
    const file = path.join(a.dir, 'sunday.zamar')
    const packed = saveServiceFile({ db: a.db, bibles: aBibles, mediaDir: aMedia, appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, file)
    const kjv = packed.manifest.bibles!.find((b) => b.bibleId === 'my-kjv')!
    expect(kjv).toMatchObject({ abbreviation: 'KJV', name: 'Bible kjv', copyright: '© kjv society' })
    // John 3:16 only: not 3:17, and nothing from Genesis.
    expect(kjv.books.map((b) => `${b.code}:${b.verses.map((v) => `${v.chapter}.${v.verse}`).join(',')}`)).toEqual(['JHN:3.16'])
    expect(packed.manifest.bibles!.length).toBe(2)
    aBibles.closeAll()

    // the second computer has neither Bible
    const b = { dir: tmp(), db: db() }
    const bMedia = path.join(b.dir, 'media')
    fs.mkdirSync(bMedia)
    const bBibles = libraryBibles(b.dir)
    const biblesDir = path.join(b.dir, 'bibles')
    const r = openServiceFile({ db: b.db, bibles: bBibles, mediaDir: bMedia, biblesDir, partialName: (n) => `${n} (from lists)` }, file)
    expect(r.biblesMissing).toEqual([])
    expect(r.biblesFromFile).toEqual(['Bible kjv', 'Bible web'])
    const ref = serviceItems(b.db, r.serviceId)[0].ref as { kind: 'bible'; bibleId: string; parallelBibleId?: string }
    expect(isPartialBible(ref.bibleId)).toBe(true)
    expect(ref.parallelBibleId && isPartialBible(ref.parallelBibleId)).toBe(true)
    expect(bBibles.get(ref.bibleId)).toMatchObject({ name: 'Bible kjv (from lists)', abbreviation: 'KJV', copyright: '© kjv society' })
    const built = buildItem(b.db, bBibles, ref as never, DEFAULT_THEME)!
    expect(JSON.stringify(built.slides)).toContain('loved the world')

    // a second file with another verse adds to the same small Bible
    const c = { dir: tmp(), db: db() }
    const cMedia = path.join(c.dir, 'media')
    fs.mkdirSync(cMedia)
    const cBibles = libraryBibles(c.dir, 'kjv')
    const svc2 = createService(c.db, 'Evening')
    addServiceItem(c.db, svc2.id, { kind: 'bible', bibleId: 'my-kjv', ref: { book: 'GEN', chapter: 1, verseStart: 1 } }, 'Genesis 1:1')
    const file2 = path.join(c.dir, 'evening.zamar')
    saveServiceFile({ db: c.db, bibles: cBibles, mediaDir: cMedia, appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc2.id, file2)
    cBibles.closeAll()
    openServiceFile({ db: b.db, bibles: bBibles, mediaDir: bMedia, biblesDir }, file2)
    expect(bBibles.verses(ref.bibleId, { book: 'GEN', chapter: 1, verseStart: 1 }).length).toBe(1)
    expect(bBibles.verses(ref.bibleId, { book: 'JHN', chapter: 3, verseStart: 16 }).length).toBe(1)
    expect(bBibles.verses(ref.bibleId, { book: 'JHN', chapter: 3, verseStart: 17 }).length).toBe(0)

    // with the whole Bible installed, the whole one is used
    bBibles.closeAll()
    const full = libraryBibles(b.dir, 'kjv')
    const again = openServiceFile({ db: b.db, bibles: full, mediaDir: bMedia, biblesDir }, file)
    expect((serviceItems(b.db, again.serviceId)[0].ref as { bibleId: string }).bibleId).toBe('my-kjv')
    full.closeAll()
  })

  it('keeps the old behaviour when no Bible folder is given', () => {
    const a = { dir: tmp(), db: db() }
    const aBibles = libraryBibles(a.dir, 'kjv')
    const svc = createService(a.db, 'Sunday')
    addServiceItem(a.db, svc.id, { kind: 'bible', bibleId: 'my-kjv', ref: { book: 'JHN', chapter: 3, verseStart: 16 } }, 'John 3:16')
    const file = path.join(a.dir, 's.zamar')
    saveServiceFile({ db: a.db, bibles: aBibles, mediaDir: a.dir, appVersion: '1', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, file)
    aBibles.closeAll()
    const b = { dir: tmp(), db: db() }
    const r = openServiceFile({ db: b.db, bibles: libraryBibles(b.dir), mediaDir: b.dir }, file)
    expect(r.biblesMissing).toEqual(['Bible kjv'])
    expect(r.biblesFromFile).toEqual([])
  })

  it('packs fonts the look uses when their licence allows, and installs them on the other computer', () => {
    const a = { dir: tmp(), db: db() }
    const fontsDir = path.join(a.dir, 'system-fonts')
    fs.mkdirSync(fontsDir)
    fs.writeFileSync(path.join(fontsDir, 'test.ttf'), makeFont('Test Sans'))
    fs.writeFileSync(path.join(fontsDir, 'test-bold.ttf'), makeFont('Test Sans', 0, true))
    fs.writeFileSync(path.join(fontsDir, 'locked.ttf'), makeFont('Locked Serif', 2))
    const found = scanFonts([fontsDir])
    const findFonts = (family: string) => filesForFamily(found, family)
    const bibles = libraryBibles(a.dir)
    const svc = createService(a.db, 'Sunday')
    const theme: Theme = { ...DEFAULT_THEME, fontFamily: '"Test Sans", Arial, sans-serif' }
    const file = path.join(a.dir, 'fonts.zamar')
    const packed = saveServiceFile({ db: a.db, bibles, mediaDir: a.dir, appVersion: '1', theme, logo: DEFAULT_LOGO, findFonts }, svc.id, file)
    expect(packed.fontsPacked).toEqual(['Test Sans'])
    expect(packed.manifest.fonts!.length).toBe(2)
    const zip = new ZipReader(file)
    expect(zip.entries.filter((e) => e.name.startsWith('fonts/')).length).toBe(2)
    zip.close()

    const locked = saveServiceFile(
      { db: a.db, bibles, mediaDir: a.dir, appVersion: '1', theme: { ...theme, fontFamily: '"Locked Serif", serif' }, logo: DEFAULT_LOGO, findFonts },
      svc.id,
      path.join(a.dir, 'locked.zamar')
    )
    expect(locked.fontsPacked).toEqual([])
    expect(locked.fontsNotAllowed).toEqual(['Locked Serif'])
    // Fonts that come with Zamar are never packed; neither are fonts this computer lacks.
    expect(wantedFamilies(DEFAULT_THEME)).toEqual([])
    expect(wantedFamilies({ ...theme, fontFamily: 'Nowhere, sans-serif' }, ['"Test Sans"'])).toEqual(['Nowhere', 'Test Sans'])

    const b = { dir: tmp(), db: db() }
    const store = new FontStore(path.join(b.dir, 'fonts'))
    const r = openServiceFile({ db: b.db, bibles: libraryBibles(b.dir), mediaDir: b.dir, fonts: store }, file)
    expect(r.fontsAdded).toEqual(['Test Sans'])
    expect(store.list().map((f) => `${f.family}${f.bold ? ' bold' : ''}`)).toEqual(expect.arrayContaining(['Test Sans', 'Test Sans bold']))
  })
})

describe('check before the service: videos and fonts', () => {
  const media: MediaTest[] = [
    { title: 'Welcome video', file: 'a'.repeat(32) + '.mp4', url: '', mime: 'video/mp4', kind: 'video', serviceItemId: 1 },
    { title: 'Old video', file: 'b'.repeat(32) + '.wmv', url: '', mime: '', kind: 'video', serviceItemId: 2 },
    { title: 'Phone video', file: 'c'.repeat(32) + '.mov', url: '', mime: 'video/quicktime', kind: 'video', serviceItemId: 3 },
    { title: 'Moving background', file: 'd'.repeat(32) + '.mp4', url: '', mime: 'video/mp4', kind: 'video' }
  ]
  const t = (k: WordKey) => word('simple', k)

  it('names each video that will not play, and why', () => {
    const lines = deepCheckLines(media, ['ok', 'broken', 'noPicture', 'slow'], [], t)
    expect(lines.map((l) => `${l.level}:${l.key}:${l.vars?.title}`)).toEqual([
      'problem:check.videoCodec:Old video',
      'problem:check.videoNoPicture:Phone video',
      'warn:check.videoSlow:Moving background'
    ])
    expect(lines[0]).toMatchObject({ serviceItemId: 2, fix: 'item', vars: { ext: '.WMV' } })
    expect(lines[2].fix).toBeUndefined()
    expect(word('pro', 'check.videoCodec', lines[0].vars)).toContain('MP4')
    expect(deepCheckLines(media, ['ok', 'ok', 'ok', 'ok'], [], t)).toEqual([{ level: 'ok', key: 'check.mediaOk', vars: { n: 4 } }])
    expect(deepCheckLines([], [], [], t)).toEqual([])
  })

  it('warns about a font that is not on this computer', () => {
    const fonts: { css: string; installed: Record<string, boolean> }[] = [
      { css: '"Fancy", Arial, sans-serif', installed: { Fancy: false, Arial: true } },
      { css: '"Gone"', installed: { Gone: false } },
      { css: 'sans-serif', installed: {} }
    ]
    const lines = deepCheckLines([], [], fonts, t)
    expect(lines.map((l) => [l.key, l.vars?.font, l.vars?.fallback])).toEqual([
      ['check.fontMissing', 'Fancy', '“Arial”'],
      ['check.fontMissing', 'Gone', word('simple', 'check.fontFallback')]
    ])
    expect(deepCheckLines([], [], [{ css: 'Arial', installed: { Arial: true } }], t)).toEqual([{ level: 'ok', key: 'check.fontsOk' }])
  })

  it('puts the new lines before the computer lines', () => {
    const facts: CheckFacts = { screens: 2, projectorOn: true, items: [], backgroundMissing: false, logoMissing: false, lostMedia: 0, freeMb: 9999, backupToday: true, onBattery: false, locked: true }
    const base = runChecks(facts)
    const extra: CheckLine[] = [{ level: 'problem', key: 'check.videoBroken', vars: { title: 'x' } }]
    const merged = mergeLines(base, extra)
    const at = merged.findIndex((l) => l.key === 'check.videoBroken')
    expect(merged[at + 1].key).toBe('check.power')
    expect(merged.length).toBe(base.length + 1)
  })

  it("finds the videos and fonts in today's list, and the script is valid", () => {
    const d = db()
    const dir = tmp()
    const vid = storeBytes(dir, new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]), 'mp4')
    const pic = storeBytes(dir, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]), 'png')
    const v = addMedia(d, { file: vid, kind: 'video', name: 'Welcome' })
    const p = addMedia(d, { file: pic, kind: 'image', name: 'Sunrise' })
    const gone = addMedia(d, { file: 'e'.repeat(32) + '.mp4', kind: 'video', name: 'Gone' })
    const svc = createService(d, 'Sunday')
    addServiceItem(d, svc.id, { kind: 'media', mediaId: v.id }, 'Welcome')
    addServiceItem(d, svc.id, { kind: 'media', mediaId: p.id }, 'Sunrise')
    addServiceItem(d, svc.id, { kind: 'media', mediaId: gone.id }, 'Gone')
    const bibles = libraryBibles(dir)
    const ctx = { db: d, bibles, mediaDir: dir, theme: { ...DEFAULT_THEME, backgroundVideo: vid, fontFamily: '"Fancy", serif' }, backgroundTitle: 'Moving background' }
    const list = mediaToTest(ctx, svc.id)
    expect(list.map((m) => m.title)).toEqual(['Welcome', 'Moving background'])
    expect(list[0].url).toContain(vid)
    expect(fontsToTest(ctx, svc.id)).toEqual(['"Fancy", serif'])
    const script = mediaFontScript(list, ['"Fancy", serif'])
    expect(() => new Function(`return ${script}`)).not.toThrow()
    expect(script).toContain('"Fancy"')
  })
})

describe('menu and picture browser words', () => {
  it('has every menu word in both versions', () => {
    const menu = Object.keys(WORDS).filter((k) => k.startsWith('menu.'))
    expect(menu.length).toBeGreaterThan(15)
    const src = fs.readFileSync(path.join(__dirname, '../src/main/index.ts'), 'utf8')
    const menuCode = src.slice(src.indexOf('function buildMenu'), src.indexOf('function registerIpc'))
    expect(menuCode).not.toMatch(/label: '/)
    for (const m of menuCode.matchAll(/t\('([\w.]+)'\)/g)) expect(menu).toContain(m[1])
  })

  it('tells the menu when the language changes, and falls back to English for missing words', () => {
    let changed = 0
    const stop = onTranslationChange(() => changed++)
    setTranslation({ 'menu.file': { pro: 'Archivo', simple: 'Archivo' } })
    expect(word('pro', 'menu.file')).toBe('Archivo')
    // a word the translation does not have yet
    expect(word('pro', 'menu.edit')).toBe('Edit')
    setTranslation(null)
    stop()
    setTranslation(null)
    expect(changed).toBe(2)
    expect(word('pro', 'menu.file')).toBe('File')
  })

  it('the picture browser toolbar asks only for words that exist', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/renderer/browser/main.tsx'), 'utf8')
    expect(src).toContain('setTranslation(')
    for (const m of src.matchAll(/\bt\('([\w.]+)'/g)) expect(Object.keys(WORDS)).toContain(m[1])
  })
})

describe('translations in languages/', () => {
  const dir = path.join(__dirname, '../languages')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
  const english = WORDS as Record<string, { pro: string; simple: string }>

  it('has the six languages, listed in index.json', () => {
    const list = readLanguageList(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'))
    for (const code of ['es', 'pt', 'fr', 'hi', 'sw', 'ta']) {
      expect(files, code).toContain(`${code}.json`)
      expect(list.map((l) => l.code), code).toContain(code)
    }
    for (const l of list) expect(files).toContain(`${l.code}.json`)
  })

  for (const f of files) {
    it(`${f}: valid keys, the same {names}, and accepted by Zamar`, () => {
      const text = fs.readFileSync(path.join(dir, f), 'utf8')
      const raw = JSON.parse(text) as { code: string; status?: string; words: Record<string, { pro?: string; simple?: string }> }
      expect(raw.code).toBe(path.basename(f, '.json'))
      expect(raw.status).toMatch(/needs review by a native speaker/)
      const bad: string[] = []
      for (const [key, w] of Object.entries(raw.words)) {
        if (!Object.hasOwn(english, key)) {
          bad.push(`${key}: not a word Zamar has`)
          continue
        }
        for (const mode of ['pro', 'simple'] as const) {
          const t = w[mode]
          if (typeof t !== 'string' || !t.trim()) bad.push(`${key} (${mode}): empty`)
          else if (holes(t) !== holes(english[key][mode])) bad.push(`${key} (${mode}): {names} differ`)
        }
      }
      expect(bad).toEqual([])
      const check = checkLanguageFile(text)
      expect(check.problems).toEqual([])
      // Words added to Zamar after the translation was made are shown in English.
      const m = missingKeys(raw.words)
      expect(m.unknown).toEqual([])
      expect(check.info.done).toBeGreaterThan(check.info.total * 0.5)
    })
  }
})
