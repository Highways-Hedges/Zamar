// Wave 3 word effects: letter by letter (typewriter-style), emphasis effects
// that restyle the words (underline, bold, colours) and motion paths, ready-made
// or drawn by the church. Like the others, each is one pure frame(p) -> CSS.

import type { EffectDef, EffectKind, FrameContext, LayerStyle, PathPoint } from './types'
import { DEFAULT_CUSTOM_PATH, PRESET_PATHS, pathOffset } from './paths'

const n = (v: number) => v.toFixed(4)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
/** Overshoots a little and settles. */
const spring = (p: number) => 1 - Math.cos(p * Math.PI * 2.5) * Math.exp(-p * 5) * (1 - p)
const hump = (p: number) => Math.sin(clamp(p) * Math.PI)

/** Zamar's warm gold: the colour of recolouring effects until the church picks another. */
export const EFFECT_ACCENT = '#F2A33A'

/** Only #rgb or #rrggbb colours are kept, so a saved colour can never inject other CSS. */
export function cleanColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const s = raw.trim()
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? s.toUpperCase() : undefined
}

/** "#F2A33A" and 0.5 -> "rgba(242, 163, 58, 0.5)". */
export function withAlpha(hex: string, alpha: number): string {
  let h = hex.replace('#', '')
  if (h.length === 3) h = h.replace(/./g, (c) => c + c)
  const v = parseInt(h, 16)
  if (!Number.isFinite(v) || h.length !== 6) return `rgba(242, 163, 58, ${n(alpha)})`
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${n(clamp(alpha))})`
}

const colorOf = (ctx: FrameContext) => cleanColor(ctx.color) ?? EFFECT_ACCENT

/** At rest (p = 1) the words carry no styles at all. */
function make(id: string, kind: EffectKind, body: (p: number, ctx: FrameContext) => LayerStyle, extra: Partial<EffectDef> = {}): EffectDef {
  return { id, kind, ...extra, frame: (p, ctx) => (p >= 1 ? {} : body(Math.max(0, p), ctx)) }
}

// ---------------------------------------------------------------- letter by letter

const LETTERS: EffectDef[] = [
  // Each letter simply appears, like keys on a typewriter.
  make('typewriter', 'entrance', (p) => ({ opacity: p > 0.02 ? 1 : 0 }), { by: 'letter' }),
  make('letterFade', 'entrance', (p, { height }) => ({ opacity: p, filter: `blur(${n((1 - p) * height * 0.004)}px)` }), { by: 'letter' }),
  make('letterDrop', 'entrance', (p) => ({ transform: `translate3d(0, ${n(-(1 - spring(p)) * 1.1)}em, 0)`, opacity: clamp(p * 4) }), { by: 'letter' })
]

// ---------------------------------------------------------------- restyling emphasis

/**
 * Emphasis that changes how the words look and keeps the change: a quick fade
 * in first (skipped on repeats), then `body`, whose p = 1 is the lasting look.
 */
const restyle = (id: string, body: (p: number, color: string) => LayerStyle): EffectDef => ({
  id,
  kind: 'emphasis',
  keeps: true,
  colored: true,
  frame: (p, ctx) => {
    const x = clamp(p)
    const s = body(x, colorOf(ctx))
    return x >= 1 || ctx.again ? s : { ...s, opacity: (s.opacity ?? 1) * clamp(x * 8) }
  }
})

/** The time after the quick fade-in, from 0 to 1. */
const after = (p: number) => clamp((p - 0.12) / 0.88)

const RESTYLES: EffectDef[] = [
  // A line drawn under each piece, left to right.
  restyle('underline', (p, c) => ({ background: `linear-gradient(${c}, ${c}) left bottom / ${n(after(p) * 100)}% 0.08em no-repeat` })),
  // From thin to bold; Inter is a variable font, so every weight in between is smooth.
  restyle('boldReveal', (p) => ({ fontWeight: Math.round(300 + 500 * after(p)) })),
  restyle('fontColor', (p, c) => ({ color: `color-mix(in srgb, ${c} ${n(after(p) * 100)}%, currentColor)` })),
  // A highlighter pen behind the words.
  restyle('fillColor', (p, c) => ({ background: `linear-gradient(${withAlpha(c, 0.5)}, ${withAlpha(c, 0.5)}) left center / ${n(after(p) * 100)}% 100% no-repeat` })),
  // The outline of each letter turns to the colour.
  restyle('lineColor', (p, c) => ({ textStroke: `${n(0.045 * after(p))}em ${c}` })),
  // Each piece lifts a little as the colour washes over it; piece by piece that makes a wave.
  restyle('colorWave', (p, c) => {
    const a = after(p)
    return { color: `color-mix(in srgb, ${c} ${n(a * 100)}%, currentColor)`, transform: a >= 1 ? undefined : `translate3d(0, ${n(-0.3 * hump(a))}em, 0)` }
  })
]

// ---------------------------------------------------------------- motion paths

/** The words follow `points` (shares of the slide, relative to rest or absolute for a custom path). */
const travel = (p: number, { width, height }: FrameContext, points: PathPoint[], sharp?: boolean): LayerStyle => {
  const [dx, dy] = pathOffset(points, p, sharp, height > 0 ? width / height : 16 / 9)
  return { transform: `translate3d(${n(dx * width)}px, ${n(dy * height)}px, 0)`, opacity: clamp(p * 4) }
}

const PATHS: EffectDef[] = [
  make('pathLoop', 'path', (p, ctx) => travel(p, ctx, PRESET_PATHS.loop.points)),
  make('pathZigzag', 'path', (p, ctx) => travel(p, ctx, PRESET_PATHS.zigzag.points, true)),
  make('pathBounceIn', 'path', (p, ctx) => travel(p, ctx, PRESET_PATHS.bounceIn.points)),
  // The church's own path, drawn on a small slide in the settings.
  make('pathCustom', 'path', (p, ctx) => travel(p, ctx, ctx.path && ctx.path.length >= 2 ? ctx.path : DEFAULT_CUSTOM_PATH))
]

export const EFFECTS3: EffectDef[] = [...LETTERS, ...RESTYLES, ...PATHS]

// ---------------------------------------------------------------- repeats

export const MAX_REPEAT = 10

/** Saved repeat made safe: 1 to 10 times, or 'next' (until the next slide). */
export function cleanRepeat(raw: unknown): number | 'next' {
  if (raw === 'next') return 'next'
  const v = Math.round(Number(raw))
  return Number.isFinite(v) ? Math.max(1, Math.min(MAX_REPEAT, v)) : 1
}

/** Only emphasis effects that do not keep a new look repeat (a pulse, not a colour change). */
export function canRepeat(def: EffectDef | null | undefined): boolean {
  return !!def && def.kind === 'emphasis' && !def.keeps
}

/**
 * Where a repeating effect is: `raw` is time since it started in plays (1.5 =
 * half way through the second play). Returns the moment within the play,
 * which play it is (from 0) and whether it has finished.
 */
export function repeatAt(raw: number, times: number | 'next'): { p: number; cycle: number; done: boolean } {
  const total = times === 'next' ? Infinity : Math.max(1, times)
  if (raw <= 0) return { p: 0, cycle: 0, done: false }
  if (raw >= total) return { p: 1, cycle: total - 1, done: true }
  const cycle = Math.floor(raw)
  return { p: raw - cycle, cycle, done: false }
}
