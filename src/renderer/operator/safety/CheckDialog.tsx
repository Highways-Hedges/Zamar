import { useCallback, useEffect, useState } from 'react'
import { worstLevel, type CheckFix, type CheckLine } from '../../../shared/safety'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { convertibleLine } from '../../../shared/next/keep-logic'
import { ConvertButton } from '../next/keep/ConvertButton'
import { Modal } from './Modal'

interface Props {
  serviceId: number
  onClose(): void
  onSettings(): void
  onLost(): void
  onPickItem(serviceItemId: number): void
  onRemoveItem(serviceItemId: number): Promise<void>
}

const FIX_WORD: Record<CheckFix, WordKey> = {
  screen: 'check.fixScreen',
  lost: 'check.fixLost',
  lock: 'check.fixLock',
  item: 'check.fixItem',
  removeItem: 'check.fixRemove'
}

const MARK = { ok: '✓', warn: '!', problem: '✕' } as const

/** The check before the service: the big screen, today's list and the computer. */
export function CheckDialog({ serviceId, onClose, onSettings, onLost, onPickItem, onRemoveItem }: Props) {
  const { t } = useUi()
  const [lines, setLines] = useState<CheckLine[] | null>(null)

  const run = useCallback(async () => {
    setLines(null)
    setLines(await window.zamar.safety.check(serviceId))
  }, [serviceId])

  useEffect(() => {
    void run()
  }, [run])

  async function fix(line: CheckLine) {
    if (line.fix === 'screen') {
      onClose()
      onSettings()
    } else if (line.fix === 'lost') {
      onClose()
      onLost()
    } else if (line.fix === 'lock') {
      await window.zamar.safety.lock.lock()
      void run()
    } else if (line.fix === 'item' && line.serviceItemId != null) {
      onClose()
      onPickItem(line.serviceItemId)
    } else if (line.fix === 'removeItem' && line.serviceItemId != null) {
      await onRemoveItem(line.serviceItemId)
      void run()
    }
  }

  const problems = lines?.filter((l) => l.level === 'problem').length ?? 0
  const warnings = lines?.filter((l) => l.level === 'warn').length ?? 0
  const worst = lines ? worstLevel(lines) : 'ok'
  return (
    <Modal
      title={t('check.title')}
      width={680}
      onClose={onClose}
      actions={
        <button className="btn" disabled={!lines} onClick={() => void run()}>
          {t('check.again')}
        </button>
      }
    >
      {!lines ? (
        <div className="hint">{t('check.checking')}</div>
      ) : (
        <>
          <div className={`checksummary ${worst}`} role="status">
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
                {convertibleLine(l.key, l.vars?.ext) ? (
                  <ConvertButton target={l.serviceItemId != null ? { kind: 'serviceItem', serviceItemId: l.serviceItemId } : { kind: 'background' }} onDone={() => void run()} />
                ) : null}
                {l.fix ? (
                  <button className="btn" onClick={() => void fix(l)}>
                    {t(FIX_WORD[l.fix])}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}
