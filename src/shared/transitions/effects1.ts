// Wave 1: 25 ways for words to arrive (PowerPoint's entrance effects).
// Each one also works as an exit, played backwards.

import type { EffectDef } from './types'
import { barsMask, blindsMask, checkerMask, clockMask, dissolveMask, stripsMask, wedgeMask, wipeMask } from './masks'

const n = (v: number) => v.toFixed(4)
/** Overshoots a little and settles, for effects that bounce. */
const spring = (p: number) => 1 - Math.cos(p * Math.PI * 2.5) * Math.exp(-p * 5) * (1 - p)

export const EFFECTS1: EffectDef[] = [
  { id: 'appear', frame: (p) => ({ opacity: p > 0 ? 1 : 0 }) },
  { id: 'fade', simple: true, frame: (p) => ({ opacity: p }) },
  { id: 'flyIn', simple: true, frame: (p, { height }) => ({ transform: `translate3d(0, ${n((1 - p) * height * 0.6)}px, 0)`, opacity: Math.min(1, p * 3) }) },
  { id: 'floatIn', frame: (p) => ({ transform: `translate3d(0, ${n((1 - p) * 0.6)}em, 0)`, opacity: p }) },
  { id: 'riseUp', frame: (p) => ({ transform: `translate3d(0, ${n((1 - spring(p)) * 1.2)}em, 0)`, opacity: Math.min(1, p * 2.5) }) },
  { id: 'peekIn', frame: (p) => ({ transform: `translate3d(0, ${n((1 - p) * 100)}%, 0)`, clipPath: `inset(0 0 ${n((1 - p) * 100)}% 0)` }) },
  { id: 'wipe', frame: (p) => ({ mask: wipeMask(p, 'right', 10) }) },
  { id: 'split', frame: (p) => ({ clipPath: `inset(0 ${n((1 - p) * 50)}%)` }) },
  { id: 'box', frame: (p) => ({ clipPath: `inset(${n((1 - p) * 50)}% ${n((1 - p) * 50)}%)` }) },
  { id: 'circle', frame: (p) => ({ clipPath: `circle(${n(p * 75)}% at center)` }) },
  {
    id: 'diamond',
    frame: (p) => {
      const r = p * 100
      return { clipPath: `polygon(50% ${n(50 - r)}%, ${n(50 + r)}% 50%, 50% ${n(50 + r)}%, ${n(50 - r)}% 50%)` }
    }
  },
  {
    id: 'plus',
    frame: (p) => {
      const a = n(50 - p * 50)
      const b = n(50 + p * 50)
      return { clipPath: `polygon(${a}% 0, ${b}% 0, ${b}% ${a}%, 100% ${a}%, 100% ${b}%, ${b}% ${b}%, ${b}% 100%, ${a}% 100%, ${a}% ${b}%, 0 ${b}%, 0 ${a}%, ${a}% ${a}%)` }
    }
  },
  { id: 'wheel', frame: (p) => ({ mask: clockMask(p, 4) }) },
  { id: 'wedge', frame: (p) => ({ mask: wedgeMask(p) }) },
  { id: 'strips', frame: (p) => ({ mask: stripsMask(p, true, true, 6) }) },
  { id: 'blinds', frame: (p) => ({ mask: blindsMask(p, false, 6) }) },
  { id: 'checkerboard', frame: (p) => ({ mask: checkerMask(p, false, 16, 4) }) },
  { id: 'randomBars', frame: (p) => ({ mask: barsMask(p, false, 24) }) },
  { id: 'dissolveIn', frame: (p) => ({ mask: dissolveMask(p, 40, 8) }) },
  { id: 'zoom', frame: (p) => ({ transform: `scale(${n(0.2 + 0.8 * p)})`, opacity: Math.min(1, p * 2) }) },
  { id: 'expand', frame: (p) => ({ transform: `scaleX(${n(0.6 + 0.4 * p)})`, opacity: p }) },
  { id: 'stretch', frame: (p) => ({ transform: `scaleX(${n(Math.max(0.001, p))})` }) },
  { id: 'growTurn', frame: (p) => ({ transform: `scale(${n(0.3 + 0.7 * p)}) rotate(${n((1 - p) * -90)}deg)`, opacity: p }) },
  { id: 'swivel', frame: (p) => ({ transform: `perspective(1200px) rotateY(${n((1 - p) * 360)}deg)`, opacity: Math.min(1, p * 3) }) },
  { id: 'bounce', frame: (p) => ({ transform: `translate3d(0, ${n(-bounceHeight(p))}em, 0)`, opacity: Math.min(1, p * 5) }) }
]

/** Height of a ball dropped from 3 and bouncing three times, each lower. */
function bounceHeight(p: number): number {
  if (p >= 1) return 0
  if (p < 0.4) return 3 * (1 - (p / 0.4) ** 2)
  if (p < 0.7) return 1.1 * (1 - ((p - 0.55) / 0.15) ** 2)
  if (p < 0.9) return 0.4 * (1 - ((p - 0.8) / 0.1) ** 2)
  return 0.12 * (1 - ((p - 0.95) / 0.05) ** 2)
}
