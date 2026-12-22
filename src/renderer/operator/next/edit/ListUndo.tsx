// Undo and Redo above the service list (rules: src/shared/next/edit-list.ts).
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ListChange, ListSteps } from '../../../../shared/next/edit-list'
import { isLockedError } from '../../../../shared/safety'
import { refusedNeed } from '../../../../shared/later/roles-rules'
import { undoKey } from '../../../../shared/undo'
import type { WordKey } from '../../../../shared/words'
import { Need } from '../../later/roles'
import { useUi } from '../../ui'

const call = <T,>(ch: string, ...args: unknown[]) => window.zamar.next.call(ch, ...args) as Promise<T>

/** Is the person typing somewhere, or is a window open on top? Then Ctrl+Z belongs to that. */
function busyElsewhere(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return true
  return !!document.querySelector('.overlay, [role="dialog"]')
}

/** The service list's heading with Undo and Redo beside it. */
export function ListHeading({ title }: { title: string }) {
  const { t } = useUi()
  const [steps, setSteps] = useState<ListSteps>({ undo: null, redo: null })
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl'

  useEffect(() => {
    void call<ListSteps>('edit2:list:steps').then(setSteps)
    const off = window.zamar.next.on('edit2:list:changed', (s) => setSteps(s as ListSteps))
    return () => {
      off()
      clearTimeout(timer.current)
    }
  }, [])

  const what = useCallback((c: ListChange) => t(`edit.did.${c.kind}` as WordKey, { title: c.title }), [t])
  const say = useCallback((text: string, bad = false) => {
    setNote({ text, bad })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNote(null), bad ? 8000 : 4000)
  }, [])

  const step = useCallback(
    async (which: 'undo' | 'redo') => {
      try {
        const done = await call<ListChange | null>('edit2:list:step', which)
        if (done) say(t(which === 'undo' ? 'edit.undo.done' : 'edit.redo.done', { what: what(done) }))
      } catch (e) {
        if (isLockedError(e)) say(t('edit.undo.locked'), true)
        else if (refusedNeed(e)) say(t('edit.undo.refused'), true)
        else throw e
      }
    },
    [say, t, what]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const which = undoKey(e)
      if (!which || busyElsewhere(e.target)) return
      e.preventDefault()
      void step(which)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  const undoHint = steps.undo ? t('edit.undo.hint', { what: what(steps.undo), key: mod }) : t('edit.undo.nothing')
  const redoHint = steps.redo ? t('edit.redo.hint', { what: what(steps.redo), key: mod }) : t('edit.redo.nothing')
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '0 0 8px' }}>
        <h2 className="h2" style={{ margin: 0, flex: 1 }}>
          {title}
        </h2>
        <Need action="services:move">
          <button className="iconbtn" data-edit="undo" style={{ fontSize: 12 }} disabled={!steps.undo} title={undoHint} aria-label={undoHint} onClick={() => void step('undo')}>
            ↶ {t('edit.undo')}
          </button>
          <button className="iconbtn" data-edit="redo" style={{ fontSize: 12 }} disabled={!steps.redo} title={redoHint} aria-label={redoHint} onClick={() => void step('redo')}>
            ↷ {t('edit.redo')}
          </button>
        </Need>
      </div>
      {note ? (
        <div role="status" className={note.bad ? 'notice' : 'saved'} style={{ margin: '-2px 0 8px' }}>
          {note.text}
        </div>
      ) : null}
    </>
  )
}
