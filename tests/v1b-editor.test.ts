import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  BURST_MS,
  COALESCE_MS,
  HISTORY_LIMIT,
  breakGroup,
  canRedo,
  canUndo,
  changedRange,
  createHistory,
  firstDifference,
  record,
  redo,
  resetHistory,
  undo,
  undoKey
} from '../src/shared/undo'
import { SCRIPT_FONTS, blockDir, isRtl, lineDir, mostlyRtl, withScriptFonts } from '../src/shared/scripts'
import { fitVersions, versionBudget, type Verse } from '../src/shared/bible'
import { buildItem } from '../src/main/items'
import type { BibleStore } from '../src/main/bibles'
import { DEFAULT_THEME, type BibleInfo } from '../src/shared/types'
import { WORDS } from '../src/shared/words'
import { V1B_EDITOR_WORDS } from '../src/shared/words-v1b-editor'

// ---------------------------------------------------------------- undo and redo

interface S {
  title: string
  lyrics: string
}
const s0: S = { title: '', lyrics: '' }

describe('undo history', () => {
  it('undoes and redoes button changes one at a time', () => {
    let h = createHistory(s0)
    h = record(h, { ...h.present, title: 'A' }, { at: 1 })
    h = record(h, { ...h.present, lyrics: 'x' }, { at: 2 })
    expect(canUndo(h)).toBe(true)
    expect(canRedo(h)).toBe(false)
    h = undo(h)
    expect(h.present).toEqual({ title: 'A', lyrics: '' })
    h = undo(h)
    expect(h.present).toEqual(s0)
    expect(canUndo(h)).toBe(false)
    expect(undo(h)).toBe(h)
    h = redo(redo(h))
    expect(h.present).toEqual({ title: 'A', lyrics: 'x' })
    expect(canRedo(h)).toBe(false)
    expect(redo(h)).toBe(h)
  })

  it('makes a burst of typing in one field a single step', () => {
    let h = createHistory(s0)
    let t = 1000
    for (const text of ['A', 'Am', 'Ama', 'Amaz']) h = record(h, { ...h.present, title: text }, { group: 'title', at: (t += 100) })
    expect(h.past).toHaveLength(1)
    h = undo(h)
    expect(h.present.title).toBe('')
  })

  it('starts a new step after a pause, in another field, or after a long burst', () => {
    let h = createHistory(s0)
    h = record(h, { ...h.present, title: 'A' }, { group: 'title', at: 1000 })
    h = record(h, { ...h.present, title: 'Ab' }, { group: 'title', at: 1000 + COALESCE_MS + 1 })
    expect(h.past).toHaveLength(2)
    h = record(h, { ...h.present, lyrics: 'x' }, { group: 'lyrics', at: 3000 })
    expect(h.past).toHaveLength(3)
    // Keep typing without a pause for longer than a burst.
    let t = 3000
    while (t < 3000 + BURST_MS + 500) h = record(h, { ...h.present, lyrics: h.present.lyrics + 'y' }, { group: 'lyrics', at: (t += 200) })
    expect(h.past.length).toBe(4)
  })

  it('never merges into a button change, and breakGroup ends a burst', () => {
    let h = createHistory(s0)
    h = record(h, { ...h.present, lyrics: 'a' }, { at: 1 })
    h = record(h, { ...h.present, lyrics: 'ab' }, { at: 2 })
    expect(h.past).toHaveLength(2)
    h = record(h, { ...h.present, lyrics: 'abc' }, { group: 'lyrics', at: 3 })
    h = breakGroup(h)
    h = record(h, { ...h.present, lyrics: 'abcd' }, { group: 'lyrics', at: 4 })
    expect(h.past).toHaveLength(4)
  })

  it('ignores changes that change nothing, and a new change drops the redo list', () => {
    let h = createHistory(s0)
    expect(record(h, { ...s0 })).toBe(h)
    h = record(h, { ...h.present, title: 'A' })
    h = undo(h)
    expect(canRedo(h)).toBe(true)
    h = record(h, { ...h.present, title: 'B' })
    expect(canRedo(h)).toBe(false)
    expect(h.present.title).toBe('B')
  })

  it('typing after an undo starts its own step', () => {
    let h = createHistory(s0)
    h = record(h, { ...h.present, title: 'A' }, { group: 'title', at: 1 })
    h = record(h, { ...h.present, title: 'AB' }, { group: 'title', at: 1500 })
    h = undo(h)
    h = record(h, { ...h.present, title: 'AC' }, { group: 'title', at: 1600 })
    h = undo(h)
    expect(h.present.title).toBe('A')
  })

  it('keeps at most the step limit', () => {
    let h = createHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 50; i++) h = record(h, i)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    expect(h.past[0]).toBe(50)
  })

  it('resetting forgets everything (a freshly loaded song)', () => {
    const h = resetHistory({ title: 'Loaded', lyrics: 'x' })
    expect(canUndo(h)).toBe(false)
    expect(canRedo(h)).toBe(false)
  })

  it('knows the undo and redo keys on every computer', () => {
    const k = (key: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) =>
      undoKey({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o })
    expect(k('z', { ctrlKey: true })).toBe('undo')
    expect(k('z', { metaKey: true })).toBe('undo')
    expect(k('Z', { ctrlKey: true, shiftKey: true })).toBe('redo')
    expect(k('Z', { metaKey: true, shiftKey: true })).toBe('redo')
    expect(k('y', { ctrlKey: true })).toBe('redo')
    expect(k('z')).toBeNull()
    expect(k('z', { ctrlKey: true, altKey: true })).toBeNull()
    expect(k('x', { ctrlKey: true })).toBeNull()
  })

  it('finds where the text changed, for the cursor', () => {
    expect(firstDifference('abc', 'abX')).toBe(2)
    expect(firstDifference('abc', 'abc')).toBe(3)
    expect(changedRange('Amazing grace', 'Amazing sweet grace')).toEqual({ start: 8, end: 14 })
    expect(changedRange('Amazing sweet grace', 'Amazing grace')).toEqual({ start: 8, end: 8 })
    expect(changedRange('aaa', 'aaaa')).toEqual({ start: 3, end: 4 })
  })
})

