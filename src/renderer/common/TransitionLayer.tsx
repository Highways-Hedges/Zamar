import { useLayoutEffect, useReducer, useRef, type CSSProperties, type ReactNode } from 'react'
import { ease, transitionDef, type TransitionSpec } from '../../shared/transitions'
import { applyStyle, clearStyle, forSeeThrough } from './animate'
import { startSmartMove } from './smartMove'

interface Props {
  /** Changes when the content is a different thing (not when it is merely updated). */
  k: string
  spec: TransitionSpec
  /** False = swap at once (thumbnails and other still copies). */
  animate: boolean
  /** Layer size in pixels, for transitions that need real distances. */
  stage: { width: number; height: number }
  /** The content has nothing behind it (words): old and new must never sit on top of each other untouched. */
  seeThrough?: boolean
  /** Only move the old content out; the new content brings itself in (word effects). */
  outOnly?: boolean
  /** Told when a transition could not keep up on this computer. */
  onStutter?: () => void
  children: ReactNode
}

interface Entry {
  key: string
  node: ReactNode
  gen: number
}

const FILL: CSSProperties = { position: 'absolute', inset: 0 }
// Its own stacking order, so a layer raised during a transition never climbs over the layers above this one.
const HOST: CSSProperties = { ...FILL, isolation: 'isolate' }

/**
 * Shows its children, and when `k` changes keeps the old ones on screen while
 * the chosen transition plays between old and new. One animation loop, no CSS
 * keyframes: each frame asks the transition for its styles and applies them.
 */
export function TransitionLayer({ k, spec, animate, stage, seeThrough, outOnly, onStutter, children }: Props) {
  const cur = useRef<Entry>({ key: k, node: children, gen: 0 })
  const prev = useRef<Entry | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const host = useRef<HTMLDivElement>(null)
  const outEl = useRef<HTMLDivElement>(null)
  const inEl = useRef<HTMLDivElement>(null)
  const wash = useRef<HTMLDivElement>(null)
  const live = useRef({ spec, stage, seeThrough, outOnly, onStutter })
  live.current = { spec, stage, seeThrough, outOnly, onStutter }

  if (cur.current.key !== k) {
    prev.current = animate && spec.id !== 'cut' && spec.duration > 0 ? cur.current : null
    cur.current = { key: k, node: children, gen: cur.current.gen + 1 }
  } else {
    cur.current.node = children
  }
  const gen = cur.current.gen

  useLayoutEffect(() => {
    const incoming = inEl.current
    const outgoing = outEl.current
    const parent = host.current
    if (!incoming || !parent) return
    if (!prev.current || !outgoing) {
      clearStyle(incoming)
      return
    }
    const { spec, stage, seeThrough, outOnly } = live.current
    const def = transitionDef(spec.id)
    const ctx = { dir: spec.dir, width: stage.width, height: stage.height }
    const duration = Math.max(1, spec.duration)
    const started = performance.now()
    let last = started
    let frames = 0
    let slow = 0
    let raf = 0
    incoming.style.willChange = 'transform, opacity'
    outgoing.style.willChange = 'transform, opacity'
    // Smart move: lines on both slides glide across; with none in common it is the transition's own fade.
    const smart = def.smart && !outOnly ? startSmartMove(outgoing, incoming) : null

    const draw = (now: number) => {
      const t = Math.min(1, (now - started) / duration)
      if (smart) {
        smart.draw(ease(spec.ease, t))
        return t
      }
      const raw = def.frame(ease(spec.ease, t), ctx)
      // With a word effect the new words bring themselves in, so the old ones only need to get out of the way.
      const f = outOnly ? { ...raw, out: { ...raw.out, opacity: (raw.out.opacity ?? 1) * Math.max(0, 1 - t * 2) } } : seeThrough ? forSeeThrough(raw, t) : raw
      applyStyle(outgoing, f.out)
      if (!outOnly) applyStyle(incoming, f.in)
      const top = f.inOnTop !== false
      incoming.style.zIndex = top ? '2' : '1'
      outgoing.style.zIndex = top ? '1' : '2'
      parent.style.perspective = f.perspective ? `${f.perspective}px` : ''
      parent.style.transformStyle = f.perspective ? 'preserve-3d' : ''
      if (wash.current) {
        wash.current.style.background = f.overlay?.background ?? 'transparent'
        wash.current.style.opacity = String(f.overlay?.opacity ?? 0)
      }
      return t
    }
    const finish = () => {
      smart?.end()
      clearStyle(incoming)
      parent.style.perspective = ''
      parent.style.transformStyle = ''
      if (wash.current) wash.current.style.opacity = '0'
      prev.current = null
      redraw()
    }
    const tick = (now: number) => {
      frames++
      if (now - last > 50) slow++
      last = now
      if (draw(now) >= 1) {
        if (duration >= 300 && frames > 3 && slow / frames > 0.3) live.current.onStutter?.()
        finish()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    draw(started)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      smart?.end()
    }
  }, [gen])

  const old = prev.current
  return (
    <div ref={host} style={HOST}>
      {old ? (
        <div key={old.gen} ref={outEl} style={FILL}>
          {old.node}
        </div>
      ) : null}
      <div key={gen} ref={inEl} style={FILL}>
        {cur.current.node}
      </div>
      <div ref={wash} style={{ ...FILL, zIndex: 3, opacity: 0, pointerEvents: 'none' }} />
    </div>
  )
}
