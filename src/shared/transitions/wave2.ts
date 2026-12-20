// Wave 2: the rest of PowerPoint's transitions. With wave 1 that makes all 49.
// "Exciting" ones break the old slide up or carry it off; "dynamic" ones are
// made for the words layer, where they move the words and leave the
// background alone; Smart move slides lines that stay to their new places.

import type { Dir, FrameContext, LayerStyle, TransitionDef, TransitionFrame, TransitionGroup } from './types'
import { doorsMask, wipeMask } from './masks'
import { drapeMask, glitterMask, honeycombMask, shardsMask, shredMask } from './masks2'

const FOUR: Dir[] = ['left', 'right', 'up', 'down']
const SIDES: Dir[] = ['left', 'right']
const still: LayerStyle = {}
const n = (v: number) => v.toFixed(3)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
/** -1 when things move left (or up), 1 when they move right (or down). */
const way = (dir: Dir) => (dir === 'left' || dir === 'up' ? -1 : 1)
const upright = (dir: Dir) => dir === 'up' || dir === 'down' || dir === 'vertical'
const four = (dir: Dir): 'left' | 'right' | 'up' | 'down' => (dir === 'right' || dir === 'up' || dir === 'down' ? dir : 'left')

type Body = (p: number, ctx: FrameContext) => TransitionFrame

/**
 * Every wave 2 transition starts on the untouched old slide and ends on the
 * untouched new one; `body` only has to draw the moments in between.
 */
function make(id: string, group: TransitionGroup, directions: Dir[] | undefined, body: Body, extra: Partial<TransitionDef> = {}): TransitionDef {
  return {
    id,
    group,
    ...(directions ? { directions } : {}),
    ...extra,
    frame: (p, ctx) => (p <= 0 ? { out: still, in: { opacity: 0 } } : p >= 1 ? { out: { opacity: 0 }, in: still } : body(p, ctx))
  }
}

/** Slides along x (sideways) or y by a share of the layer's own size. */
const shift = (dir: Dir, amount: number) => (upright(dir) ? `translate3d(0, ${n(way(dir) * amount * 100)}%, 0)` : `translate3d(${n(way(dir) * amount * 100)}%, 0, 0)`)

