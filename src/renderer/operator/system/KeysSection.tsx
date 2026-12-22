// Settings, keyboard shortcuts. Split out of SystemSettings.tsx so this and the
// folder-and-backups section can be changed by different pieces of work.

import { useEffect, useState } from 'react'
import {
  assignKey,
  checkKey,
  conflictFor,
  findConflicts,
  keyLabel,
  keyOf,
  removeKey,
  shortcutChanges,
  SHORTCUTS,
  STANDARD_SHORTCUTS,
  type ShortcutAction,
  type ShortcutMap
} from '../../../shared/shortcuts'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { refuseIfLocked, useLock } from '../safety/store'
import { isMac, useShortcuts } from './hooks'
import { ClickerTest } from '../next/guide/ClickerTest'
import './system.css'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const

// ---------------------------------------------------------------- keyboard shortcuts

export function ShortcutsSection() {
  const { t, pro } = useUi()
  const lock = useLock()
  const saved = useShortcuts()
  const [map, setMap] = useState<ShortcutMap>(saved)
  const [recording, setRecording] = useState<{ action: ShortcutAction; replace?: string } | null>(null)
  const [ask, setAsk] = useState<{ action: ShortcutAction; key: string; replace?: string; other: ShortcutAction } | null>(null)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  useEffect(() => setMap(saved), [saved])

  const label = (a: ShortcutAction) => t(SHORTCUTS.find((s) => s.id === a)!.label)
  const save = (next: ShortcutMap, text = t('sys.keys.saved')) => {
    setMap(next)
    setNote({ text })
    void window.zamar.system.shortcuts.set(shortcutChanges(next))
  }

  const give = (action: ShortcutAction, key: string, replace?: string) => {
    const r = assignKey(map, action, key, replace)
    if (r.problem === 'onlyKey') setNote({ text: t('sys.keys.onlyKey', { key: keyLabel(key, isMac), action: label(r.tookFrom!) }), bad: true })
    else if (r.problem) setNote({ text: problemText(r.problem, key), bad: true })
    else save(r.map)
  }

  const problemText = (p: string, key: string) =>
    t(({ never: 'sys.keys.never', reserved: 'sys.keys.reserved', slideNumber: 'sys.keys.slideNumber', needsModifier: 'sys.keys.needsModifier', empty: 'sys.keys.never' } as Record<string, WordKey>)[p], {
      key: keyLabel(key, isMac)
    })

  // Listen for the new key before anything else does (Settings closes on Escape, but Escape can be a shortcut).
  useEffect(() => {
    if (!recording) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      const key = keyOf(e)
      if (!key) return
      const { action, replace } = recording
      setRecording(null)
      if (key === replace) return
      const problem = checkKey(action, key)
      if (problem) return setNote({ text: problemText(problem, key), bad: true })
      const other = conflictFor(map, action, key)
      if (other && map[other].length === 1) return setNote({ text: t('sys.keys.onlyKey', { key: keyLabel(key, isMac), action: label(other) }), bad: true })
      if (other) return setAsk({ action, key, replace, other })
      give(action, key, replace)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, map])

  const start = (action: ShortcutAction, replace?: string) => {
    if (refuseIfLocked(lock)) return
    setNote(null)
    setAsk(null)
    setRecording({ action, replace })
  }
  const editable = pro && !lock.locked
  const conflicts = findConflicts(map)

  return (
    <>
      <h2 style={h2}>{t('sys.keys.title')}</h2>
      <div className="hint">{pro ? t('sys.keys.hint') : t('sys.keys.proOnly')}</div>
      {/* "Press your clicker": works in Simple too, a clicker is the one thing a volunteer must be able to set. */}
      {recording ? null : <ClickerTest map={map} onSave={save} />}
      <div className="sys-keys" role="table" aria-label={t('sys.keys.title')}>
        <span className="hint" role="columnheader">
          {t('sys.keys.action')}
        </span>
        <span className="hint" role="columnheader">
          {t('sys.keys.keys')}
        </span>
        {SHORTCUTS.map((s) => (
          <ShortcutRow
            key={s.id}
            name={t(s.label)}
            keys={map[s.id]}
            editable={editable}
            recording={recording?.action === s.id ? (recording.replace ?? '+') : null}
            onChange={(k) => start(s.id, k)}
            onAdd={() => start(s.id)}
            onRemove={(k) => save(removeKey(map, s.id, k))}
          />
        ))}
        <span style={{ fontSize: 13 }} role="cell">
          {t('sys.key.slideNumber')}
        </span>
        <span className="keychips" role="cell">
          <span className="sys-chip">1 … 9</span>
          <span className="hint">{t('sys.keys.fixed')}</span>
        </span>
      </div>
      {recording ? (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="note" role="status">
            {t('sys.keys.press')}
          </span>
          <button className="btn" onClick={() => setRecording(null)}>
            {t('cancel')}
          </button>
        </div>
      ) : null}
      {ask ? (
        <div className="note" role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: 1 }}>{t('sys.keys.conflict', { key: keyLabel(ask.key, isMac), action: label(ask.other) })}</span>
          <button
            className="btn primary"
            onClick={() => {
              setAsk(null)
              give(ask.action, ask.key, ask.replace)
            }}
          >
            {t('sys.keys.useHere')}
          </button>
          <button className="btn" onClick={() => setAsk(null)}>
            {t('cancel')}
          </button>
        </div>
      ) : null}
      {conflicts.map((c) => (
        <div key={c.key} className="note bad" role="alert">
          {t('sys.keys.conflicts', { key: keyLabel(c.key, isMac) })}
        </div>
      ))}
      {note ? <div className={note.bad ? 'note bad' : 'saved'}>{note.text}</div> : null}
      {editable ? (
        <div>
          <button
            className="btn"
            disabled={JSON.stringify(map) === JSON.stringify(STANDARD_SHORTCUTS)}
            onClick={() => {
              setRecording(null)
              save(STANDARD_SHORTCUTS, t('sys.keys.resetDone'))
            }}
          >
            {t('sys.keys.reset')}
          </button>
        </div>
      ) : null}
    </>
  )
}

function ShortcutRow(props: {
  name: string
  keys: string[]
  editable: boolean
  /** The key being changed, '+' while adding one, or null. */
  recording: string | null
  onChange(key: string): void
  onAdd(): void
  onRemove(key: string): void
}) {
  const { t } = useUi()
  const { name, keys, editable, recording } = props
  return (
    <>
      <span style={{ fontSize: 13 }} role="cell">
        {name}
      </span>
      <span className="keychips" role="cell">
        {keys.map((k) =>
          editable ? (
            <span key={k} className={`sys-chip ${recording === k ? 'recording' : ''}`}>
              <button className="linkbtn" style={{ padding: 0, color: 'inherit', fontFamily: 'inherit' }} title={t('sys.keys.change')} onClick={() => props.onChange(k)}>
                {recording === k ? '…' : keyLabel(k, isMac)}
              </button>
              {keys.length > 1 ? (
                <button className="x" aria-label={`${t('sys.keys.remove')}: ${keyLabel(k, isMac)}`} title={t('sys.keys.remove')} onClick={() => props.onRemove(k)}>
                  ×
                </button>
              ) : null}
            </span>
          ) : (
            <span key={k} className="sys-chip">
              {keyLabel(k, isMac)}
            </span>
          )
        )}
        {editable ? (
          <button className={`linkbtn ${recording === '+' ? 'recording' : ''}`} onClick={props.onAdd}>
            {recording === '+' ? '…' : t('sys.keys.add')}
          </button>
        ) : null}
      </span>
    </>
  )
}
