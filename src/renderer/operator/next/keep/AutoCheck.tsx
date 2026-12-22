// The check before the service, run by itself half an hour before each
// service the church has set. Everything ready: a small note in the corner.
// Something to fix: the list opens so nobody can miss it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { convertibleLine } from '../../../../shared/next/keep-logic'
import { worstLevel, type CheckLine } from '../../../../shared/safety'
import { Modal } from '../../safety/Modal'
import { useUi } from '../../ui'
import { keep } from './api'
import { ConvertButton } from './ConvertButton'
import './keep.css'
import '../../safety/safety.css'

/** How often the window asks whether a check is due. */
const ASK_EVERY = 20_000
const MARK = { ok: '✓', warn: '!', problem: '✕' } as const

interface Ran {
  time: string
  serviceId: number | null
  lines: CheckLine[] | null
  failed?: boolean
}

export function AutoCheck() {
  const { t } = useUi()
  const [ran, setRan] = useState<Ran | null>(null)
  const [open, setOpen] = useState(false)
  const busy = useRef(false)

  const run = useCallback(async (serviceId: number, time: string) => {
    const lines = await window.zamar.safety.check(serviceId)
    setRan({ time, serviceId, lines })
    return lines
  }, [])

  useEffect(() => {
    const ask = async () => {
      if (busy.current) return
      busy.current = true
      try {
        const due = await keep.check.due()
        if (!due) return
        const time = new Date(due.serviceAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
        if (due.serviceId == null) {
          setRan({ time, serviceId: null, lines: null })
          setOpen(false)
        } else {
          try {
            const lines = await run(due.serviceId, time)
            // Only something that must be fixed interrupts; things worth a look wait in the corner.
            setOpen(worstLevel(lines) === 'problem')
          } catch {
            // e.g. nobody is signed in where sign-in is needed: say so once, do not try all half hour.
            setRan({ time, serviceId: due.serviceId, lines: null, failed: true })
            setOpen(false)
          }
        }
        await keep.check.done(due.key)
      } catch {
        // asked again in a moment
      } finally {
        busy.current = false
      }
    }
    // Soon after Zamar opens (it may have been started inside the half hour), then steadily.
    const first = setTimeout(() => void ask(), 4000)
    const timer = setInterval(() => void ask(), ASK_EVERY)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [run])

  if (!ran) return null
  const { lines, time, serviceId } = ran
  if (!lines || !open) {
    const worst = lines ? worstLevel(lines) : 'warn'
    return (
      <div className={`keep-toast ${worst === 'ok' ? '' : 'warn'}`} role="status" data-keep-auto="note">
        <span className="mark" aria-hidden="true">
          {worst === 'ok' ? '✓' : '!'}
        </span>
        <span style={{ flex: 1 }}>{lines ? (worst === 'ok' ? t('keep.auto.ranOk', { time }) : `${t('keep.auto.ranTitle', { time })}. ${worst === 'problem' ? t('check.problems', { n: lines.filter((l) => l.level === 'problem').length }) : t('check.warnings', { n: lines.filter((l) => l.level === 'warn').length })}`) : t(ran.failed ? 'keep.auto.failed' : 'keep.auto.noList', { time })}</span>
        {lines ? (
          <button className="btn" onClick={() => setOpen(true)}>
            {t('keep.auto.show')}
          </button>
        ) : null}
        <button className="btn" onClick={() => setRan(null)}>
          {t('close')}
        </button>
      </div>
    )
  }
  const problems = lines.filter((l) => l.level === 'problem').length
  const warnings = lines.filter((l) => l.level === 'warn').length
  const again = () => (serviceId != null ? void run(serviceId, time) : undefined)
  return (
    <Modal
      title={t('keep.auto.ranTitle', { time })}
      width={680}
      onClose={() => setRan(null)}
      actions={
        <button className="btn" onClick={again}>
          {t('check.again')}
        </button>
      }
    >
      <div className={`checksummary ${worstLevel(lines)}`} role="status">
        {problems ? t('check.problems', { n: problems }) : warnings ? t('check.warnings', { n: warnings }) : t('check.allGood')}
        {problems && warnings ? ` · ${t('check.warnings', { n: warnings })}` : ''}
      </div>
      <ul className="checklist">
        {lines.map((l, i) => (
          <li key={i} className={l.level}>
            <span className="mark" aria-hidden="true">
              {MARK[l.level]}
            </span>
            <span style={{ flex: 1 }}>{t(l.key, l.vars)}</span>
            {convertibleLine(l.key, l.vars?.ext) ? <ConvertButton target={l.serviceItemId != null ? { kind: 'serviceItem', serviceItemId: l.serviceItemId } : { kind: 'background' }} onDone={again} /> : null}
          </li>
        ))}
      </ul>
      {problems + warnings > 0 ? <div className="hint">{t('keep.auto.more')}</div> : null}
    </Modal>
  )
}