// ---------------------------------------------------------------- scripts and right to left

describe('built-in fonts for other scripts', () => {
  it('adds every script font before the generic family', () => {
    const f = withScriptFonts(DEFAULT_THEME.fontFamily)
    expect(f.startsWith('"Inter Variable", Inter,')).toBe(true)
    expect(f.endsWith('Arial, sans-serif')).toBe(false)
    expect(f.endsWith('sans-serif')).toBe(true)
    for (const name of SCRIPT_FONTS) expect(f).toContain(`"${name}"`)
    expect(f.indexOf('Noto Sans Tamil')).toBeLessThan(f.lastIndexOf('sans-serif'))
  })

  it('works for a font with no generic family and does not add a font twice', () => {
    expect(withScriptFonts('Georgia').endsWith('sans-serif')).toBe(true)
    const twice = withScriptFonts(withScriptFonts('Georgia, serif'))
    expect(twice.match(/Noto Sans Tamil/g)).toHaveLength(1)
    expect(twice.endsWith('serif')).toBe(true)
  })

  it('ships a font file for each script font', () => {
    const css = fs.readFileSync(path.join(__dirname, '../src/renderer/common/scriptFonts.css'), 'utf8')
    for (const name of SCRIPT_FONTS) expect(css).toContain(`'${name}'`)
    const files = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1])
    expect(files).toHaveLength(SCRIPT_FONTS.length)
    for (const f of files) expect(fs.existsSync(path.join(__dirname, '../node_modules', f)), f).toBe(true)
    // Each font only loads for its own letters.
    expect(css.match(/unicode-range:/g)).toHaveLength(SCRIPT_FONTS.length)
  })

  it('is loaded by the big screen, singers’ screen, livestream and operator windows', () => {
    for (const w of ['projector', 'stage', 'stream', 'operator']) {
      const src = fs.readFileSync(path.join(__dirname, `../src/renderer/${w}/main.tsx`), 'utf8')
      expect(src, w).toContain("import '../common/scriptFonts.css'")
    }
  })
})

