import { useLayoutEffect, useRef, type RefObject } from 'react'
import { EFFECT_ACCENT, canRepeat, ease, effectDef, repeatAt, type WordEffectSpec } from '../../shared/transitions'
import { applyStyle, clearStyle } from './animate'

interface Run {
  el: HTMLElement
  start: number
  duration: number
  /** true = arriving, false = leaving. */
  show: boolean
  /** How many times it plays (emphasis effects can repeat); 'next' = until the slide changes. */
  times: number | 'next'
}

/**
 * Brings the words of a slide in with the chosen effect. Each piece of the words
 * carries data-u (its place in the order); pieces start one after another, or one
 * per press of Next when `build` counts the lines shown so far.
 */
export function useWordEffect(root: RefObject<HTMLElement | null>, effect: WordEffectSpec | null, build: number | undefined, stage: { width: number; height: number }): void {
  const shown = useRef(new WeakMap<HTMLElement, boolean>())
  const first = useRef(true)
  const runs = useRef<Run[]>([])
  const raf = useRef(0)

  useLayoutEffect(() => {
    const host = root.current
    if (!host) return
    const def = effect ? effectDef(effect.id) : null
    const all = [...(host.matches('[data-u]') ? [host] : []), ...host.querySelectorAll<HTMLElement>('[data-u]')]
    const entering = first.current
    first.current = false
    if (!effect || !def) {
      for (const el of all) clearStyle(el)
      runs.current = []
      return
    }
    const ctx = { dir: 'up' as const, width: stage.width, height: stage.height, color: effect.color ?? EFFECT_ACCENT, path: effect.path }
    // Restyling effects (colour, underline...) keep their new look once played.
    const rest = (el: HTMLElement) => (def.keeps ? applyStyle(el, def.frame(1, ctx)) : clearStyle(el))
    const times = canRepeat(def) ? (effect.repeat ?? 1) : 1
    const waits = effect.onClick && build !== undefined
    const now = performance.now()
    for (const el of all) {
      const u = Number(el.dataset.u) || 0
      const want = !waits || u < build!
      const was = shown.current.get(el)
      if (was === want) continue
      shown.current.set(el, want)
      runs.current = runs.current.filter((r) => r.el !== el)
      if (was === undefined && !entering) {
        // A piece that appeared because the slide was redrawn, not because it is new: no show.
        if (want) rest(el)
        else el.style.visibility = 'hidden'
        continue
      }
      if (!want && was === undefined) {
        el.style.visibility = 'hidden'
        continue
      }
      // Waiting lines arrive on their press; otherwise pieces follow each other.
      // On arrival the pieces follow each other; a line that waited for its press comes at once.
      const delay = want && entering ? u * effect.stagger : 0
      el.style.visibility = want ? 'hidden' : ''
      runs.current.push({ el, start: now + delay, duration: Math.max(1, want ? effect.duration : Math.min(effect.duration, 250)), show: want, times: want ? times : 1 })
    }

    const tick = (t: number) => {
      runs.current = runs.current.filter((r) => {
        const raw = (t - r.start) / r.duration
        if (raw <= 0) return true
        const at = repeatAt(raw, r.times)
        if (at.done) {
          if (r.show) rest(r.el)
          else {
            clearStyle(r.el)
            r.el.style.visibility = 'hidden'
          }
          return false
        }
        const p = ease('gentle', r.show ? at.p : 1 - at.p)
        r.el.style.visibility = ''
        applyStyle(r.el, def.frame(p, at.cycle > 0 ? { ...ctx, again: true } : ctx))
        return true
      })
      raf.current = runs.current.length ? requestAnimationFrame(tick) : 0
    }
    cancelAnimationFrame(raf.current)
    raf.current = runs.current.length ? requestAnimationFrame(tick) : 0
    return () => cancelAnimationFrame(raf.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })
}
