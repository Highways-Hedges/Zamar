import { useCallback, useEffect, useState } from 'react'
import type { LostFile } from '../../../shared/safety'
import { useUi } from '../ui'
import { CheckDialog } from './CheckDialog'
import { FileDialog, type FileNote } from './FileDialog'
import { LockDialog } from './LockDialog'
import { LostDialog } from './LostDialog'
import { OverlayDialog } from './OverlayDialog'
import { errorText, onRefused, useLock, useOverlay, watchRefusals } from './store'
import './safety.css'

interface Props {
  serviceId: number | null
  onSettings(): void
  /** Open an item of today's list in the middle of the window. */
  onPickItem(serviceItemId: number): void
  onRemoveItem(serviceItemId: number): Promise<void>
  /** A list was opened from a file: switch to it. */
  onServiceOpened(serviceId: number): void
  /** Songs or pictures changed: screens showing them should load again. */
  onLibraryChanged(): void
}

type Open = 'lock' | 'check' | 'overlay' | 'lost' | null

/** Sunday safety: the lock, the check before the service, countdown and messages, the service file. */
export function SafetyPanel({ serviceId, onSettings, onPickItem, onRemoveItem, onServiceOpened, onLibraryChanged }: Props) {
  const { t, pro } = useUi()
  const lock = useLock()
  const overlay = useOverlay()
  const [open, setOpen] = useState<Open>(null)
  const [file, setFile] = useState<FileNote | null>(null)
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState(0)
  const [lost, setLost] = useState<LostFile[]>([])

  const countLost = useCallback(() => void window.zamar.safety.lost.list().then(setLost), [])

  useEffect(() => {
    countLost()
    const api = window.zamar.safety
    const opened = (r: Parameters<Parameters<typeof api.serviceFile.onOpened>[0]>[0]) => {
      setFile({ kind: 'opened', result: r })
      onLibraryChanged()
      onServiceOpened(r.serviceId)
    }
    void api.serviceFile.pending().then((list) => list.forEach(opened))
    const offs = [
      watchRefusals(),
      onRefused(() => setRefused((n) => n + 1)),
      api.serviceFile.onOpened(opened),
      api.onLibraryChanged(() => {
        countLost()
        onLibraryChanged()
      })
    ]
    return () => offs.forEach((o) => o())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The "locked" note goes away by itself.
  useEffect(() => {
    if (!refused) return
    const id = setTimeout(() => setRefused(0), 5000)
    return () => clearTimeout(id)
  }, [refused])

  async function saveFile() {
    if (serviceId == null) return
    setBusy(true)
    try {
      const r = await window.zamar.safety.serviceFile.save(serviceId)
      if (r) setFile({ kind: 'saved', result: r })
    } catch (e) {
      setFile({ kind: 'error', message: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  async function openFile() {
    setBusy(true)
    try {
      const r = await window.zamar.safety.serviceFile.open()
      if (r) {
        setFile({ kind: 'opened', result: r })
        onLibraryChanged()
        onServiceOpened(r.serviceId)
      }
    } catch (e) {
      setFile({ kind: 'error', message: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const extras = !!overlay.countdown || !!overlay.banner || !!overlay.timer
  return (
    <section>
      <h2 className="h2">{t('safety.title')}</h2>
      <div className="safetygrid">
        <button className={`btn ${lock.locked ? 'on' : ''}`} aria-pressed={lock.locked} title={lock.locked ? t('lock.hintOn') : t('lock.hintOff')} onClick={() => setOpen('lock')}>
          {lock.locked ? '🔒' : '🔓'} {lock.locked ? t('lock.buttonOn') : t('lock.buttonOff')}
        </button>
        <button className="btn" title={t('check.hint')} disabled={serviceId == null} onClick={() => setOpen('check')}>
          ✓ {t('check.button')}
        </button>
        {pro ? (
          <>
            <button className={`btn wide ${extras ? 'blue' : ''}`} title={t('over.hint')} onClick={() => setOpen('overlay')}>
              ⏱ {t('over.button')}
            </button>
            <button className="btn" title={t('file.hint')} disabled={busy || serviceId == null} onClick={() => void saveFile()}>
              {t('file.save')}
            </button>
            <button className="btn" title={t('file.hint')} disabled={busy} onClick={() => void openFile()}>
              {t('file.open')}
            </button>
          </>
        ) : null}
        {lost.length ? (
          <button className="btn wide warnbtn" onClick={() => setOpen('lost')}>
            ⚠ {t('lost.button', { n: lost.length })}
          </button>
        ) : null}
      </div>
      {busy ? <div className="hint">{t('file.working')}</div> : null}
      {!pro ? <div className="hint" style={{ marginTop: 6 }}>{lock.locked ? t('lock.hintOn') : t('lock.hintOff')}</div> : null}

      {open === 'lock' ? <LockDialog lock={lock} onClose={() => setOpen(null)} /> : null}
      {open === 'check' && serviceId != null ? (
        <CheckDialog serviceId={serviceId} onClose={() => setOpen(null)} onSettings={onSettings} onLost={() => setOpen('lost')} onPickItem={onPickItem} onRemoveItem={onRemoveItem} />
      ) : null}
      {open === 'overlay' ? <OverlayDialog overlay={overlay} onClose={() => setOpen(null)} /> : null}
      {open === 'lost' ? (
        <LostDialog
          onClose={() => {
            setOpen(null)
            countLost()
          }}
          onChanged={() => {
            countLost()
            onLibraryChanged()
          }}
        />
      ) : null}
      {file ? <FileDialog note={file} onClose={() => setFile(null)} /> : null}
      {refused ? (
        <div className="locktoast" role="alert">
          <span>🔒 {t('lock.refused')}</span>
          <button
            className="btn"
            onClick={() => {
              setRefused(0)
              setOpen('lock')
            }}
          >
            {t('lock.turnOff')}
          </button>
        </div>
      ) : null}
    </section>
  )
}
