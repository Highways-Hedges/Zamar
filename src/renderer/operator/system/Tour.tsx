// A short guided tour: each step lights up one part of the window (found by its
// data-tour attribute) with a few plain words. A step whose part is not on
// screen is skipped, so the tour never points at nothing.

import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'
import { nextVisibleStep, TOUR_STEPS, type TourStep } from '../../../shared/tour'
import { useUi } from '../ui'
import { keysText, useShortcuts } from './hooks'
import './system.css'

/** The first element on screen for a step, or null when none is. */
function findTarget(step: TourStep): HTMLElement | null {
  for (const name of step.targets) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`)
    if (el && el.getClientRects().length) return el
  }
  return null
}

/** `steps` defaults to the first-start tour; the Pro chapters (src/shared/next/guide-tour.ts) pass their own. */
export function Tour({ onClose, steps = TOUR_STEPS }: { onClose(): void; steps?: TourStep[] }) {
  const { t } = useUi()
  const shortcuts = useShortcuts()
  // Which steps can be shown, worked out once when the tour opens.
  const [visible] = useState(() => steps.map((s) => !!s.always || !!findTarget(s)))
  const [at, setAt] = useState(() => nextVisibleStep(visible, 0, 1))
  const [rect, setRect] = useState<DOMRect | null>(null)
  const shown = visible.filter(Boolean).length
  const number = visible.slice(0, at + 1).filter(Boolean).length

  const go = useCallback(
    (dir: 1 | -1) => {
      const n = nextVisibleStep(visible, at + dir, dir)
      if (n === -1 && dir === 1) onClose()
      else if (n !== -1) setAt(n)
    },
    [at, visible, onClose]
  )

  useEffect(() => {
    if (at === -1) onClose()
  }, [at, onClose])

  // Follow the element if the window is resized.
  useLayoutEffect(() => {
    if (at < 0) return
    const measure = () => {
      const el = findTarget(steps[at])
      if (!el) return setRect(null)
      el.scrollIntoView({ block: 'nearest' })
      setRect(el.getBoundingClientRect())
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [at, steps])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        onClose()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopImmediatePropagation()
        go(1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopImmediatePropagation()
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [go, onClose])

  if (at < 0) return null
  const step = steps[at]
  const pad = 6
  const vw = window.innerWidth
  const vh = window.innerHeight
  // The words go below the lit part when there is room, otherwise above it, otherwise beside it.
  let tip: CSSProperties = { left: Math.max(16, (vw - 360) / 2), top: Math.max(16, vh / 2 - 110) }
  if (rect) {
    const left = Math.max(16, Math.min(vw - 376, rect.left))
    if (vh - rect.bottom > 220) tip = { left, top: rect.bottom + pad + 10 }
    else if (rect.top > 220) tip = { left, bottom: vh - rect.top + pad + 10 }
    else tip = { top: Math.max(16, Math.min(vh - 240, rect.top)), left: rect.right + 376 < vw ? rect.right + pad + 10 : Math.max(16, rect.left - 376) }
  }
  const last = nextVisibleStep(visible, at + 1, 1) === -1
  const first = nextVisibleStep(visible, at - 1, -1) === -1
  const key = keysText(shortcuts, step.body === 'sys.tour.help.body' ? 'help' : 'next', 1)

  return (
    <div className="sys-tour" role="dialog" aria-modal="true" aria-label={t(step.title)}>
      {rect ? (
        <div className="hole" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      ) : (
        <div className="hole" style={{ left: vw / 2, top: vh / 2, width: 0, height: 0, border: 'none' }} />
      )}
      <div className="tip" style={tip}>
        <div className="hint">{t('sys.tour.step', { n: number, total: shown })}</div>
        <h2>{t(step.title)}</h2>
        <p>{t(step.body, { key })}</p>
        <div className="buttons">
          <button className="linkbtn" onClick={onClose}>
            {t('sys.tour.skip')}
          </button>
          <span className="grow" />
          {!first ? (
            <button className="btn" onClick={() => go(-1)}>
              {t('sys.tour.back')}
            </button>
          ) : null}
          <button className="btn primary" autoFocus onClick={() => go(1)}>
            {last ? t('sys.tour.finish') : t('sys.tour.next')}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Asked once, right after the first-launch question. */
export function TourOffer({ onStart, onClose }: { onStart(): void; onClose(): void }) {
  const { t } = useUi()
  return (
    <div className="overlay centered" role="dialog" aria-modal="true" aria-label={t('sys.tour.offerTitle')}>
      <div className="welcome">
        <h1>{t('sys.tour.offerTitle')}</h1>
        <p>{t('sys.tour.offerBody')}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>
            {t('sys.tour.noThanks')}
          </button>
          <button className="btn primary" autoFocus onClick={onStart}>
            {t('sys.tour.start')}
          </button>
        </div>
      </div>
    </div>
  )
}
