// Settings: the room's measurements for the back-row check, and the back-row
// view of the sample slide. Shown in Simple and Pro (two plain numbers).

import { useEffect, useState } from 'react'
import type { StageSize, Theme } from '../../../shared/types'
import { parseLength, showLength, type DistanceUnit, type RoomSettings } from '../../../shared/v2/backrow'
import { useUi } from '../ui'
import { useRoom } from './backrowHooks'
import { BackrowView } from './BackrowView'
import { BackrowCheck } from './BackrowCheck'

const SAMPLE = { kind: 'song' as const, text: 'Amazing grace! How sweet the sound\nThat saved a wretch like me!', footer: 'Amazing Grace · John Newton · Public domain' }

export function BackrowSettings() {
  const { t, logoFrame } = useUi()
  const room = useRoom()
  const [theme, setTheme] = useState<Theme | null>(null)
  const [stage, setStage] = useState<StageSize>({ width: 1920, height: 1080 })
  const [show, setShow] = useState(false)
  useEffect(() => {
    void window.zamar.settings.theme().then(setTheme)
    void window.zamar.displays.status().then((s) => setStage(s.stage))
    const offs = [window.zamar.settings.onTheme(setTheme), window.zamar.displays.onChange((s) => setStage(s.stage))]
    return () => offs.forEach((o) => o())
  }, [])
  if (!room || !theme) return null
  const save = (patch: Partial<RoomSettings>) => void window.zamar.v2.backrow.setRoom(patch).catch(() => undefined)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('backrow.title')}</h2>
      <div className="hint">{t('backrow.hint')}</div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="hint">{t('backrow.units')}</span>
        {(['m', 'ft'] as DistanceUnit[]).map((u) => (
          <label key={u} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="radio" name="backrow-unit" checked={room.unit === u} onChange={() => save({ unit: u })} /> {t(u === 'm' ? 'backrow.metres' : 'backrow.feet')}
          </label>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <LengthField label={t('backrow.width')} metres={room.screenWidth} unit={room.unit} onSave={(m) => save({ screenWidth: m })} />
        <LengthField label={t('backrow.distance')} metres={room.backRow} unit={room.unit} onSave={(m) => save({ backRow: m })} />
      </div>
      <BackrowCheck theme={theme} stage={stage} />
      {room.screenWidth && room.backRow ? (
        <>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className={`btn ${show ? 'on' : ''}`} aria-pressed={show} onClick={() => setShow(!show)}>
              {show ? t('backrow.viewHide') : t('backrow.view')}
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={room.blur} onChange={(e) => save({ blur: e.target.checked })} /> {t('backrow.blur')}
            </label>
          </div>
          {show ? (
            <>
              <BackrowView slide={SAMPLE} theme={theme} stage={stage} room={room} logo={logoFrame} />
              <div className="hint">{t('backrow.viewHint')}</div>
            </>
          ) : null}
          <div className="hint">{t('backrow.shrinkNote')}</div>
        </>
      ) : null}
    </div>
  )
}

function LengthField({ label, metres, unit, onSave }: { label: string; metres: number | null; unit: DistanceUnit; onSave(m: number | null): void }) {
  const { t } = useUi()
  const [text, setText] = useState(showLength(metres, unit))
  useEffect(() => setText(showLength(metres, unit)), [metres, unit])
  const bad = text.trim() !== '' && parseLength(text, unit) === null
  return (
    <label className="field">
      {label} ({t(unit === 'm' ? 'backrow.metres' : 'backrow.feet')})
      <input
        className="input"
        inputMode="decimal"
        value={text}
        aria-invalid={bad}
        style={bad ? { borderColor: 'var(--bad)' } : undefined}
        placeholder={unit === 'm' ? '4' : '13'}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const m = text.trim() === '' ? null : parseLength(text, unit)
          if (text.trim() === '' || m !== null) onSave(m)
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  )
}
