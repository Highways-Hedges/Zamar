// Wave 1: the 23 slide transitions churches use most (PowerPoint's names).

import type { Dir, FrameContext, LayerStyle, TransitionDef, TransitionFrame } from './types'
import { barsMask, blindsMask, checkerMask, circleMask, clockMask, combMask, dissolveMask, doorsMask, wipeMask } from './masks'

const FOUR: Dir[] = ['left', 'right', 'up', 'down']
const still: LayerStyle = {}

/** Where a layer sits when it is fully off the slide on the side named. dir = the way things move. */
function offset(dir: Dir, amount: number): string {
  const pct = (amount * 100).toFixed(3)
  if (dir === 'right') return `translate3d(${pct}%, 0, 0)`
  if (dir === 'up') return `translate3d(0, -${pct}%, 0)`
  if (dir === 'down') return `translate3d(0, ${pct}%, 0)`
  return `translate3d(-${pct}%, 0, 0)`
}

const opposite = (dir: Dir): Dir => (dir === 'left' ? 'right' : dir === 'right' ? 'left' : dir === 'up' ? 'down' : dir === 'down' ? 'up' : dir)
const four = (dir: Dir): 'left' | 'right' | 'up' | 'down' => (dir === 'right' || dir === 'up' || dir === 'down' ? dir : 'left')
const upright = (dir: Dir) => dir === 'vertical' || dir === 'up' || dir === 'down'

/** A rectangle growing from the middle (1 = the whole layer). */
function insetFromMiddle(open: number, vertical: boolean | 'both'): string {
  const gap = (Math.max(0, 1 - open) * 50).toFixed(3)
  if (vertical === 'both') return `inset(${gap}% ${gap}%)`
  return vertical ? `inset(0 ${gap}%)` : `inset(${gap}% 0)`
}

