// Motion paths: the words travel along a smooth curve through a few points
// and come to rest on the last one. The curve is a Catmull-Rom spline (it
// passes through every point; centripetal, so it never loops by itself),
// walked at an even speed.

import type { PathPoint } from './types'

export const MIN_PATH_POINTS = 2
export const MAX_PATH_POINTS = 5

/** A custom path before the church draws its own: in from the bottom left in a swoop. */
export const DEFAULT_CUSTOM_PATH: PathPoint[] = [
  [0.12, 0.85],
  [0.3, 0.35],
  [0.5, 0.5]
]

/**
 * One point of a Catmull-Rom segment from b to c, with a and d as the
 * neighbours that shape it. alpha 0.5 (centripetal, the default) never makes
 * loops or kinks when dots are dragged close together or unevenly; alpha 0 is
 * the classic uniform curve.
 */
export function catmullRom(a: PathPoint, b: PathPoint, c: PathPoint, d: PathPoint, t: number, alpha = 0.5): PathPoint {
  // Barry and Goldman's form: each knot is spaced by the distance between points to the power alpha.
  const gap = (p: PathPoint, q: PathPoint) => Math.max(1e-6, Math.hypot(q[0] - p[0], q[1] - p[1]) ** alpha)
  const t0 = 0
  const t1 = t0 + gap(a, b)
  const t2 = t1 + gap(b, c)
  const t3 = t2 + gap(c, d)
  const u = t1 + (t2 - t1) * t
  const lerp = (p: PathPoint, q: PathPoint, from: number, to: number): PathPoint => {
    const f = (u - from) / (to - from)
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]
  }
  const a1 = lerp(a, b, t0, t1)
  const a2 = lerp(b, c, t1, t2)
  const a3 = lerp(c, d, t2, t3)
  const b1 = lerp(a1, a2, t0, t2)
  const b2 = lerp(a2, a3, t1, t3)
  return lerp(b1, b2, t1, t2)
}

/** The point a share t (0 to 1) of the way along the curve, segment by segment (not yet even speed). */
export function splineAt(points: PathPoint[], t: number, sharp = false): PathPoint {
  const n = points.length
  if (n === 0) return [0, 0]
  if (n === 1) return points[0]
  const x = Math.max(0, Math.min(1, t)) * (n - 1)
  const i = Math.min(n - 2, Math.floor(x))
  const local = x - i
  const b = points[i]
  const c = points[i + 1]
  if (sharp) return [b[0] + (c[0] - b[0]) * local, b[1] + (c[1] - b[1]) * local]
  // Past the ends, a mirrored point keeps the curve heading the same way, so it starts and stops exactly on the end points.
  const mirror = (p: PathPoint, q: PathPoint): PathPoint => [2 * p[0] - q[0], 2 * p[1] - q[1]]
  const a = i > 0 ? points[i - 1] : mirror(b, c)
  const d = i + 2 < n ? points[i + 2] : mirror(c, b)
  return catmullRom(a, b, c, d, local)
}

interface Walk {
  /** Distance travelled after each sample, from 0 to 1. */
  at: number[]
  samples: PathPoint[]
}

const SAMPLES = 96
const walks = new Map<string, Walk>()

/** Sample the curve once and remember how far along each sample is, so it can be walked at an even speed. */
function walk(points: PathPoint[], sharp: boolean, aspect: number): Walk {
  const key = `${sharp ? 's' : 'c'}${aspect.toFixed(3)}:${points.map((p) => p.join(',')).join(';')}`
  const known = walks.get(key)
  if (known) return known
  const samples: PathPoint[] = []
  for (let i = 0; i <= SAMPLES; i++) samples.push(splineAt(points, i / SAMPLES, sharp))
  const at = [0]
  for (let i = 1; i <= SAMPLES; i++) {
    const dx = (samples[i][0] - samples[i - 1][0]) * aspect
    const dy = samples[i][1] - samples[i - 1][1]
    at.push(at[i - 1] + Math.hypot(dx, dy))
  }
  const total = at[SAMPLES]
  const w = { at: total > 0 ? at.map((v) => v / total) : at.map((_, i) => i / SAMPLES), samples }
  if (walks.size > 64) walks.clear()
  walks.set(key, w)
  return w
}

/**
 * The point reached after a share p (0 to 1) of the whole length, so the words
 * move at an even speed however the points are spaced. `aspect` = width / height.
 */
export function pathPoint(points: PathPoint[], p: number, sharp = false, aspect = 16 / 9): PathPoint {
  if (points.length < 2) return points[0] ?? [0, 0]
  const x = Math.max(0, Math.min(1, p))
  if (x >= 1) return points[points.length - 1]
  if (x <= 0) return points[0]
  const { at, samples } = walk(points, sharp, aspect)
  let lo = 0
  let hi = at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (at[mid] <= x) lo = mid
    else hi = mid
  }
  const span = at[hi] - at[lo]
  const f = span > 0 ? (x - at[lo]) / span : 0
  return [samples[lo][0] + (samples[hi][0] - samples[lo][0]) * f, samples[lo][1] + (samples[hi][1] - samples[lo][1]) * f]
}

/** How far from its resting place a piece is at p, as a share of the slide (0, 0 at the end). */
export function pathOffset(points: PathPoint[], p: number, sharp = false, aspect = 16 / 9): PathPoint {
  const end = points[points.length - 1] ?? [0, 0]
  const at = pathPoint(points, p, sharp, aspect)
  return [at[0] - end[0], at[1] - end[1]]
}

/** Saved points made safe: 2 to 5 points, each inside the slide; anything else = no custom path. */
export function cleanPath(raw: unknown): PathPoint[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const pts: PathPoint[] = []
  for (const p of raw) {
    if (!Array.isArray(p) || p.length < 2) return undefined
    const x = Number(p[0])
    const y = Number(p[1])
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined
    const c = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000
    pts.push([c(x), c(y)])
  }
  return pts.length >= MIN_PATH_POINTS && pts.length <= MAX_PATH_POINTS ? pts : undefined
}

/** Ready-made paths, as points relative to where the words rest (0, 0), in shares of the slide. */
export interface PresetPath {
  points: PathPoint[]
  /** Straight lines between the points instead of a curve. */
  sharp?: boolean
}

export const PRESET_PATHS: Record<'loop' | 'zigzag' | 'bounceIn', PresetPath> = {
  // In from the left, a loop-the-loop, then into place.
  loop: {
    points: [
      [-0.45, 0.04],
      [-0.12, 0.04],
      [0.02, -0.12],
      [-0.08, -0.26],
      [-0.2, -0.12],
      [-0.06, 0.02],
      [0, 0]
    ]
  },
  // Down from the top in sharp zigs and zags.
  zigzag: {
    sharp: true,
    points: [
      [-0.2, -0.4],
      [0.15, -0.3],
      [-0.15, -0.2],
      [0.1, -0.1],
      [0, 0]
    ]
  },
  // Dropped in from the top left, bouncing lower each time.
  bounceIn: {
    points: [
      [-0.32, -0.45],
      [-0.22, 0],
      [-0.15, -0.16],
      [-0.09, 0],
      [-0.05, -0.06],
      [-0.02, 0],
      [0, 0]
    ]
  }
}
