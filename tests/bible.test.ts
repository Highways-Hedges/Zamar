import { describe, expect, it } from 'vitest'
import { fitVerses, splitLongText } from '../src/shared/bible'

describe('bible slides', () => {
  it('groups short verses and splits long ones', () => {
    const v = (verse: number, text: string) => ({ book: 'JHN', chapter: 3, verse, text })
    const slides = fitVerses([v(16, 'a'.repeat(100)), v(17, 'b'.repeat(100)), v(18, 'c'.repeat(100))], 260, 'John')
    expect(slides).toHaveLength(2)
    expect(slides[0].reference).toBe('John 3:16–17')
    expect(slides[1].reference).toBe('John 3:18')
  })
  it('splits a long verse at sentence boundaries', () => {
    const parts = splitLongText('First part here. Second part is here; third part goes on and on and on.', 40)
    expect(parts[0]).toBe('First part here. Second part is here;')
    expect(parts.every((p) => p.length <= 40)).toBe(true)
  })
})
