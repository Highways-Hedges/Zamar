// "Press your clicker": in Settings, with the keyboard shortcuts. While the test
// is running every key press stops here, so nothing on the big screen moves.
import { useEffect, useState } from 'react'
import { keyLabel, keyOf, SHORTCUTS, type ShortcutAction, type ShortcutMap } from '../../../../shared/shortcuts'
import { CLICKER_JOBS, jobsSeen, readPress, giveButtonTo, type ClickerJob } from '../../../../shared/next/guide-clicker'
import type { WordKey } from '../../../../shared/words'
import { useUi } from '../../ui'
import { refuseIfLocked, useLock } from '../../safety/store'
import { Need } from '../../later/roles'
import { isMac } from '../../system/hooks'
import './guide.css'

const JOB_WORDS: Record<ClickerJob, WordKey> = { next: 'guide.click.job.next', prev: 'guide.click.job.prev', black: 'guide.click.job.black' }

export function ClickerTest({ map, onSave }: { map: ShortcutMap; onSave(next: ShortcutMap, text: string): void }) {
  const { t } = useUi()
  const lock = useLock()
  const [on, setOn] = useState(false)
  /** Keys pressed in this test, oldest first. */
  const [keys, setKeys] = useState<string[]>([])
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)

  useEffect(() => {
    if (!on) return
    const onKey = (e: KeyboardEvent) => {
      // Nothing else may act on it: not the slides, not Settings (which closes on Escape), not a focused button.
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.type !== 'keydown' || e.repeat) return
      const key = keyOf(e)
      if (!key) return
      setNote(null)
      setKeys((k) => [...k, key].slice(-50))
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
    }
  }, [on])

  const actionName = (a: ShortcutAction) => t(SHORTCUTS.find((s) => s.id === a)!.label)

  if (!on) {
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          className="btn"
          onClick={() => {
            setKeys([])
            setNote(null)
            setOn(true)
          }}
        >
          {t('guide.click.start')}
        </button>
        <span className="hint" style={{ flex: '1 1 200px' }}>
          {t('guide.click.hint')}
        </span>
      </div>
    )
  }

  const presses = keys.map((k) => readPress(map, k))
  const seen = jobsSeen(presses)
  const last = presses[presses.length - 1] ?? null
  const lastKey = last ? keyLabel(last.key, isMac) : ''
  const isJob = !!last?.action && (CLICKER_JOBS as string[]).includes(last.action)

  const give = (job: ClickerJob) => {
    if (!last || refuseIfLocked(lock)) return
    const r = giveButtonTo(map, job, last.key)
    if (r.problem === 'onlyKey') return setNote({ text: t('sys.keys.onlyKey', { key: lastKey, action: actionName(r.tookFrom!) }), bad: true })
    if (r.problem) return setNote({ text: t('guide.click.gotNever', { key: lastKey }), bad: true })
    const text = t('guide.click.set', { key: lastKey, action: actionName(job) })
    onSave(r.map, text)
    setNote({ text })
  }

  return (
    <div className="guide-click" role="group" aria-label={t('guide.click.title')}>
      <strong>{t('guide.click.press')}</strong>
      <div className="hint">{t('guide.click.safe')}</div>
      <div className="jobs">
        {CLICKER_JOBS.map((j) => (
          <div key={j} className={`job ${seen[j] ? 'ok' : ''}`} data-job={j}>
            <span className="mark" aria-hidden="true">
              {seen[j] ? '✓' : ''}
            </span>
            <span>{t(JOB_WORDS[j])}</span>
            <span className="state">{seen[j] ? t('guide.click.works') : t('guide.click.waiting')}</span>
          </div>
        ))}
      </div>
      <div className="last" role="status" aria-live="polite">
        {!last
          ? null
          : last.slideNumber
            ? t('guide.click.gotNumber', { key: lastKey })
            : last.action
              ? t('guide.click.got', { key: lastKey, action: actionName(last.action) })
              : last.canSet
                ? t('guide.click.gotNone', { key: lastKey })
                : t('guide.click.gotNever', { key: lastKey })}
      </div>
      {last && last.canSet && !isJob ? (
        <Need action="system:shortcuts:set">
          <div className="setrow">
            <span className="hint">{last.action ? t('guide.click.changeTo') : t('guide.click.useFor')}</span>
            {CLICKER_JOBS.map((j) => (
              <button key={j} className="btn" onClick={() => give(j)}>
                {actionName(j)}
              </button>
            ))}
          </div>
        </Need>
      ) : null}
      {note ? (
        <div className={note.bad ? 'note bad' : 'saved'} role="status">
          {note.text}
        </div>
      ) : null}
      {seen.next && seen.prev ? <div className="saved">{t('guide.click.allGood')}</div> : <div className="hint">{t('guide.click.nothing')}</div>}
      <div>
        <button className="btn primary" onClick={() => setOn(false)}>
          {t('guide.click.stop')}
        </button>
      </div>
    </div>
  )
}
