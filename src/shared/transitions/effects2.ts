// Wave 2 word effects: the rest of PowerPoint's entrances, its emphasis
// effects (the words arrive and then do something to catch the eye) and
// straight and curved paths. Like wave 1, each also plays backwards as an exit.

import type { EffectDef, EffectKind, FrameContext, LayerStyle } from './types'
import { clockMask, wipeMask } from './masks'

const n = (v: number) => v.toFixed(4)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
/** Overshoots a little and settles. */
const spring = (p: number) => 1 - Math.cos(p * Math.PI * 2.5) * Math.exp(-p * 5) * (1 - p)
/** 0 at both ends, 1 in the middle. */
const hump = (p: number) => Math.sin(clamp(p) * Math.PI)

/** At rest (p = 1) the words carry no styles at all; `body` draws the way there. */
function make(id: string, kind: EffectKind, body: (p: number, ctx: FrameContext) => LayerStyle): EffectDef {
  return { id, kind, frame: (p, ctx) => (p >= 1 ? {} : body(Math.max(0, p), ctx)) }
}

/** Emphasis effects need the words there first: a very quick fade, then the show. */
const emphasis = (id: string, body: (p: number) => LayerStyle): EffectDef =>
  make(id, 'emphasis', (p, ctx) => {
    const s = body(p)
    // A repeat (ctx.again) starts with the words already there.
    return ctx.again ? s : { ...s, opacity: (s.opacity ?? 1) * clamp(p * 8) }
  })

const ENTRANCES: EffectDef[] = [
  make('basicZoom', 'entrance', (p) => ({ transform: `scale(${n(Math.max(0.001, p))})` })),
  make('centerRevolve', 'entrance', (p) => ({ transformOrigin: '50% 300%', transform: `rotate(${n((1 - p) * -60)}deg)`, opacity: clamp(p * 2.5) })),
  make('compress', 'entrance', (p) => ({ transform: `scaleX(${n(1 + (1 - p) * 1.6)})`, opacity: p })),
  make('floatDown', 'entrance', (p) => ({ transform: `translate3d(0, ${n(-(1 - p) * 0.6)}em, 0)`, opacity: p })),
  make('spinner', 'entrance', (p) => ({ transform: `scale(${n(Math.max(0.001, p))}) rotate(${n((1 - p) * -540)}deg)`, opacity: clamp(p * 2) })),
  make('boomerang', 'entrance', (p) => ({ transform: `perspective(1200px) rotateY(${n((1 - p) * -200)}deg) rotate(${n((1 - p) * -30)}deg) scale(${n(0.3 + 0.7 * p)})`, opacity: clamp(p * 2.5) })),
  // Up from the bottom edge at a steady pace, like the names at the end of a film.
  make('credits', 'entrance', (p, { height }) => ({ transform: `translate3d(0, ${n((1 - p) * height)}px, 0)` })),
  make('curveUp', 'entrance', (p) => ({ transform: `translate3d(${n(-((1 - p) ** 2) * 2.5)}em, ${n((1 - p) * 2.2)}em, 0) scale(${n(0.6 + 0.4 * p)})`, opacity: clamp(p * 2) })),
  make('drop', 'entrance', (p, { height }) => ({ transform: `translate3d(0, ${n(-(1 - spring(p)) * height * 0.4)}px, 0)`, opacity: clamp(p * 4) })),
  make('flip', 'entrance', (p) => ({ transform: `perspective(1200px) rotateX(${n((1 - p) * 90)}deg)`, opacity: clamp(p * 2.5) })),
  make('pinwheel', 'entrance', (p) => ({ mask: clockMask(p, 6), transform: `rotate(${n((1 - p) * 240)}deg) scale(${n(0.4 + 0.6 * p)})` })),
  make('spiralIn', 'entrance', (p) => {
    const turn = (1 - p) * Math.PI * 3
    const far = (1 - p) * 5
    return { transform: `translate3d(${n(Math.cos(turn) * far)}em, ${n(Math.sin(turn) * far)}em, 0) scale(${n(0.2 + 0.8 * p)})`, opacity: clamp(p * 2.5) }
  }),
  make('whip', 'entrance', (p) => ({ transformOrigin: 'left bottom', transform: `translate3d(${n(-(1 - spring(p)) * 2.5)}em, 0, 0) skewX(${n((1 - spring(p)) * -35)}deg)`, opacity: clamp(p * 4) }))
]

