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
