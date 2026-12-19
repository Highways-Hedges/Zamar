import { describe, expect, it } from 'vitest'
import { parseReference, formatReference } from '../src/shared/reference'

const p = (s: string) => parseReference(s)

describe('parseReference', () => {
  it('reads John 3:16 typed five different ways', () => {
    for (const s of ['John 3:16', 'jn316', 'jn 3 16', 'Jn 3.16', 'joh 3,16', 'JOHN 3 : 16', 'jhn3:16']) {
      expect(p(s), s).toEqual({ book: 'JHN', chapter: 3, verseStart: 16 })
    }
  })
  it('reads whole chapters', () => {
    expect(p('1 cor 13')).toEqual({ book: '1CO', chapter: 13 })
    expect(p('ps23')).toEqual({ book: 'PSA', chapter: 23 })
    expect(p('Psalm 23')).toEqual({ book: 'PSA', chapter: 23 })
    expect(p('I Samuel 17')).toEqual({ book: '1SA', chapter: 17 })
    expect(p('first john 4')).toEqual({ book: '1JN', chapter: 4 })
  })
  it('reads ranges', () => {
    expect(p('Rom 8:28-30')).toEqual({ book: 'ROM', chapter: 8, verseStart: 28, verseEnd: 30 })
    expect(p('jn316-18')).toEqual({ book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 })
    expect(p('Gen 1:1-2:3')).toEqual({ book: 'GEN', chapter: 1, verseStart: 1, chapterEnd: 2, verseEnd: 3 })
    expect(p('Matt 5–7')).toEqual({ book: 'MAT', chapter: 5, chapterEnd: 7 })
    expect(p('John 3:16 – 17')).toEqual({ book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 })
  })
  it('uses verse counts to split run-together digits', () => {
    const verseCount = (_b: string, ch: number) => (ch === 119 ? 176 : ch === 11 ? 7 : 10)
    expect(parseReference('ps1191', { verseCount })).toEqual({ book: 'PSA', chapter: 119, verseStart: 1 })
  })
  it('knows books by several names', () => {
    expect(p('Song of Solomon 2')?.book).toBe('SNG')
    expect(p('rev 21:4')?.book).toBe('REV')
    expect(p('phil 4:13')?.book).toBe('PHP')
    expect(p('philemon 1')?.book).toBe('PHM')
    expect(p('Isaiah 53')?.book).toBe('ISA')
    expect(p('jude 24')).toEqual({ book: 'JUD', chapter: 1, verseStart: 24 })
  })
  it('understands local book names from the Bible', () => {
    const extraNames = [{ code: 'JHN', name: 'Juan' }, { code: 'GEN', name: 'Génesis' }]
    expect(parseReference('Juan 3:16', { extraNames })).toEqual({ book: 'JHN', chapter: 3, verseStart: 16 })
    expect(parseReference('genesis 1', { extraNames })).toEqual({ book: 'GEN', chapter: 1 })
  })
  it('rejects nonsense', () => {
    expect(p('')).toBeNull()
    expect(p('hello world')).toBeNull()
    expect(p('John 22')).toBeNull()
    expect(p('amazing grace')).toBeNull()
  })
  it('formats', () => {
    expect(formatReference({ book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 })).toBe('John 3:16–17')
    expect(formatReference({ book: 'PSA', chapter: 23 })).toBe('Psalms 23')
  })
})