const EXCITING: TransitionDef[] = [
  // The old slide tips over on one bottom corner and drops away.
  make('fallOver', 'exciting', SIDES, (p, { dir }) => ({
    out: { transformOrigin: `${dir === 'left' ? 'left' : 'right'} bottom`, transform: `rotate(${n(way(dir) * p * p * 88)}deg)`, opacity: 1 - clamp((p - 0.75) / 0.25) },
    in: still,
    inOnTop: false
  })),
  // The new slide falls over the old one like a cloth.
  make('drape', 'exciting', SIDES, (p, { dir }) => ({
    out: still,
    in: { mask: drapeMask(p), transformOrigin: 'center top', transform: `skewX(${n(way(dir) * (1 - p) * 6)}deg)` }
  })),
  // The old slide parts in the middle like stage curtains.
  make('curtains', 'exciting', undefined, (p) => ({
    out: { mask: doorsMask(p, false), transform: `scale(${n(1 + 0.06 * p)})` },
    in: { transform: `scale(${n(0.86 + 0.14 * p)})`, opacity: 0.35 + 0.65 * p },
    inOnTop: false
  })),
  // The old slide is blown away like a flag in the wind.
  make('wind', 'exciting', ['right', 'left'], (p, { dir }) => ({
    out: { transformOrigin: dir === 'left' ? 'right center' : 'left center', transform: `${shift(dir, p * 1.05)} skewX(${n(-way(dir) * Math.sin(p * Math.PI) * 22)}deg) scaleX(${n(1 - 0.35 * p)})`, opacity: 1 - p * p },
    in: still,
    inOnTop: false
  })),
  // The old slide is whisked off like a cloth in a magic trick.
  make('prestige', 'exciting', undefined, (p) => ({
    out: { transformOrigin: 'center top', transform: `translate3d(0, ${n(-p * 108)}%, 0) scaleX(${n(1 - 0.45 * Math.sin(p * Math.PI))})`, mask: wipeMask(1 - p * 0.6, 'down', 30) },
    in: still,
    inOnTop: false
  })),
  // The old slide breaks into shards.
  make('fracture', 'exciting', undefined, (p) => ({
    out: { mask: shardsMask(1 - p), transform: `scale(${n(1 + 0.18 * p)})`, opacity: 1 - p * p * 0.6 },
    in: { transform: `scale(${n(0.92 + 0.08 * p)})`, opacity: clamp(p * 1.4) },
    inOnTop: false
  })),
  // The old slide is crumpled up and dropped.
  make('crush', 'exciting', undefined, (p) => ({
    out: {
      transform: `translate3d(0, ${n(p * p * 70)}%, 0) scale(${n(1 - 0.88 * clamp(p * 1.3))}, ${n(1 - 0.92 * clamp(p * 1.5))}) rotate(${n(Math.sin(p * 22) * 5 * (1 - p))}deg)`,
      opacity: 1 - clamp((p - 0.7) / 0.3)
    },
    in: { opacity: clamp(p * 1.6) },
    inOnTop: false
  })),
  // The old slide peels away from one bottom corner.
  make('peelOff', 'exciting', SIDES, (p, { dir }) => {
    const top = 165 - p * 230
    const bottom = top - 65
    const clipPath = dir === 'left' ? `polygon(0 0, ${n(top)}% 0, ${n(bottom)}% 100%, 0 100%)` : `polygon(100% 0, ${n(100 - top)}% 0, ${n(100 - bottom)}% 100%, 100% 100%)`
    return { out: { clipPath, filter: `brightness(${n(1 - 0.25 * p)})` }, in: still, inOnTop: false }
  }),
  // The old slide turns like the page of a book.
  make('pageCurl', 'exciting', SIDES, (p, ctx) => ({
    out: {
      transformOrigin: ctx.dir === 'left' ? 'left center' : 'right center',
      transform: `rotateY(${n(way(ctx.dir) * p * 105)}deg)`,
      filter: `brightness(${n(1 - 0.4 * p)})`,
      opacity: 1 - clamp((p - 0.85) / 0.15)
    },
    in: still,
    inOnTop: false,
    perspective: ctx.width * 1.8
  })),
  // The old slide folds up into a paper plane and flies off.
  make('airplane', 'exciting', ['right', 'left'], (p, { dir }) => {
    const fold = clamp(p / 0.35)
    const fly = clamp((p - 0.3) / 0.7)
    return {
      out: {
        transform: `translate3d(${n(way(dir) * fly * fly * 140)}%, ${n(-fly * fly * 55)}%, 0) rotate(${n(-way(dir) * fly * 14)}deg) scale(${n(1 - 0.72 * fold)}, ${n(1 - 0.9 * fold)})`,
        opacity: 1 - clamp((p - 0.85) / 0.15)
      },
      in: still,
      inOnTop: false
    }
  }),
  // The old slide folds into a paper bird and flaps away.
  make('origami', 'exciting', SIDES, (p, ctx) => {
    const fold = clamp(p / 0.4)
    const fly = clamp((p - 0.35) / 0.65)
    return {
      out: {
        transform: `translate3d(${n(way(ctx.dir) * fly * fly * 120)}%, ${n(-fly * 70 + Math.sin(fly * Math.PI * 5) * 6)}%, 0) rotateY(${n(way(ctx.dir) * fold * 62)}deg) rotate(${n(way(ctx.dir) * fold * 18)}deg) scale(${n(1 - 0.78 * fold)})`,
        opacity: 1 - clamp((p - 0.85) / 0.15)
      },
      in: still,
      inOnTop: false,
      perspective: ctx.width * 1.4
    }
  }),
  // Six-sided cells of the new slide grow in from the middle.
  make('honeycomb', 'exciting', undefined, (p) => ({ out: still, in: { mask: honeycombMask(p), transform: `scale(${n(1.08 - 0.08 * p)})` } })),
  // The new slide sparkles in across the old one.
  make('glitter', 'exciting', ['right', 'left', 'down', 'up'], (p, { dir }) => ({
    out: still,
    in: { mask: glitterMask(p, four(dir)) },
    overlay: { background: '#fff', opacity: 0.14 * Math.sin(p * Math.PI) }
  })),
  // The old slide swirls away and the new one swirls in.
  make('vortex', 'exciting', ['right', 'left'], (p, { dir }) => ({
    out: { transform: `rotate(${n(way(dir) * p * 300)}deg) scale(${n(1 - p)})`, opacity: 1 - p },
    in: { transform: `rotate(${n(-way(dir) * (1 - p) * 300)}deg) scale(${n(Math.max(0.001, p))})`, opacity: clamp(p * 1.5) }
  })),
  // The old slide is torn into strips that pull away.
  make('shred', 'exciting', ['vertical', 'horizontal'], (p, { dir }) => ({
    out: { mask: shredMask(1 - p, 18, dir === 'horizontal'), transform: `scale(${n(1 + 0.08 * p)})` },
    in: { transform: `scale(${n(0.94 + 0.06 * p)})`, opacity: clamp(p * 1.5) },
    inOnTop: false
  })),
  // The two slides swap places, one passing behind the other.
  make('switch', 'exciting', ['right', 'left'], (p, ctx) => {
    const swing = Math.sin(p * Math.PI)
    return {
      out: { transform: `translate3d(${n(-way(ctx.dir) * swing * 55)}%, 0, ${n(-p * ctx.width * 0.35)}px) rotateY(${n(way(ctx.dir) * swing * 18)}deg)`, opacity: 1 - clamp((p - 0.6) / 0.4) },
      in: { transform: `translate3d(${n(way(ctx.dir) * swing * 55)}%, 0, ${n(-(1 - p) * ctx.width * 0.35)}px) rotateY(${n(-way(ctx.dir) * swing * 18)}deg)`, opacity: clamp(p / 0.4) },
      inOnTop: p > 0.5,
      perspective: ctx.width * 1.5
    }
  }),
  // The slides pass by like pictures along a gallery wall.
  make('gallery', 'exciting', SIDES, (p, ctx) => ({
    out: { transform: `translate3d(${n(way(ctx.dir) * p * 112)}%, 0, ${n(-Math.sin(p * Math.PI) * ctx.width * 0.18)}px) rotateY(${n(-way(ctx.dir) * p * 28)}deg)` },
    in: { transform: `translate3d(${n(-way(ctx.dir) * (1 - p) * 112)}%, 0, ${n(-Math.sin(p * Math.PI) * ctx.width * 0.18)}px) rotateY(${n(way(ctx.dir) * (1 - p) * 28)}deg)` },
    perspective: ctx.width * 1.6
  }))
]

