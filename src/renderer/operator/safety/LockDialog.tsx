import { useState } from 'react'
import { validPin, type LockState } from '../../../shared/safety'
import { useUi } from '../ui'
import { Modal } from './Modal'

interface Props {
  lock: LockState
  onClose(): void
}

/** Turn the Sunday lock on or off, with an optional PIN. */
export function LockDialog({ lock, onClose }: Props) {
  const { t } = useUi()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const api = window.zamar.safety.lock
  const digits = (v: string) => setPin(v.replace(/\D/g, '').slice(0, 8))

  async function turnOn() {
    if (pin && !lock.hasPin && !validPin(pin)) return setError(t('lock.pinBad'))
    await api.lock(lock.hasPin ? '' : pin)
    onClose()
  }

  async function turnOff() {
    const next = await api.unlock(pin)
    if (next.locked) setError(t('lock.pinWrong'))
    else onClose()
  }

  async function removePin() {
    const next = await api.clearPin(pin)
    if (next.hasPin) setError(t('lock.pinWrong'))
    else {
      setPin('')
      setError('')
    }
  }

  const pinField = (label: string) => (
    <label className="field" style={{ maxWidth: 320 }}>
      {label}
      <input
        className="input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={pin}
        onChange={(e) => {
          digits(e.target.value)
          setError('')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void (lock.locked ? turnOff() : turnOn())
        }}
      />
    </label>
  )

  return (
    <Modal
      title={t('lock.title')}
      onClose={onClose}
      actions={
        lock.locked ? (
          <button className="btn primary" onClick={() => void turnOff()}>
            {t('lock.turnOff')}
          </button>
        ) : (
          <button className="btn primary" onClick={() => void turnOn()}>
            🔒 {t('lock.turnOn')}
          </button>
        )
      }
    >
      <p className="safetytext">{t('lock.explain')}</p>
      {lock.locked ? (
        lock.hasPin ? pinField(t('lock.pinEnter')) : null
      ) : (
        <>
          {lock.hasPin ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {pinField(t('lock.pinEnter'))}
              <button className="btn" disabled={!pin} onClick={() => void removePin()}>
                {t('lock.removePin')}
              </button>
            </div>
          ) : (
            pinField(t('lock.pinNew'))
          )}
          <label className="safetycheck">
            <input type="checkbox" checked={lock.autoSunday} onChange={(e) => void api.setAutoSunday(e.target.checked)} /> {t('lock.auto')}
          </label>
        </>
      )}
      {error ? (
        <div className="safetybad" role="alert">
          {error}
        </div>
      ) : null}
      {lock.hasPin ? <div className="hint">{t('lock.forgot')}</div> : null}
    </Modal>
  )
}