export const WAVE1: TransitionDef[] = [
  // ---- subtle
  { id: 'cut', group: 'subtle', simple: true, frame: (p) => ({ out: { opacity: p < 1 ? 1 : 0 }, in: { opacity: p < 1 ? 0 : 1 } }) },
  { id: 'fade', group: 'subtle', simple: true, frame: (p) => ({ out: { opacity: 1 - p }, in: { opacity: p } }) },
  {
    id: 'push',
    group: 'subtle',
    simple: true,
    directions: FOUR,
    frame: (p, { dir }) => ({ out: { transform: offset(dir, p) }, in: { transform: offset(opposite(dir), 1 - p) } })
  },
  {
    // The old slide is pulled away; the new one follows at half the pace underneath.
    id: 'pull',
    group: 'subtle',
    directions: FOUR,
    frame: (p, { dir }) => ({ out: { transform: offset(dir, p) }, in: { transform: offset(opposite(dir), (1 - p) * 0.3), opacity: 0.4 + 0.6 * p }, inOnTop: false })
  },
  { id: 'wipe', group: 'subtle', directions: ['right', 'left', 'down', 'up'], frame: (p, { dir }) => ({ out: still, in: { mask: wipeMask(p, four(dir)) } }) },
  {
    id: 'split',
    group: 'subtle',
    directions: ['horizontal', 'vertical'],
    // "Vertical" parts along an upright line, as PowerPoint's Vertical Out does.
    frame: (p, { dir }) => ({ out: still, in: { clipPath: insetFromMiddle(p, upright(dir)) } })
  },
  {
    id: 'reveal',
    group: 'subtle',
    directions: ['left', 'right'],
    frame: (p, { dir }) => ({
      out: { opacity: Math.max(0, 1 - p * 1.6), transform: offset(dir, p * 0.12) },
      in: { opacity: Math.min(1, Math.max(0, p * 1.6 - 0.3)), transform: offset(opposite(dir), (1 - p) * 0.06) },
      inOnTop: false
    })
  },
  { id: 'randomBars', group: 'subtle', directions: ['horizontal', 'vertical'], frame: (p, { dir }) => ({ out: still, in: { mask: barsMask(p, upright(dir)) } }) },
  {
    id: 'shape',
    group: 'subtle',
    directions: ['out', 'in'],
    frame: (p, { dir }) =>
      dir === 'in'
        ? { out: { clipPath: `circle(${((1 - p) * 75).toFixed(3)}% at center)` }, in: still, inOnTop: false }
        : { out: still, in: { clipPath: `circle(${(p * 75).toFixed(3)}% at center)` } }
  },
  { id: 'uncover', group: 'subtle', directions: FOUR, frame: (p, { dir }) => ({ out: { transform: offset(dir, p) }, in: still, inOnTop: false }) },
  { id: 'cover', group: 'subtle', directions: FOUR, frame: (p, { dir }) => ({ out: still, in: { transform: offset(opposite(dir), 1 - p) } }) },
  {
    id: 'flash',
    group: 'subtle',
    frame: (p) => ({
      out: { opacity: p < 0.25 ? 1 : 0 },
      in: { opacity: p < 0.25 ? 0 : 1 },
      overlay: { background: '#fff', opacity: p < 0.25 ? p / 0.25 : Math.max(0, 1 - (p - 0.25) / 0.75) }
    })
  },
  // ---- exciting
  { id: 'dissolve', group: 'exciting', frame: (p) => ({ out: still, in: { mask: dissolveMask(p) } }) },
  { id: 'checkerboard', group: 'exciting', directions: ['horizontal', 'vertical'], frame: (p, { dir }) => ({ out: still, in: { mask: checkerMask(p, upright(dir)) } }) },
  { id: 'blinds', group: 'exciting', directions: ['horizontal', 'vertical'], frame: (p, { dir }) => ({ out: still, in: { mask: blindsMask(p, upright(dir)) } }) },
  { id: 'clock', group: 'exciting', directions: ['right', 'left'], frame: (p, { dir }) => ({ out: still, in: { mask: clockMask(p, 1, dir === 'left') } }) },
  {
    id: 'zoom',
    group: 'exciting',
    directions: ['in', 'out'],
    frame: (p, { dir }) =>
      dir === 'out'
        ? { out: { transform: `scale(${(1 - p * 0.7).toFixed(4)})`, opacity: 1 - p }, in: { opacity: p }, inOnTop: false }
        : { out: { opacity: 1 - p }, in: { transform: `scale(${(0.3 + 0.7 * p).toFixed(4)})`, opacity: Math.min(1, p * 1.5) } }
  },
  {
    id: 'flip',
    group: 'exciting',
    directions: ['right', 'left'],
    frame: (p, ctx) => {
      const sign = ctx.dir === 'left' ? -1 : 1
      const first = p < 0.5
      return {
        out: { transform: `rotateY(${(sign * Math.min(p, 0.5) * 180).toFixed(3)}deg)`, opacity: first ? 1 : 0 },
        in: { transform: `rotateY(${(-sign * Math.max(0, 1 - p) * 180).toFixed(3)}deg)`, opacity: first ? 0 : 1 },
        perspective: ctx.width * 1.6
      }
    }
  },
  { id: 'cube', group: 'exciting', directions: FOUR, frame: cube },
  {
    id: 'doors',
    group: 'exciting',
    directions: ['vertical', 'horizontal'],
    frame: (p, { dir }) => ({
      out: { mask: doorsMask(p, dir === 'horizontal') },
      in: { transform: `scale(${(0.82 + 0.18 * p).toFixed(4)})`, opacity: 0.3 + 0.7 * p },
      inOnTop: false
    })
  },
  {
    id: 'box',
    group: 'exciting',
    directions: ['out', 'in'],
    frame: (p, { dir }) => (dir === 'in' ? { out: { clipPath: insetFromMiddle(1 - p, 'both') }, in: still, inOnTop: false } : { out: still, in: { clipPath: insetFromMiddle(p, 'both') } })
  },
  { id: 'comb', group: 'exciting', directions: ['horizontal', 'vertical'], frame: (p, { dir }) => ({ out: still, in: { mask: combMask(p, upright(dir)) } }) },
  {
    id: 'ripple',
    group: 'exciting',
    frame: (p) => ({
      out: { transform: `scale(${(1 + 0.04 * Math.sin(Math.PI * p)).toFixed(4)})` },
      in: { mask: circleMask(p, 22), transform: `scale(${(1 + 0.05 * Math.sin(Math.PI * p) * (1 - p)).toFixed(4)})` }
    })
  }
]

/** The two slides sit on neighbouring faces of a box that turns a quarter turn. */
function cube(p: number, ctx: FrameContext): TransitionFrame {
  const sideways = ctx.dir === 'left' || ctx.dir === 'right'
  const depth = (sideways ? ctx.width : ctx.height) / 2
  const sign = ctx.dir === 'left' || ctx.dir === 'down' ? -1 : 1
  const axis = sideways ? 'rotateY' : 'rotateX'
  const face = (angle: number): LayerStyle => ({
    transform: `translateZ(${-depth}px) ${axis}(${angle.toFixed(3)}deg) translateZ(${depth}px)`,
    hideBack: true
  })
  return { out: face(sign * 90 * p), in: face(-sign * 90 * (1 - p)), perspective: (sideways ? ctx.width : ctx.height) * 2.2 }
}
