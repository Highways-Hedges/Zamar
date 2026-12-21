// Settings: the "Test patterns…" button near the screen choice, and its small
// picker. The pattern is taken off the big screen when Settings closes.

import { useEffect, useState } from 'react'
import type { DisplayStatus } from '../../../shared/types'
import { isLockedError } from '../../../shared/safety'
import { TEST_PATTERNS, type TestPatternId } from '../../../shared/v2/backrow'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { usePattern } from './backrowHooks'

export function TestPatternsButton({ display }: { display: DisplayStatus | null }) {
  const { t } = useUi()
  const [open, setOpen] = useState(false)
  const [locked, setLocked] = useState(false)
  const pattern = usePattern()
  const on = !!display?.projectorOn

  // Leaving Settings always takes the test pattern off the big screen.
  useEffect(() => () => void window.zamar.v2.backrow.patternOff().catch(() => undefined), [])

  async function show(id: TestPatternId) {
    try {
      setLocked(false)
      await window.zamar.v2.backrow.setPattern(id)
    } catch (e) {
      if (isLockedError(e)) setLocked(true)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div>
        <button className={`btn ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('patterns.button')}
        </button>
      </div>
      {open ? (
        <div role="group" aria-label={t('patterns.title')} style={{ border: '1px solid #333A48', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, background: '#171B23' }}>
          <div style={{ fontWeight: 700 }}>{t('patterns.title')}</div>
          <div className="hint">{on ? t('patterns.hint') : t('patterns.needScreen')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6 }}>
            {TEST_PATTERNS.map((id) => (
              <button key={id} className={`btn ${pattern === id ? 'on' : ''}`} aria-pressed={pattern === id} disabled={!on} onClick={() => void show(id)} style={{ textAlign: 'left' }}>
                {t(`patterns.${id}` as WordKey)}
              </button>
            ))}
          </div>
          {locked ? (
            <div className="hint" role="alert" style={{ color: '#FF8A80' }}>
              {t('patterns.locked')}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 8 }}>
            {pattern ? (
              <button className="btn primary" onClick={() => void window.zamar.v2.backrow.patternOff()}>
                {t('patterns.off')}
              </button>
            ) : null}
            <button
              className="btn"
              onClick={() => {
                setOpen(false)
                void window.zamar.v2.backrow.patternOff()
              }}
            >
              {t('patterns.close')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The unmissable bar at the bottom of the main window while a test pattern is on the big screen. */
export function TestPatternBar() {
  const { t } = useUi()
  const pattern = usePattern()
  // The big screen closed: nothing to test any more.
  useEffect(
    () =>
      window.zamar.displays.onChange((s) => {
        if (!s.projectorOn) void window.zamar.v2.backrow.patternOff().catch(() => undefined)
      }),
    []
  )
  if (!pattern) return null
  return (
    <div
      role="alert"
      data-testid="pattern-bar"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '12px 20px',
        background: 'repeating-linear-gradient(135deg, #F2A33A 0 18px, #E8912A 18px 36px)',
        color: '#14100A',
        fontWeight: 700,
        fontSize: 16,
        boxShadow: '0 -4px 18px rgba(0,0,0,0.5)'
      }}
    >
      <span style={{ flex: 1 }}>
        {t('patterns.on')}: {t(`patterns.${pattern}` as WordKey)}
      </span>
      <button className="btn" style={{ background: '#14100A', color: '#fff', borderColor: '#14100A', fontWeight: 700, padding: '8px 18px' }} onClick={() => void window.zamar.v2.backrow.patternOff()}>
        {t('patterns.off')}
      </button>
    </div>
  )
}
