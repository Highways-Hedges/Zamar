// The pieces of a slide's words that a word effect brings in one after another,
// and how many presses of Next a slide needs when lines wait for a click.

import type { SlideContent } from '../types'
import type { WordEffectSpec } from './types'

/** Lines of a song slide, or verses (and parts of verses) of a Bible slide. */
export function lineCount(slide: SlideContent | null | undefined): number {
  if (!slide) return 0
  if (slide.kind === 'song') return slide.text.split('\n').length
  if (slide.kind === 'bible') return slide.chunks.length
  return 0
}

/**
 * How many lines appear one press at a time on this slide.
 * 0 = everything arrives without waiting.
 */
export function buildSteps(slide: SlideContent | null | undefined, effect: WordEffectSpec | null | undefined): number {
  if (!effect || !effect.onClick || effect.id === 'none' || effect.by !== 'line') return 0
  const n = lineCount(slide)
  return n > 1 ? n : 0
}

// Scripts whose letters join up or combine (Arabic, Indic, Thai and their
// neighbours): cut into letters they would no longer join, so their words stay whole.
const JOINED = /[\u0590-\u08FF\u0900-\u0DFF\u0E00-\u0EFF\u0F00-\u0FFF\u1000-\u109F\u1780-\u18AF\uA800-\uABFF\uFB1D-\uFDFF\uFE70-\uFEFF]/

const graphemes: Intl.Segmenter | null = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/**
 * The letters of one word for a letter-by-letter reveal. Accented letters and
 * emoji stay in one piece; words in joined-up scripts come back whole.
 */
export function letters(word: string): string[] {
  if (!word) return []
  if (JOINED.test(word)) return [word]
  return graphemes ? [...graphemes.segment(word)].map((s) => s.segment) : Array.from(word)
}