describe('right-to-left words', () => {
  it('finds Arabic, Hebrew, Urdu and Persian lines', () => {
    expect(isRtl('الله محبة')).toBe(true) // Arabic
    expect(isRtl('כי כה אהב אלהים')).toBe(true) // Hebrew
    expect(isRtl('خدا محبت ہے')).toBe(true) // Urdu
    expect(isRtl('خدا محبت است')).toBe(true) // Persian
    expect(isRtl('3. الله')).toBe(true) // numbers first do not decide
    expect(isRtl('Amazing grace')).toBe(false)
    expect(isRtl('अद्भुत अनुग्रह')).toBe(false)
    expect(isRtl('Jesus يسوع')).toBe(false)
    expect(isRtl('')).toBe(false)
  })

  it('sets each line on its own when automatic, or forces it', () => {
    expect(lineDir('auto', 'الله محبة')).toBe('rtl')
    expect(lineDir(undefined, 'God is love')).toBe('auto')
    expect(lineDir('on', 'God is love')).toBe('rtl')
    expect(lineDir('off', 'الله محبة')).toBe('ltr')
  })

  it('places a mixed slide by what most of its lines are', () => {
    expect(mostlyRtl(['الله محبة', 'God is love', 'כי כה אהב'])).toBe(true)
    expect(mostlyRtl(['', 'God is love', '123'])).toBe(false)
    expect(blockDir('auto', ['الله محبة'])).toBe('rtl')
    expect(blockDir('off', ['الله محبة'])).toBe('ltr')
    expect(blockDir('on', ['God'])).toBe('rtl')
  })
})

// ---------------------------------------------------------------- Bible in two or three versions

const v = (verse: number, text: string, chapter = 1): Verse => ({ book: 'JHN', chapter, verse, text })
const words = (n: number) => Array.from({ length: n }, (_, i) => 'w' + (i % 10)).join(' ').slice(0, n)

describe('two or three Bibles on one slide', () => {
  const first = [v(1, words(60)), v(2, words(60)), v(3, words(60)), v(4, words(200)), v(5, words(40))]
  const second = [v(1, words(70)), v(2, words(70)), v(3, words(70)), v(4, words(30)), v(5, words(40))]
  const third = [v(1, words(90)), v(2, words(90)), v(3, words(90)), v(5, words(40))]

  /** Every verse once, in order, with the same verses in every column. */
  const sound = (parts: ReturnType<typeof fitVersions>, others: Verse[][]) => {
    expect(parts.flatMap((p) => p.chunks.map((c) => c.verse))).toEqual(first.map((x) => x.verse))
    for (const p of parts) {
      const here = new Set(p.chunks.map((c) => c.verse))
      p.others.forEach((col, i) => {
        for (const c of col) expect(here.has(c.verse)).toBe(true)
        // A verse a Bible lacks is just left out.
        expect(col.length).toBe(p.chunks.filter((c) => others[i].some((o) => o.verse === c.verse)).length)
      })
    }
  }

  it('under each other: all Bibles together fit the slide', () => {
    const parts = fitVersions(first, [second], 260, 'John', 'under')
    sound(parts, [second])
    for (const p of parts) {
      const total = p.chunks.reduce((a, c) => a + c.text.length + 4, 0) + p.others.flat().reduce((a, c) => a + c.text.length + 4, 0)
      if (p.chunks.length > 1) expect(total).toBeLessThanOrEqual(260)
    }
    expect(parts[0].reference).toBe('John 1:1')
  })

  it('side by side: every column fits its share, and a long verse gets a slide alone', () => {
    const budget = versionBudget(300, 3, 'side')
    expect(budget).toBe(100)
    const parts = fitVersions(first, [second, third], 300, 'John', 'side')
    sound(parts, [second, third])
    for (const p of parts) {
      const cols = [p.chunks, ...p.others]
      if (p.chunks.length > 1) for (const col of cols) expect(col.reduce((a, c) => a + c.text.length + 4, 0)).toBeLessThanOrEqual(budget)
    }
    // Verse 4 is long in the first Bible: alone on its slide.
    expect(parts.find((p) => p.chunks.some((c) => c.verse === 4))!.chunks).toHaveLength(1)
    // Verse 5 is short everywhere but has no room next to verse 4.
    expect(parts[parts.length - 1].chunks.map((c) => c.verse)).toEqual([5])
  })

  it('side by side groups verses when the columns have room', () => {
    const short = [v(1, 'a b c'), v(2, 'd e f'), v(3, 'g h i')]
    const parts = fitVersions(short, [short], 260, 'John', 'side')
    expect(parts).toHaveLength(1)
    expect(parts[0].reference).toBe('John 1:1\u20133')
    expect(parts[0].others[0]).toHaveLength(3)
  })

  it('splits more when side by side than one Bible alone would', () => {
    const many = Array.from({ length: 12 }, (_, i) => v(i + 1, words(50)))
    const one = fitVersions(many, [], 260, 'John', 'side')
    const two = fitVersions(many, [many], 260, 'John', 'side')
    const three = fitVersions(many, [many, many], 260, 'John', 'side')
    expect(one.length).toBeLessThan(two.length)
    expect(two.length).toBeLessThan(three.length)
  })

  it('keeps chapter breaks in the reference', () => {
    const parts = fitVersions([v(36, 'a', 1), v(1, 'b', 2)], [[v(36, 'x', 1), v(1, 'y', 2)]], 260, 'John', 'side')
    expect(parts[0].reference).toBe('John 1:36\u20132:1')
  })
})

