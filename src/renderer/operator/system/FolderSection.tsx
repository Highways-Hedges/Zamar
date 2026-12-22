// Settings, the Zamar folder and backups. Split out of SystemSettings.tsx so this
// and the keyboard section can be changed by different pieces of work.

import { useEffect, useState } from 'react'
import type { LiveState } from '../../../shared/types'
import type { BackupInfo, LibraryInfo, MoveProgress, MoveResult } from '../../../shared/system'
import { useUi } from '../ui'
import { refuseIfLocked, useLock } from '../safety/store'
import { BackupNowButton, OneSongPanel, UsbPanel, UseFromUsbButton, useBackupKind } from '../next/keep/BackupTools'
import './system.css'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const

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

export function FolderSection() {
  const { t } = useUi()
  const lock = useLock()
  const busy = useScreenBusy()
  const [info, setInfo] = useState<LibraryInfo | null>(null)
  const [open, setOpen] = useState<'move' | 'restore' | 'usb' | 'song' | null>(null)
  const backupKind = useBackupKind()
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

  const toggle = (which: 'move' | 'restore' | 'usb' | 'song') => {
    // Copying to a stick changes nothing in Zamar, so the Sunday lock allows it.
    if (open !== which && which !== 'usb' && refuseIfLocked(lock)) return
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
        <BackupNowButton
          disabled={restarting}
          onNote={(n) => {
            setNote(n)
            if (open === 'restore') void window.zamar.system.backups.list().then(setBackups)
          }}
        />
        <button className={`btn ${open === 'usb' ? 'blue' : ''}`} aria-expanded={open === 'usb'} disabled={restarting} onClick={() => toggle('usb')}>
          {t('keep.usb.button')}
        </button>
        <button className={`btn ${open === 'move' ? 'blue' : ''}`} aria-expanded={open === 'move'} disabled={restarting} onClick={() => toggle('move')}>
          {t('sys.move.button')}
        </button>
        <button className={`btn ${open === 'restore' ? 'blue' : ''}`} aria-expanded={open === 'restore'} disabled={restarting} onClick={() => toggle('restore')}>
          {t('sys.restore.button')}
        </button>
        <button className={`btn ${open === 'song' ? 'blue' : ''}`} aria-expanded={open === 'song'} disabled={restarting} onClick={() => toggle('song')}>
          {t('keep.song.button')}
        </button>
      </div>
      {open === 'usb' && !restarting ? <UsbPanel /> : null}
      {open === 'song' && !restarting ? <OneSongPanel /> : null}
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
                  {b.kind === 'update' ? t('sys.restore.kindUpdate') : b.kind === 'restore' ? t('sys.restore.kindRestore') : backupKind(b)}
                </span>
                <button className="btn" disabled={busy} onClick={() => setConfirm(b)}>
                  {t('sys.restore.use')}
                </button>
              </div>
            ))}
          </div>
          <div>
            <UseFromUsbButton disabled={busy} onAdded={() => void window.zamar.system.backups.list().then(setBackups)} onNote={setNote} />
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
