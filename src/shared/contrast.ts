// The contrast guard: can the words be read on the background?
// Follows the usual contrast measure (WCAG): 1 = identical colours, 21 = black on white.

import type { ContrastReport } from './types'

export type Rgb = [number, number, number]

/** Words this size are readable from about 3; Zamar aims higher when it fixes a picture. */
export const POOR_BELOW = 3
export const AIM_FOR = 4.5
export const MAX_DIM = 80

export function parseColour(hex: string): Rgb {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [255, 255, 255]
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

export function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrastRatio(a: number, b: number): number {
  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  return (hi + 0.05) / (lo + 0.05)
}

/** A colour under a black wash of `dim` percent. */
const dimmed = ([r, g, b]: Rgb, dim: number): Rgb => {
  const k = 1 - Math.max(0, Math.min(100, dim)) / 100
  return [r * k, g * k, b * k]
}

/** The luminance that `share` (0 to 1) of the samples lie below. */
function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(share * (sorted.length - 1))))]
}

export interface ContrastInput {
  /** The colour of the words. */
  color: string
  /** The plain background colour. */
  background: string
  /** Colours sampled from the background picture where the words sit, or null when there is no picture. */
  picture: Rgb[] | null
  /** A video plays behind the words: it cannot be measured. */
  video: boolean
  /** The darkening the church chose, 0 to 80. */
  dim: number
  /** Whether Zamar may add darkening by itself. */
  guard: boolean
}

export function checkContrast(input: ContrastInput): ContrastReport {
  const words = luminance(parseColour(input.color))
  if (input.video) return { ratio: null, state: 'unknown', guardDim: 0 }
  if (!input.picture || !input.picture.length) {
    const ratio = contrastRatio(words, luminance(parseColour(input.background)))
    return { ratio, state: ratio < POOR_BELOW ? 'poor' : 'ok', guardDim: 0 }
  }
  const light = words >= 0.4
  // Judge by the hardest part of the picture: its brightest tenth under light words, its darkest under dark ones.
  const worst = (dim: number) => {
    const lums = input.picture!.map((c) => luminance(dimmed(c, dim)))
    return contrastRatio(words, percentile(lums, light ? 0.9 : 0.1))
  }
  const chosen = Math.max(0, Math.min(MAX_DIM, input.dim))
  const now = worst(chosen)
  if (now >= AIM_FOR) return { ratio: now, state: 'ok', guardDim: 0 }
  // Darkening only helps light words.
  if (input.guard && light) {
    for (let dim = Math.ceil((chosen + 1) / 5) * 5; dim <= MAX_DIM; dim += 5) {
      const ratio = worst(dim)
      if (ratio >= AIM_FOR || dim === MAX_DIM) return { ratio, state: ratio >= POOR_BELOW ? 'fixed' : 'poor', guardDim: dim }
    }
  }
  return { ratio: now, state: now < POOR_BELOW ? 'poor' : 'ok', guardDim: 0 }
}
