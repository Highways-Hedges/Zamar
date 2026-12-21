// The preacher's remote part of Settings. Pro sets it up (on/off, QR code, PIN,
// "Let the preacher change slides"); Simple shows the QR code once it is on.

import { useEffect, useState } from 'react'
import type { PreacherStatus } from '../../../shared/v2/preacher'
import { QrCode } from '../RemoteSettings'
import { useUi } from '../ui'

export function PreacherSettings() {
  const { t, pro } = useUi()
  const api = window.zamar.v2.preacher
  const [st, setSt] = useState<PreacherStatus | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void api.status().then(setSt)
    const off = api.onStatus(setSt)
    const timer = setInterval(() => void api.status().then(setSt), 5000)
    return () => {
      off()
      clearInterval(timer)
    }
  }, [api])

  if (!st) return null
  const link = st.links[0]
  const turn = async (on: boolean) => {
    setBusy(true)
    try {
      setSt(await api.setOn(on))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('preacher.title')}</h2>
      <div className="hint">{t('preacher.intro')}</div>
      {pro ? (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
          <input type="checkbox" checked={st.on} disabled={busy} onChange={(e) => void turn(e.target.checked)} /> {t('preacher.turnOn')}
        </label>
      ) : !st.on ? (
        <div className="hint">{t('preacher.simpleOff')}</div>
      ) : null}
      {st.on && st.problem === 'port' ? (
        <div className="note bad" role="alert">
          {t('remote.portBusy')}
        </div>
      ) : null}
      {st.on && st.problem === 'no-network' ? <div className="note">{t('remote.noNetwork')}</div> : null}
      {st.on && link ? (
        <div className="remotebox">
          <QrCode rows={link.qr} label={t('remote.scan')} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, flex: '1 1 220px' }}>
            <div style={{ fontWeight: 600 }}>{t('remote.scan')}</div>
            <div className="hint">{t('remote.orType')}</div>
            <div className="remoteaddress">{link.address.replace(/^http:\/\//, '')}</div>
            <div>
              <span className="hint">{t('remote.pin')} </span>
              <span className="remotepin">
                {st.pin.slice(0, 3)} {st.pin.slice(3)}
              </span>
            </div>
            <div className={st.phones ? 'saved' : 'hint'} role="status">
              {t('preacher.phones', { n: st.phones })}
            </div>
            {st.links.slice(1).map((l) => (
              <div key={l.address} className="hint">
                {t('remote.otherNetwork', { address: l.address.replace(/^http:\/\//, '') })}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {st.on ? (
        <>
          {pro ? (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
                <input type="checkbox" checked={st.allowSlides} onChange={(e) => void api.setAllowSlides(e.target.checked).then(setSt)} /> {t('preacher.allow')}
              </label>
              <div className="hint">{t('preacher.allowHint')}</div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => void api.newCode().then(setSt)}>
                  {t('preacher.newCode')}
                </button>
                <span className="hint" style={{ flex: '1 1 200px' }}>
                  {t('preacher.newCodeHint')}
                </span>
              </div>
            </>
          ) : null}
          <div className="hint">{t('preacher.separate')}</div>
          <div className="hint">{t('remote.sameWifi')}</div>
        </>
      ) : null}
    </>
  )
}