const EMPHASIS: EffectDef[] = [
  emphasis('pulse', (p) => ({ transform: `scale(${n(1 + 0.12 * hump(p))})` })),
  // A warm glow that swells and fades.
  emphasis('colorPulse', (p) => ({ filter: `drop-shadow(0 0 0.18em rgba(255, 196, 84, ${n(hump(p))})) brightness(${n(1 + 0.25 * hump(p))})` })),
  emphasis('teeter', (p) => ({ transform: `rotate(${n(Math.sin(p * Math.PI * 4) * 4 * (1 - p))}deg)` })),
  emphasis('spin', (p) => ({ transform: `rotate(${n(p * 360)}deg)` })),
  emphasis('growShrink', (p) => ({ transform: `scale(${n(1 + 0.45 * hump(p))})` })),
  emphasis('desaturate', (p) => ({ filter: `grayscale(${n(1 - p)}) brightness(${n(0.7 + 0.3 * p)})` })),
  emphasis('darken', (p) => ({ filter: `brightness(${n(1 - 0.55 * hump(p))})` })),
  emphasis('lighten', (p) => ({ filter: `brightness(${n(1 + 0.9 * hump(p))})` })),
  emphasis('transparency', (p) => ({ opacity: 1 - 0.65 * hump(p) })),
  emphasis('boldFlash', (p) => {
    const flash = Math.max(0, 1 - Math.abs(p - 0.3) / 0.3)
    return { transform: `scale(${n(1 + 0.16 * flash)})`, filter: `brightness(${n(1 + 1.2 * flash)})` }
  }),
  emphasis('shimmer', (p) => ({ transform: `scale(${n(1 + 0.07 * Math.sin(p * Math.PI * 3) * (1 - p))})`, filter: `brightness(${n(1 + 0.6 * Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p))})` })),
  emphasis('blink', (p) => ({ opacity: Math.floor(p * 6) % 2 === 0 ? 1 : 0.15 })),
  emphasis('wave', (p) => ({ transform: `translate3d(0, ${n(-Math.sin(p * Math.PI * 2) * 0.4 * (1 - p))}em, 0)` })),
  // Painted in from the left, bright at first like wet paint.
  make('brushColor', 'emphasis', (p) => ({ mask: wipeMask(p, 'right', 25), filter: `brightness(${n(1.7 - 0.7 * p)})` }))
]

/** A quarter of a circle into place: `sx`, `sy` say which corner it comes from. */
const arc = (id: string, sx: number, sy: number): EffectDef =>
  make(id, 'path', (p) => {
    const turn = ((1 - p) * Math.PI) / 2
    return { transform: `translate3d(${n(sx * Math.sin(turn) * 4)}em, ${n(sy * (1 - Math.cos(turn)) * 4)}em, 0)`, opacity: clamp(p * 3) }
  })

const PATHS: EffectDef[] = [
  make('pathLeft', 'path', (p, { width }) => ({ transform: `translate3d(${n(-(1 - p) * width * 0.5)}px, 0, 0)`, opacity: clamp(p * 3) })),
  make('pathRight', 'path', (p, { width }) => ({ transform: `translate3d(${n((1 - p) * width * 0.5)}px, 0, 0)`, opacity: clamp(p * 3) })),
  make('pathDown', 'path', (p, { height }) => ({ transform: `translate3d(0, ${n(-(1 - p) * height * 0.5)}px, 0)`, opacity: clamp(p * 3) })),
  arc('arcUp', -1, 1),
  arc('arcDown', -1, -1),
  arc('arcLeft', 1, 1),
  arc('arcRight', 1, -1)
]

export const EFFECTS2: EffectDef[] = [...ENTRANCES, ...EMPHASIS, ...PATHS]