const DYNAMIC: TransitionDef[] = [
  // The words slide across while the background stays.
  make('pan', 'dynamic', FOUR, (p, { dir }) => ({
    out: { transform: shift(dir, p * 0.6), opacity: 1 - clamp(p * 1.6) },
    in: { transform: shift(dir, -(1 - p) * 0.6), opacity: clamp(p * 1.6 - 0.6) }
  })),
  // The words ride round as if on a big wheel.
  make('ferrisWheel', 'dynamic', SIDES, (p, { dir }) => ({
    out: { transformOrigin: '50% 260%', transform: `rotate(${n(way(dir) * p * 38)}deg)`, opacity: 1 - clamp(p * 1.5) },
    in: { transformOrigin: '50% 260%', transform: `rotate(${n(-way(dir) * (1 - p) * 38)}deg)`, opacity: clamp(p * 1.5 - 0.5) }
  })),
  // The words move along as if on a belt, dipping back as they pass.
  make('conveyor', 'dynamic', SIDES, (p, { dir }) => {
    const dip = 1 - 0.14 * Math.sin(p * Math.PI)
    return {
      out: { transform: `${shift(dir, p * 1.1)} scale(${n(dip)})` },
      in: { transform: `${shift(dir, -(1 - p) * 1.1)} scale(${n(dip)})` }
    }
  }),
  // The words turn away as if on the side of a box.
  make('rotate', 'dynamic', FOUR, (p, ctx) => {
    const sideways = !upright(ctx.dir)
    const depth = (sideways ? ctx.width : ctx.height) / 4
    const axis = sideways ? 'rotateY' : 'rotateX'
    const sign = sideways ? -way(ctx.dir) : way(ctx.dir)
    const face = (angle: number, fade: number): LayerStyle => ({ transform: `translateZ(${n(-depth)}px) ${axis}(${n(angle)}deg) translateZ(${n(depth)}px)`, opacity: fade, hideBack: true })
    return { out: face(-sign * 90 * p, 1 - clamp(p * 1.3)), in: face(sign * 90 * (1 - p), clamp(p * 1.3 - 0.3)), perspective: (sideways ? ctx.width : ctx.height) * 1.8 }
  }),
  // The words swing open like a window on its hinge.
  make('window', 'dynamic', ['horizontal', 'vertical'], (p, ctx) => {
    const tall = ctx.dir === 'vertical'
    const axis = tall ? 'rotateX' : 'rotateY'
    return {
      out: { transformOrigin: tall ? 'center top' : 'left center', transform: `${axis}(${n((tall ? -1 : 1) * p * 88)}deg)`, opacity: 1 - clamp(p * 1.4 - 0.2) },
      in: { transformOrigin: tall ? 'center bottom' : 'right center', transform: `${axis}(${n((tall ? 1 : -1) * (1 - p) * 88)}deg)`, opacity: clamp(p * 1.4 - 0.2) },
      perspective: ctx.width * 1.6
    }
  }),
  // The words circle round behind and the new ones come round to the front.
  make('orbit', 'dynamic', SIDES, (p, ctx) => ({
    out: { transform: `translate3d(${n(way(ctx.dir) * Math.sin((p * Math.PI) / 2) * 55)}%, 0, ${n(-p * ctx.width * 0.4)}px) rotateY(${n(-way(ctx.dir) * p * 55)}deg)`, opacity: 1 - clamp(p * 1.3) },
    in: { transform: `translate3d(${n(-way(ctx.dir) * Math.cos((p * Math.PI) / 2) * 55)}%, 0, ${n(-(1 - p) * ctx.width * 0.4)}px) rotateY(${n(way(ctx.dir) * (1 - p) * 55)}deg)`, opacity: clamp(p * 1.3 - 0.3) },
    perspective: ctx.width * 1.5
  })),
  // The old words rush past the viewer and the new ones arrive from far off.
  make('flyThrough', 'dynamic', ['in', 'out'], (p, { dir }) =>
    dir === 'out'
      ? { out: { transform: `scale(${n(1 - 0.7 * p)})`, opacity: 1 - clamp(p * 1.5) }, in: { transform: `scale(${n(3 - 2 * p)})`, opacity: clamp(p * 1.5 - 0.5) } }
      : { out: { transform: `scale(${n(1 + 2 * p)})`, opacity: 1 - clamp(p * 1.5) }, in: { transform: `scale(${n(0.3 + 0.7 * p)})`, opacity: clamp(p * 1.5 - 0.5) } }
  )
]

