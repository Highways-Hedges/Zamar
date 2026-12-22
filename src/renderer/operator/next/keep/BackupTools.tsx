// The extra backup tools in Settings, beside moving the folder and restoring a
// whole backup: back up now, copy a backup to a USB stick, use one from a
// stick, and bring back a single song.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { sizeText } from '../../../../shared/later/record-logic'
import { MANUAL_PREFIX, USB_PREFIX, type BackupSizes, type BackupSongList, type DriveInfo, type UsbProgress } from '../../../../shared/next/keep-logic'
import type { BackupInfo } from '../../../../shared/system'
import { refuseIfLocked, useLock } from '../../safety/store'
import { useUi } from '../../ui'
import { keep } from './api'
import './keep.css'

export interface Note {
  text: string
  bad?: boolean
}

/** "(made by hand)" or "(from a USB stick)" for a row in the list of backups; '' for the others. */
export function useBackupKind(): (b: BackupInfo) => string {
  const { t } = useUi()
  return (b) => (b.file.startsWith(MANUAL_PREFIX) ? t('keep.backup.kindManual') : b.file.startsWith(USB_PREFIX) ? t('keep.backup.kindUsb') : '')
}

/** A date and time for a backup row: the daily ones only say the day. */
export const backupWhen = (b: BackupInfo): string => {
  const d = new Date(b.takenAt)
  const day = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return b.kind === 'daily' ? day : `${day}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
}

// ---------------------------------------------------------------- back up now

export function BackupNowButton({ disabled, onNote }: { disabled?: boolean; onNote(n: Note): void }) {
  const { t } = useUi()
  const [busy, setBusy] = useState(false)
  return (
    <button
      className="btn"
      disabled={disabled || busy}
      onClick={async () => {
        setBusy(true)
        try {
          await keep.backup.now()
          onNote({ text: t('keep.backup.done', { time: new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) }) })
        } finally {
          setBusy(false)
        }
      }}
    >
      {t('keep.backup.now')}
    </button>
  )
}

// ---------------------------------------------------------------- copy to a USB stick

export function UsbPanel() {
  const { t } = useUi()
  const [drives, setDrives] = useState<DriveInfo[] | null>(null)
  const [sizes, setSizes] = useState<BackupSizes | null>(null)
  const [withMedia, setWithMedia] = useState(true)
  const [progress, setProgress] = useState<UsbProgress | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note | null>(null)

  const look = useCallback(() => {
    setDrives(null)
    void keep.usb.drives().then(setDrives)
  }, [])
  useEffect(() => {
    look()
    void keep.backup.sizes().then(setSizes)
    return keep.usb.onProgress(setProgress)
  }, [look])

  async function copy(drive: string | null) {
    setNote(null)
    setProgress(null)
    setBusy(true)
    try {
      const r = await keep.usb.copy(drive, withMedia)
      if (r.ok) setNote({ text: t('keep.usb.done', { files: r.files, size: sizeText(r.bytes), folder: r.folder }) })
      else if (r.reason !== 'cancelled')
        setNote({ text: r.reason === 'space' ? t('keep.usb.space') : r.reason === 'notWritable' ? t('keep.usb.notWritable') : t('keep.usb.failed', { detail: r.detail ?? '' }), bad: true })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const need = sizes ? sizes.dataBytes + (withMedia ? sizes.mediaBytes : 0) : 0
  // The first half of the work is copying, the second half reading it back.
  const half = progress ? progress.done / Math.max(1, progress.total) : 0
  const pct = Math.min(100, Math.round((half < 0.5 ? half * 2 : (half - 0.5) * 2) * 100))
  return (
    <div className="keystep" data-keep="usb">
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>{t('keep.usb.explain')}</div>
      {sizes ? (
        <>
          <div className="hint">{t('keep.usb.dataOnly', { size: sizeText(sizes.dataBytes) })}</div>
          {sizes.mediaFiles ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <input type="checkbox" checked={withMedia} disabled={busy} onChange={(e) => setWithMedia(e.target.checked)} />
              {t('keep.usb.withMedia', { size: sizeText(sizes.mediaBytes) })}
            </label>
          ) : null}
        </>
      ) : null}
      {drives && !drives.length ? <div className="hint">{t('keep.usb.noDrives')}</div> : null}
      <div className="keep-rows" role="list">
        {(drives ?? []).map((d) => {
          const full = d.freeBytes < need
          return (
            <div key={d.path} className="rowline" role="listitem">
              <span className="grow">
                {t('keep.usb.drive', { name: d.name, free: sizeText(d.freeBytes) })}
                {full ? <div className="sub">{t('keep.usb.space')}</div> : null}
              </span>
              <button className="btn primary" disabled={busy || full} onClick={() => void copy(d.path)}>
                {t('keep.usb.copyHere')}
              </button>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" disabled={busy || !drives} onClick={look}>
          {t('keep.usb.look')}
        </button>
        <button className="btn" disabled={busy} onClick={() => void copy(null)}>
          {t('keep.usb.choose')}
        </button>
      </div>
      {busy && progress ? (
        <>
          <div className="hint" role="status">
            {t(half < 0.5 ? 'keep.usb.copying' : 'keep.usb.checking', { n: pct })}
          </div>
          <div className="sys-progress">
            <div style={{ width: `${pct}%` }} />
          </div>
        </>
      ) : null}
      {note ? (
        <div className={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- use a backup from a stick

export function UseFromUsbButton({ disabled, onAdded, onNote }: { disabled?: boolean; onAdded(): void; onNote(n: Note): void }) {
  const { t } = useUi()
  const lock = useLock()
  return (
    <button
      className="btn"
      disabled={disabled}
      onClick={async () => {
        if (refuseIfLocked(lock)) return
        const r = await keep.usb.use()
        if (r.ok) {
          onNote({ text: t('keep.usb.used', { n: r.mediaAdded }) })
          onAdded()
        } else if (r.reason !== 'cancelled') onNote({ text: t(r.reason === 'newer' ? 'keep.usb.newer' : 'keep.usb.broken'), bad: true })
      }}
    >
      {t('keep.usb.use')}
    </button>
  )
}

// ---------------------------------------------------------------- bring back one song

export function OneSongPanel() {
  const { t } = useUi()
  const lock = useLock()
  const kind = useBackupKind()
  const [backups, setBackups] = useState<BackupInfo[] | null>(null)
  const [file, setFile] = useState('')
  const [list, setList] = useState<BackupSongList | null>(null)
  const [loading, setLoading] = useState(false)
  const [q, setQ] = useState('')
  const [note, setNote] = useState<Note | null>(null)

  const loadBackups = useCallback(async () => {
    const all = await window.zamar.system.backups.list()
    setBackups(all)
    setFile((f) => (all.some((b) => b.file === f) ? f : (all[0]?.file ?? '')))
  }, [])
  useEffect(() => void loadBackups(), [loadBackups])

  const loadSongs = useCallback(async (f: string) => {
    if (!f) return setList(null)
    setLoading(true)
    try {
      setList(await keep.song.list(f))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => void loadSongs(file), [file, loadSongs])

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (list?.songs ?? []).filter((s) => words.every((w) => `${s.title} ${s.author} ${s.firstLines}`.toLowerCase().includes(w)))
  }, [list, q])

  async function restore(songId: number) {
    if (refuseIfLocked(lock)) return
    const r = await keep.song.restore(file, songId)
    setNote(r.ok ? { text: t(r.how === 'added' ? 'keep.song.added' : 'keep.song.replaced', { title: r.title }) } : { text: t('keep.song.failed'), bad: true })
    await loadSongs(file)
  }

  return (
    <div className="keystep" data-keep="song">
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>{t('keep.song.explain')}</div>
      {backups && !backups.length ? <div className="hint">{t('sys.restore.none')}</div> : null}
      {backups?.length ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="hint" htmlFor="keep-song-backup">
            {t('keep.song.pick')}
          </label>
          <select id="keep-song-backup" className="select" style={{ flex: '1 1 260px' }} value={file} onChange={(e) => setFile(e.target.value)}>
            {backups.map((b) => (
              <option key={b.file} value={b.file}>
                {`${backupWhen(b)} ${b.kind === 'update' ? t('sys.restore.kindUpdate') : b.kind === 'restore' ? t('sys.restore.kindRestore') : kind(b)}`.trim()}
              </option>
            ))}
          </select>
          {(list?.songs.length ?? 0) > 8 ? (
            <input className="input" style={{ flex: '1 1 160px' }} type="search" placeholder={t('keep.song.find')} aria-label={t('keep.song.find')} value={q} onChange={(e) => setQ(e.target.value)} />
          ) : null}
        </div>
      ) : null}
      {note ? (
        <div className={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}
      {list && !list.songs.length && !loading ? <div className="hint">{t('keep.song.none')}</div> : null}
      <div className="keep-rows" role="list">
        {shown.map((s) => (
          <div key={s.id} className="rowline" role="listitem">
            <span className="grow">
              <div>
                {s.title}
                {s.author ? <span className="sub"> · {s.author}</span> : null}
              </div>
              <div className="sub">{s.firstLines}</div>
            </span>
            <span className={`keep-tag ${s.state}`}>{t(s.state === 'gone' ? 'keep.song.gone' : 'keep.song.changed')}</span>
            <button className="btn" onClick={() => void restore(s.id)}>
              {t('keep.song.use')}
            </button>
          </div>
        ))}
      </div>
      {list && list.songs.length && list.same ? <div className="hint">{t('keep.song.same', { n: list.same })}</div> : null}
    </div>
  )
}
