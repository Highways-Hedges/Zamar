// Masks drawn as tiny SVG pictures: the black parts show the layer, the rest hides it.
// They stretch to any size, so the same mask works on a whole slide or one word.

/** A random-looking but repeatable number from 0 to 1 for cell i. */
export function scatter(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const cache = new Map<string, string>()

function svgMask(key: string, viewW: number, viewH: number, rects: () => string): string {
  let hit = cache.get(key)
  if (!hit) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${viewW} ${viewH}' preserveAspectRatio='none' shape-rendering='crispEdges'>${rects()}</svg>`
    hit = `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`
    if (cache.size > 400) cache.clear()
    cache.set(key, hit)
  }
  return hit
}

const r = (x: number, y: number, w: number, h: number) => (w > 0 && h > 0 ? `<rect x='${+x.toFixed(3)}' y='${+y.toFixed(3)}' width='${+w.toFixed(3)}' height='${+h.toFixed(3)}'/>` : '')

/** Steps keep the number of different masks small, so each is built once. */
const step = (p: number, steps: number) => Math.round(Math.max(0, Math.min(1, p)) * steps) / steps

/** Small squares appear in a scattered order. */
export function dissolveMask(p: number, cols = 32, rows = 18): string {
  const q = step(p, 24)
  if (q >= 1) return 'none'
  return svgMask(`d${cols}x${rows}:${q}`, cols, rows, () => {
    let s = ''
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (scatter(y * cols + x) < q) s += r(x, y, 1.02, 1.02)
    return s
  })
}

/** Squares wipe open; every other square starts half a beat late. */
export function checkerMask(p: number, vertical: boolean, cols = 12, rows = 7): string {
  const q = step(p, 40)
  if (q >= 1) return 'none'
  return svgMask(`c${vertical ? 'v' : 'h'}${cols}x${rows}:${q}`, cols, rows, () => {
    let s = ''
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const late = (x + y) % 2 === 1
        const open = Math.max(0, Math.min(1, late ? q * 2 - 1 : q * 2))
        s += vertical ? r(x, y, 1.02, open * 1.02) : r(x, y, open * 1.02, 1.02)
      }
    return s
  })
}

/** Thin bars of uneven timing; vertical = bars stand upright. */
export function barsMask(p: number, vertical: boolean, bars = 48): string {
  const q = step(p, 32)
  if (q >= 1) return 'none'
  return svgMask(`b${vertical ? 'v' : 'h'}${bars}:${q}`, vertical ? bars : 1, vertical ? 1 : bars, () => {
    let s = ''
    for (let i = 0; i < bars; i++) if (scatter(i * 7 + 3) < q) s += vertical ? r(i, 0, 1.02, 1) : r(0, i, 1, 1.02)
    return s
  })
}

/** Window blinds: every slat opens at once. */
export function blindsMask(p: number, vertical: boolean, slats = 8): string {
  const q = step(p, 60)
  if (q >= 1) return 'none'
  return svgMask(`l${vertical ? 'v' : 'h'}${slats}:${q}`, vertical ? slats : 1, vertical ? 1 : slats, () => {
    let s = ''
    for (let i = 0; i < slats; i++) s += vertical ? r(i, 0, q * 1.01, 1) : r(0, i, 1, q * 1.01)
    return s
  })
}

/** Rows (or columns) slide in from opposite sides, like the teeth of two combs. */
export function combMask(p: number, vertical: boolean, teeth = 10): string {
  const q = step(p, 60)
  if (q >= 1) return 'none'
  return svgMask(`m${vertical ? 'v' : 'h'}${teeth}:${q}`, vertical ? teeth : 1, vertical ? 1 : teeth, () => {
    let s = ''
    for (let i = 0; i < teeth; i++) {
      const fromStart = i % 2 === 0
      s += vertical ? r(i, fromStart ? 0 : 1 - q, 1.02, q) : r(fromStart ? 0 : 1 - q, i, q, 1.02)
    }
    return s
  })
}

/** Diagonal steps, like a staircase crossing the slide. */
export function stripsMask(p: number, fromLeft: boolean, fromTop: boolean, rows = 14): string {
  const q = step(p, 60)
  if (q >= 1) return 'none'
  return svgMask(`s${fromLeft ? 'l' : 'r'}${fromTop ? 't' : 'b'}${rows}:${q}`, 1, rows, () => {
    let s = ''
    for (let i = 0; i < rows; i++) {
      const order = (fromTop ? i : rows - 1 - i) / rows
      const w = Math.max(0, Math.min(1, q * 2 - order))
      s += r(fromLeft ? 0 : 1 - w, i, w, 1.02)
    }
    return s
  })
}

/** A clock hand sweeps round from 12 o'clock. spokes > 1 gives a wheel. */
export function clockMask(p: number, spokes = 1, anticlockwise = false): string {
  if (p >= 1) return 'none'
  const turn = (Math.max(0, p) * 360) / spokes
  const slice = 360 / spokes
  const stops = `#000 ${turn.toFixed(2)}deg, transparent ${turn.toFixed(2)}deg`
  const image = spokes === 1 ? `conic-gradient(from 0deg, ${stops})` : `repeating-conic-gradient(from 0deg, #000 0deg ${turn.toFixed(2)}deg, transparent ${turn.toFixed(2)}deg ${slice}deg)`
  return anticlockwise && spokes === 1 ? `conic-gradient(from 0deg, transparent ${(360 - turn).toFixed(2)}deg, #000 ${(360 - turn).toFixed(2)}deg) center / 100% 100% no-repeat` : `${image} center / 100% 100% no-repeat`
}

/** A wedge opens both ways from 12 o'clock. */
export function wedgeMask(p: number): string {
  if (p >= 1) return 'none'
  const half = Math.max(0, p) * 180
  return `conic-gradient(from ${(-half).toFixed(2)}deg, #000 ${(half * 2).toFixed(2)}deg, transparent ${(half * 2).toFixed(2)}deg) center / 100% 100% no-repeat`
}

/** A soft-edged wipe. edge is the width of the soft part, in percent. */
export function wipeMask(p: number, dir: 'left' | 'right' | 'up' | 'down', edge = 12): string {
  if (p >= 1) return 'none'
  // 'right' = the wipe travels to the right, so it starts at the left edge.
  const to = dir === 'right' ? 'to right' : dir === 'left' ? 'to left' : dir === 'down' ? 'to bottom' : 'to top'
  const at = Math.max(0, p) * (100 + edge) - edge
  return `linear-gradient(${to}, #000 ${at.toFixed(2)}%, transparent ${(at + edge).toFixed(2)}%) center / 100% 100% no-repeat`
}

/** A soft circle growing from the middle. */
export function circleMask(p: number, edge = 14): string {
  if (p >= 1) return 'none'
  const at = Math.max(0, p) * (100 + edge) - edge
  return `radial-gradient(circle farthest-corner at center, #000 ${Math.max(0, at).toFixed(2)}%, transparent ${(at + edge).toFixed(2)}%) center / 100% 100% no-repeat`
}

/** Two halves that part from the middle (open) — what is left of the old slide. */
export function doorsMask(p: number, vertical: boolean): string {
  const keep = (Math.max(0, 1 - p) * 50).toFixed(2)
  const black = 'linear-gradient(#000, #000)'
  return vertical
    ? `${black} top / 100% ${keep}% no-repeat, ${black} bottom / 100% ${keep}% no-repeat`
    : `${black} left / ${keep}% 100% no-repeat, ${black} right / ${keep}% 100% no-repeat`
}
