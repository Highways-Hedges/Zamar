import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { WORDS, word, type WordKey } from '../src/shared/words'

const keys = Object.keys(WORDS) as WordKey[]
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')

// Words a first-time volunteer should never have to learn.
const JARGON = /\b(import\w*|theme|arrangement|projector|operator|output|lyrics|opacity|metadata|live|preview|stage display|clear text|library|render\w*|sync\w*|format|osis|zefania|usfm|openlyrics|chordpro)\b/i
// Pro-only screens and fields: their words are never shown in Simple mode.
const PRO_ONLY = /^(import\.(apps|appsHint|appsHelp|colSections|colCopyright)|editor\.(author|ccli|copyright|tags|tagsExample|lines|whole|history|historyHide|historyTitle|historyNone|restore|orderTitle|orderHint|reset|optional)|settings\.(otherColor|shadow|songs|centred|left|bibleVerses|verseNumbers|perSlide|library|libraryHint|openLibrary)|foot\.(black|clear|logo|find|bible)|(listen|record|roles|addons|span)\.pro\.[\w.]+)$/

describe('simple and pro words', () => {
  it('has both versions of every word', () => {
    for (const k of keys) {
      expect(WORDS[k].pro.trim(), k).not.toBe('')
      expect(WORDS[k].simple.trim(), k).not.toBe('')
    }
  })

  it('never uses a blank in the simple words that the pro words lack', () => {
    for (const k of keys) {
      const pro = holes(WORDS[k].pro).split(',')
      for (const h of holes(WORDS[k].simple).split(',').filter(Boolean)) expect(pro, k).toContain(h)
    }
  })

  it('keeps jargon out of the simple words', () => {
    const bad = keys.filter((k) => !PRO_ONLY.test(k) && JARGON.test(WORDS[k].simple)).map((k) => `${k}: ${WORDS[k].simple}`)
    expect(bad).toEqual([])
  })

  it('keeps simple sentences short', () => {
    for (const k of keys) {
      for (const sentence of WORDS[k].simple.split(/[.?!]\s/)) expect(sentence.split(/\s+/).length, `${k}: ${sentence}`).toBeLessThanOrEqual(22)
    }
  })

  it('fills in blanks', () => {
    expect(word('pro', 'import.newSongs', { n: 3 })).toBe('3 new songs')
    expect(word('simple', 'header.black')).toBe('Blank screen')
    expect(word('pro', 'header.black')).toBe('Black')
  })

  it('every word a screen asks for exists', () => {
    const dir = path.join(__dirname, '../src')
    const used = new Set<string>()
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name)
        if (f.isDirectory()) walk(p)
        else if (/\.tsx?$/.test(f.name) && f.name !== 'words.ts') for (const m of fs.readFileSync(p, 'utf8').matchAll(/\bt\('([a-zA-Z.]+)'/g)) used.add(m[1])
      }
    }
    walk(dir)
    expect(used.size).toBeGreaterThan(100)
    for (const k of used) expect(keys, k).toContain(k)
  })
})
