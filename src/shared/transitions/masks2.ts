// More masks for wave 2: shapes that tiny rectangles cannot draw (six-sided
// cells, shards, sparkles). Same idea as masks.ts: the black parts show the
// layer, and each mask is built once and kept.

import { scatter } from './masks'

const cache = new Map<string, string>()

function svgMask(key: string, viewW: number, viewH: number, shapes: () => string): string {
  let hit = cache.get(key)
  if (!hit) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${viewW} ${viewH}' preserveAspectRatio='none'>${shapes()}</svg>`
    hit = `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`
    if (cache.size > 400) cache.clear()
    cache.set(key, hit)
  }
  return hit
}

const f = (v: number) => +v.toFixed(3)
const poly = (points: [number, number][]) => `<polygon points='${points.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}'/>`
const step = (p: number, steps: number) => Math.round(Math.max(0, Math.min(1, p)) * steps) / steps

/** Six-sided cells that grow in, the middle of the slide first, a little unevenly. */
export function honeycombMask(p: number, cols = 14): string {
  const q = step(p, 36)
  if (q >= 1) return 'none'
  const rows = 9
  return svgMask(`hex${cols}:${q}`, cols * 1.5 + 0.5, rows * 1.74, () => {
    let s = ''
    const cx0 = (cols * 1.5) / 2
    const cy0 = (rows * 1.74) / 2
    const far = Math.hypot(cx0, cy0)
    for (let c = -1; c <= cols; c++)
      for (let r = -1; r <= rows; r++) {
        const cx = c * 1.5 + 0.75
        const cy = r * 1.74 + (c % 2 === 0 ? 0.87 : 1.74)
        const when = (Math.hypot(cx - cx0, cy - cy0) / far) * 0.6 + scatter(c * 31 + r * 17 + 5) * 0.25
        const size = Math.max(0, Math.min(1, (q - when) / 0.15)) * 1.03
        if (size <= 0) continue
        s += poly([0, 1, 2, 3, 4, 5].map((k) => [cx + Math.cos((k * Math.PI) / 3) * size, cy + Math.sin((k * Math.PI) / 3) * size * 1.005]))
      }
    return s
  })
}

/** Shards of a broken pane: `keep` is how much of the layer is still there (1 = all). */
export function shardsMask(keep: number, cols = 10, rows = 6): string {
  const q = step(keep, 30)
  if (q >= 1) return 'none'
  return svgMask(`shard${cols}x${rows}:${q}`, cols, rows, () => {
    let s = ''
    // Corners of the grid are nudged so the cracks do not look like graph paper.
    const at = (x: number, y: number): [number, number] => [
      x === 0 || x === cols ? x : x + (scatter(x * 13 + y * 7) - 0.5) * 0.7,
      y === 0 || y === rows ? y : y + (scatter(x * 5 + y * 23 + 1) - 0.5) * 0.7
    ]
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 2
        if (scatter(i) < q) s += poly([at(x, y), at(x + 1, y), at(x, y + 1)])
        if (scatter(i + 1) < q) s += poly([at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)])
      }
    return s
  })
}

/** Small diamonds that sweep across the slide with a sparkle at the leading edge. */
export function glitterMask(p: number, dir: 'left' | 'right' | 'up' | 'down', cols = 40, rows = 22): string {
  const q = step(p, 40)
  if (q >= 1) return 'none'
  return svgMask(`glit${dir}${cols}:${q}`, cols, rows, () => {
    let s = ''
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const along = dir === 'right' ? x / cols : dir === 'left' ? 1 - x / cols : dir === 'down' ? y / rows : 1 - y / rows
        const when = along * 0.7 + scatter(y * cols + x) * 0.3
        const size = Math.max(0, Math.min(1, (q - when) / 0.08)) * 0.72
        if (size <= 0) continue
        const cx = x + 0.5
        const cy = y + 0.5
        // Fully arrived diamonds become squares, so the finished slide has no holes.
        s += size >= 0.72 ? `<rect x='${x - 0.01}' y='${y - 0.01}' width='1.02' height='1.02'/>` : poly([[cx, cy - size], [cx + size, cy], [cx, cy + size], [cx - size, cy]])
      }
    return s
  })
}

/** Strips that pull away upwards and downwards in turn. `keep` is how much is still there. */
export function shredMask(keep: number, strips = 18, sideways = false): string {
  const q = step(keep, 50)
  if (q >= 1) return 'none'
  return svgMask(`shred${sideways ? 'h' : 'v'}${strips}:${q}`, sideways ? 1 : strips, sideways ? strips : 1, () => {
    let s = ''
    for (let i = 0; i < strips; i++) {
      // Each strip leaves at its own pace.
      const len = Math.max(0, Math.min(1, q * 1.4 - scatter(i * 3 + 1) * 0.4))
      if (len <= 0) continue
      const start = i % 2 === 0 ? 0 : 1 - len
      s += sideways ? `<rect x='${f(start)}' y='${i}' width='${f(len)}' height='1.02'/>` : `<rect x='${i}' y='${f(start)}' width='1.02' height='${f(len)}'/>`
    }
    return s
  })
}

/** A wipe with a wavy leading edge, like cloth falling. */
export function drapeMask(p: number, folds = 7): string {
  const q = step(p, 60)
  if (q >= 1) return 'none'
  return svgMask(`drape${folds}:${q}`, 100, 100, () => {
    const edge = q * 118 - 9
    const points: [number, number][] = [[0, -1]]
    for (let i = 0; i <= folds * 4; i++) {
      const x = (i / (folds * 4)) * 100
      points.push([x, edge + Math.sin((i / 4) * Math.PI * 2 + q * 9) * 5 * (1 - q)])
    }
    points.push([100, -1])
    return poly(points)
  })
}
