// Smart move (PowerPoint's Morph): when a line of words is on both the old and
// the new slide, it glides from where it was to where it now belongs, and only
// the lines that differ fade. Lines are marked with data-line by SlideView.

export interface SmartRun {
  /** Draw the moment p (0 = old slide, 1 = new slide). */
  draw(p: number): void
  /** Take every style off again. */
  end(): void
}

interface Pair {
  el: HTMLElement
  dx: number
  dy: number
  scale: number
}

const centre = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })

/**
 * Pair up equal lines of the two slides. Returns null when no line stays, so
 * the caller can fall back to the transition's plain fade.
 */
export function startSmartMove(outgoing: HTMLElement, incoming: HTMLElement): SmartRun | null {
  const olds = [...outgoing.querySelectorAll<HTMLElement>('[data-line]')]
  const news = [...incoming.querySelectorAll<HTMLElement>('[data-line]')]
  if (!olds.length || !news.length) return null
  const free = new Set(olds)
  const pairs: Pair[] = []
  const fresh: HTMLElement[] = []
  for (const el of news) {
    const text = el.dataset.line
    const twin = text ? [...free].find((o) => o.dataset.line === text) : undefined
    if (!twin) {
      fresh.push(el)
      continue
    }
    free.delete(twin)
    const a = twin.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    // Previews are drawn scaled down; distances are measured on screen, so undo that.
    const zoom = el.offsetWidth ? b.width / el.offsetWidth || 1 : 1
    const from = centre(a)
    const to = centre(b)
    pairs.push({ el, dx: (from.x - to.x) / zoom, dy: (from.y - to.y) / zoom, scale: b.height ? a.height / b.height : 1 })
    // The new line starts exactly where the old one is, so the old one can go at once.
    twin.style.visibility = 'hidden'
  }
  if (!pairs.length) return null
  const leaving = [...free]
  for (const p of pairs) p.el.style.willChange = 'transform'
  return {
    draw(p) {
      const rest = 1 - p
      for (const { el, dx, dy, scale } of pairs) {
        el.style.transformOrigin = 'center'
        el.style.transform = rest <= 0 ? '' : `translate3d(${(dx * rest).toFixed(2)}px, ${(dy * rest).toFixed(2)}px, 0) scale(${(1 + (scale - 1) * rest).toFixed(4)})`
      }
      for (const el of leaving) el.style.opacity = String(Math.max(0, 1 - p * 2.2))
      for (const el of fresh) el.style.opacity = String(Math.min(1, Math.max(0, p * 2.2 - 1.2)))
    },
    end() {
      for (const { el } of pairs) {
        el.style.transform = ''
        el.style.transformOrigin = ''
        el.style.willChange = ''
      }
      for (const el of fresh) el.style.opacity = ''
    }
  }
}
