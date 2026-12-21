// Settings for the "system" leftovers: keyboard shortcuts, the Zamar folder and
// backups, and new versions. Shown at the end of Settings; the new-version note
// itself sits at the top (UpdateNote).

import { useEffect, useState } from 'react'
import type { LiveState } from '../../../shared/types'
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
import type { BackupInfo, LibraryInfo, MoveProgress, MoveResult } from '../../../shared/system'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { refuseIfLocked, useLock } from '../safety/store'
import { isMac, useShortcuts, useUpdate } from './hooks'
import './system.css'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const

export function SystemSettings() {
  return (
    <>
      <ShortcutsSection />
      <FolderSection />
      <UpdateSection />
    </>
  )
}

// ---------------------------------------------------------------- keyboard shortcuts

function ShortcutsSection() {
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

// ---------------------------------------------------------------- folder and backups

function useScreenBusy(): boolean {
  const [live, setLive] = useState<LiveState | null>(null)
  useEffect(() => {
    void window.zamar.live.get().then(setLive)
    return window.zamar.live.onChange(setLive)
  }, [])
  return !!live && (!!live.item || live.logo) && !live.black
}

const when = (b: BackupInfo) => {
  const d = new Date(b.takenAt)
  const day = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return b.kind === 'daily' ? day : `${day}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
}

function FolderSection() {
  const { t } = useUi()
  const lock = useLock()
  const busy = useScreenBusy()
  const [info, setInfo] = useState<LibraryInfo | null>(null)
  const [open, setOpen] = useState<'move' | 'restore' | null>(null)
  const [progress, setProgress] = useState<MoveProgress | null>(null)
  const [moving, setMoving] = useState(false)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const [backups, setBackups] = useState<BackupInfo[] | null>(null)
  const [confirm, setConfirm] = useState<BackupInfo | null>(null)
  const [restarting, setRestarting] = useState(false)

  useEffect(() => {
    void window.zamar.system.library.info().then(setInfo)
    return window.zamar.system.library.onProgress(setProgress)
  }, [])
  useEffect(() => {
    if (open === 'restore') void window.zamar.system.backups.list().then(setBackups)
  }, [open])

  const toggle = (which: 'move' | 'restore') => {
    if (open !== which && refuseIfLocked(lock)) return
    setNote(null)
    setConfirm(null)
    setOpen(open === which ? null : which)
  }

  const moveText = (r: MoveResult): string =>
    r.ok
      ? t('sys.move.done', { path: r.to })
      : r.reason === 'showing'
        ? t('sys.busy')
        : r.reason === 'inside'
          ? t('sys.move.inside')
          : r.reason === 'notEmpty'
            ? t('sys.move.notEmpty')
            : r.reason === 'space'
              ? t('sys.move.space')
              : t('sys.move.failed', { detail: r.detail ?? r.reason })

  async function move() {
    if (refuseIfLocked(lock)) return
    if (busy) return setNote({ text: t('sys.busy'), bad: true })
    setNote(null)
    setMoving(true)
    setProgress(null)
    try {
      const r = await window.zamar.system.library.move()
      if (r.ok) setRestarting(true)
      if (r.ok || r.reason !== 'cancelled') setNote({ text: moveText(r), bad: !r.ok })
    } finally {
      setMoving(false)
      setProgress(null)
    }
  }

  async function restore(b: BackupInfo) {
    if (refuseIfLocked(lock)) return
    if (busy) return setNote({ text: t('sys.busy'), bad: true })
    const r = await window.zamar.system.backups.restore(b.file)
    setConfirm(null)
    if (r.ok) {
      setRestarting(true)
      setNote({ text: t('sys.restarting') })
    } else setNote({ text: t(r.reason === 'showing' ? 'sys.busy' : r.reason === 'broken' ? 'sys.restore.broken' : 'sys.restore.missing'), bad: true })
  }

  const pct = progress ? Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100)) : 0

  return (
    <>
      <h2 style={h2}>{t('sys.folder.title')}</h2>
      {info ? <div className="hint">{t('sys.folder.where', { path: info.root })}</div> : null}
      {info?.restored ? (
        <div className={`note ${info.restored.ok ? '' : 'bad'}`} role="status" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ flex: 1 }}>{info.restored.ok ? t('sys.restore.done', { file: info.restored.file }) : t('sys.restore.failed')}</span>
          <button className="btn" onClick={() => void window.zamar.system.library.forgetNote().then(() => setInfo({ ...info, restored: null }))}>
            {t('ok')}
          </button>
        </div>
      ) : null}
      {info?.movedFrom ? (
        <div className="note" role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: '1 1 260px' }}>{t('sys.move.movedNote', { path: info.movedFrom })}</span>
          <button
            className="btn"
            onClick={async () => {
              if (refuseIfLocked(lock)) return
              const ok = await window.zamar.system.library.removeOld()
              setNote({ text: t(ok ? 'sys.move.removedOld' : 'sys.move.removeFailed'), bad: !ok })
              if (ok) setInfo({ ...info, movedFrom: null })
            }}
          >
            {t('sys.move.removeOld')}
          </button>
          <button className="btn" onClick={() => void window.zamar.system.library.forgetNote().then(() => setInfo({ ...info, movedFrom: null }))}>
            {t('sys.move.keepOld')}
          </button>
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className={`btn ${open === 'move' ? 'blue' : ''}`} aria-expanded={open === 'move'} disabled={restarting} onClick={() => toggle('move')}>
          {t('sys.move.button')}
        </button>
        <button className={`btn ${open === 'restore' ? 'blue' : ''}`} aria-expanded={open === 'restore'} disabled={restarting} onClick={() => toggle('restore')}>
          {t('sys.restore.button')}
        </button>
      </div>
      {open === 'move' && !restarting ? (
        <div className="keystep">
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>{t('sys.move.explain')}</div>
          {busy ? <div className="note bad">{t('sys.busy')}</div> : null}
          <div>
            <button className="btn primary" disabled={moving || busy} onClick={() => void move()}>
              {t('sys.move.choose')}
            </button>
          </div>
          {moving && progress ? (
            <>
              <div className="hint" role="status">
                {t(progress.step === 'copy' ? 'sys.move.copying' : 'sys.move.checking', { n: pct })}
              </div>
              <div className="sys-progress">
                <div style={{ width: `${pct}%` }} />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {open === 'restore' && !restarting ? (
        <div className="keystep">
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>{t('sys.restore.explain')}</div>
          {busy ? <div className="note bad">{t('sys.busy')}</div> : null}
          {backups && !backups.length ? <div className="hint">{t('sys.restore.none')}</div> : null}
          {confirm ? (
            <div className="note" role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ flex: '1 1 260px' }}>{t('sys.restore.confirm', { date: when(confirm) })}</span>
              <button className="btn primary" disabled={busy} onClick={() => void restore(confirm)}>
                {t('sys.restore.yes')}
              </button>
              <button className="btn" onClick={() => setConfirm(null)}>
                {t('cancel')}
              </button>
            </div>
          ) : null}
          <div className="sys-backups" role="list">
            {(backups ?? []).map((b) => (
              <div key={b.file} className="rowline" role="listitem">
                <span>
                  {t('sys.restore.row', { date: when(b), songs: b.songs, services: b.services })}{' '}
                  {b.kind === 'update' ? t('sys.restore.kindUpdate') : b.kind === 'restore' ? t('sys.restore.kindRestore') : ''}
                </span>
                <button className="btn" disabled={busy} onClick={() => setConfirm(b)}>
                  {t('sys.restore.use')}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {note ? (
        <div className={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}
    </>
  )
}

// ---------------------------------------------------------------- new versions

function UpdateSection() {
  const { t } = useUi()
  const s = useUpdate()
  if (!s) return null
  return (
    <>
      <h2 style={h2}>{t('sys.update.section')}</h2>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={s.on} onChange={(e) => void window.zamar.system.updates.setOn(e.target.checked)} />
        {t('sys.update.setting')}
      </label>
      <div className="hint">
        {t('sys.update.settingHint')} {t('sys.update.current', { current: s.current })}
      </div>
    </>
  )
}

/** The quiet note at the top of Settings when a newer Zamar is out. Never a pop-up. */
export function UpdateNote() {
  const { t } = useUi()
  const s = useUpdate()
  if (!s?.available) return null
  return (
    <div className="note" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span className="sys-dot" aria-hidden="true" />
      <span style={{ flex: '1 1 300px' }}>
        <strong>{t('sys.update.title')}</strong> {t('sys.update.body', { version: s.available.version, current: s.current })}
      </span>
      <button className="btn" onClick={() => void window.zamar.system.updates.open()}>
        {t('sys.update.get')} ↗
      </button>
      <button className="btn" onClick={() => void window.zamar.system.updates.dismiss()}>
        {t('sys.update.later')}
      </button>
    </div>
  )
}
