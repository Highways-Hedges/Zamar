// Settings: the service days and times, so the check before the service runs
// by itself half an hour before each one.
import { useEffect, useState } from 'react'
import { cleanTime, MAX_SERVICE_TIMES, type CheckSchedule, type ServiceTime } from '../../../../shared/next/keep-logic'
import { refuseIfLocked, useLock } from '../../safety/store'
import { useUi } from '../../ui'
import { keep } from './api'
import './keep.css'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const
// 4 January 2026 is a Sunday: day names come from the computer's own language.
const dayName = (day: number) => new Date(2026, 0, 4 + day).toLocaleDateString(undefined, { weekday: 'long' })

/** The next time the check will run, for the line under the list. */
export function nextCheckAt(s: CheckSchedule, now = new Date()): Date | null {
  if (!s.on) return null
  let best: number | null = null
  for (let add = 0; add < 8; add++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add)
    for (const t of s.times) {
      if (t.day !== day.getDay()) continue
      const [h, m] = t.time.split(':').map(Number)
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m - 30).getTime()
      if (at > now.getTime() && (best === null || at < best)) best = at
    }
  }
  return best === null ? null : new Date(best)
}

export function ScheduleSettings() {
  const { t } = useUi()
  const lock = useLock()
  const [s, setS] = useState<CheckSchedule | null>(null)
  useEffect(() => void keep.check.schedule().then(setS), [])
  if (!s) return null

  const save = async (next: Pick<CheckSchedule, 'on' | 'times'>, tidy = true) => {
    if (refuseIfLocked(lock)) return
    // Show it at once (unsorted while a time is being typed), then what was really saved.
    setS({ ...s, ...next })
    const saved = await keep.check.setSchedule(next)
    if (tidy) setS(saved)
  }
  // While a row is being changed it stays where it is; leaving it shows the list as saved (in week order, no doubles).
  const setTime = (i: number, patch: Partial<ServiceTime>) => void save({ on: s.on, times: s.times.map((x, n) => (n === i ? { ...x, ...patch } : x)) }, false)
  const reread = () => void keep.check.schedule().then(setS)
  const add = () => {
    // The first free hour after the last time of that day, so the new row is not a double.
    const last = s.times[s.times.length - 1] ?? { day: 0, time: '09:00' }
    let hour = Number(last.time.slice(0, 2))
    do hour = (hour + 1) % 24
    while (s.times.some((x) => x.day === last.day && x.time === `${String(hour).padStart(2, '0')}:${last.time.slice(3)}`))
    void save({ on: s.on, times: [...s.times, { day: last.day, time: `${String(hour).padStart(2, '0')}:${last.time.slice(3)}` }] })
  }
  const next = nextCheckAt(s)
  return (
    <>
      <h2 style={h2}>{t('keep.auto.title')}</h2>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={s.on} onChange={(e) => void save({ on: e.target.checked, times: s.times })} />
        {t('keep.auto.on')}
      </label>
      <div className="hint">{t('keep.auto.hint')}</div>
      {s.on ? (
        <>
          <div className="keep-times">
            {s.times.map((x, i) => (
              <div key={i} className="rowline">
                <select className="select" aria-label={t('keep.auto.day')} value={x.day} onChange={(e) => setTime(i, { day: Number(e.target.value) })} onBlur={reread}>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {dayName(d)}
                    </option>
                  ))}
                </select>
                <span className="hint">{t('keep.auto.time')}</span>
                <input
                  type="time"
                  aria-label={t('keep.auto.time')}
                  value={x.time}
                  onChange={(e) => {
                    const time = cleanTime(e.target.value)
                    if (time) setTime(i, { time })
                  }}
                  onBlur={reread}
                />
                <button className="btn" onClick={() => void save({ on: s.on, times: s.times.filter((_, n) => n !== i) })}>
                  {t('keep.auto.remove')}
                </button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn" disabled={s.times.length >= MAX_SERVICE_TIMES} onClick={add}>
              {t('keep.auto.add')}
            </button>
            <span className="hint" role="status">
              {s.times.length
                ? next
                  ? t('keep.auto.next', { when: next.toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })
                  : ''
                : t('keep.auto.noTimes')}
            </span>
          </div>
        </>
      ) : null}
    </>
  )
}