/**
 * Smart move (PowerPoint's Morph): lines that are on both slides glide to their
 * new places and the rest fade. The gliding is done by smartMove.ts in the
 * renderer; where no line stays (or on a picture) this is the plain fade below.
 */
const SMART: TransitionDef = make('smartMove', 'subtle', undefined, (p) => ({ out: { opacity: 1 - p }, in: { opacity: p } }), { smart: true })

/** What Random may pick: everything that suits both the picture and the words. */
const pool = (): TransitionDef[] => [...EXCITING, ...DYNAMIC]
let picked: { def: TransitionDef; dir: Dir } | null = null

/** A different transition each time. The pick is made as a run starts (p = 0) and kept to its end. */
const RANDOM: TransitionDef = {
  id: 'random',
  group: 'exciting',
  frame: (p, ctx) => {
    if (p <= 0 || !picked) {
      const list = pool()
      const def = list[Math.floor(Math.random() * list.length)]
      const dirs = def.directions ?? [ctx.dir]
      picked = { def, dir: dirs[Math.floor(Math.random() * dirs.length)] }
    }
    return picked.def.frame(p, { ...ctx, dir: picked.dir })
  }
}

export const WAVE2: TransitionDef[] = [SMART, ...EXCITING, RANDOM, ...DYNAMIC]
