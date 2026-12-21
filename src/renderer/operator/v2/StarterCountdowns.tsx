// Ready-made countdowns: one click starts a full-screen countdown on a starter
// moving background. Shown inside the countdown dialog.

import { useEffect, useState } from 'react'
import { mediaUrl } from '../../../shared/media'
import { STARTER_COUNTDOWNS, STARTER_MINUTES } from '../../../shared/v2/starter'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'

const MINUTES_KEY = 'zamar.starter.minutes'

export function StarterCountdowns() {
  const { t } = useUi()
  const [files, setFiles] = useState<Record<string, string>>({})
  const [minutes, setMinutes] = useState(() => Number(localStorage.getItem(MINUTES_KEY)) || 5)
  useEffect(() => {
    window.zamar.v2.starter
      .files()
      .then(setFiles)
      .catch(() => undefined)
  }, [])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #2A303C', paddingTop: 10, marginTop: 4 }}>
      <h3 style={{ margin: 0, fontSize: 14 }}>{t('starter.cdTitle')}</h3>
      <div className="hint">{t('starter.cdHint')}</div>
      <label className="field" style={{ maxWidth: 160 }}>
        {t('starter.cdMinutes')}
        <select
          className="select"
          value={minutes}
          onChange={(e) => {
            setMinutes(Number(e.target.value))
            localStorage.setItem(MINUTES_KEY, e.target.value)
          }}
        >
          {STARTER_MINUTES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {STARTER_COUNTDOWNS.map((look) => {
          const name = t(`starter.cd.${look.id}` as WordKey)
          const file = look.asset ? files[look.asset] : null
          return (
            <button
              key={look.id}
              className="mediatile"
              title={t('starter.cdStart', { n: minutes, look: name })}
              aria-label={t('starter.cdStart', { n: minutes, look: name })}
              onClick={() => void window.zamar.v2.starter.countdown(look.id, minutes, t('starter.cdLabel'))}
            >
              <div className="mediathumb" style={{ background: '#070B14' }}>
                {file ? <video src={`${mediaUrl(file)}#t=2`} preload="metadata" muted /> : null}
                <span style={{ position: 'absolute', color: '#fff', fontWeight: 700, fontSize: 22, textShadow: '0 1px 6px #000', fontVariantNumeric: 'tabular-nums' }}>{minutes}:00</span>
              </div>
              <span className="ellipsis" style={{ fontSize: 12 }}>
                ▶ {name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