describe('Bible item with several translations', () => {
  const info = (id: string, abbreviation: string): BibleInfo => ({ id, name: id + ' Bible', abbreviation, language: 'en', copyright: id + ' ©', bundled: true, books: [] })
  const list = { kjv: info('kjv', 'KJV'), web: info('web', 'WEB'), ara: info('ara', 'SVD') }
  const texts: Record<string, Verse[]> = {
    kjv: [v(16, 'For God so loved the world'), v(17, 'For God sent not his Son')],
    web: [v(16, 'For God so loved the world'), v(17, 'For God didn’t send his Son')],
    ara: [v(16, 'لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ'), v(17, 'لأَنَّهُ لَمْ يُرْسِلِ اللهُ ابْنَهُ')]
  }
  const store = {
    get: (id: string) => list[id as keyof typeof list],
    verses: (id: string) => texts[id] ?? [],
    bookName: () => 'John',
    label: () => 'John 3:16-17'
  } as unknown as BibleStore
  const ref = { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 } as never

  it('puts three Bibles side by side with their names', () => {
    const item = buildItem(null as never, store, { kind: 'bible', bibleId: 'kjv', ref, parallelBibleId: 'web', thirdBibleId: 'ara', versionsLayout: 'side' }, DEFAULT_THEME)!
    expect(item.title).toBe('John 3:16-17 (KJV + WEB + SVD)')
    const c = item.slides[0].content
    expect(c).toMatchObject({ kind: 'bible', columns: true, abbreviation: 'KJV', parallel: { abbreviation: 'WEB' }, third: { abbreviation: 'SVD' } })
    if (c.kind !== 'bible') throw new Error()
    expect(c.footer).toContain('ara ©')
  })

  it('stacks them by default, and ignores a repeated or missing Bible', () => {
    const item = buildItem(null as never, store, { kind: 'bible', bibleId: 'kjv', ref, parallelBibleId: 'web', thirdBibleId: 'web' }, DEFAULT_THEME)!
    const c = item.slides[0].content
    expect(c).toMatchObject({ kind: 'bible', parallel: { abbreviation: 'WEB' } })
    expect(c).not.toHaveProperty('third')
    expect(c).not.toHaveProperty('columns')
    const gone = buildItem(null as never, store, { kind: 'bible', bibleId: 'kjv', ref, thirdBibleId: 'nope' }, DEFAULT_THEME)!
    expect(gone.title).toBe('John 3:16-17 (KJV)')
  })
})

describe('editor words', () => {
  it('are all in the word list', () => {
    for (const k of Object.keys(V1B_EDITOR_WORDS)) expect(WORDS).toHaveProperty([k])
  })
})
