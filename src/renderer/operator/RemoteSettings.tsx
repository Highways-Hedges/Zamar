import { useEffect, useMemo, useState } from 'react'
import type { RemoteStatus } from '../../shared/remote'
import { useUi } from './ui'

/** A QR code drawn from rows of '1' (dark) and '0', with the white edge phone cameras need. */
export function QrCode({ rows, size = 190, label }: { rows: string[]; size?: number; label: string }) {
  const path = useMemo(() => {
    let d = ''
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '1') d += `M${x + 4} ${y + 4}h1v1h-1z`
    })
    return d
  }, [rows])
  const n = rows.length + 8
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges" style={{ borderRadius: 8, flex: 'none' }}>
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}

/** The phone remote part of Settings: turn it on, then scan the square with a phone. */
export function RemoteSettingsSection() {
  const { t, pro } = useUi()
  const api = window.zamar.remote
  const [st, setSt] = useState<RemoteStatus | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void api.status().then(setSt)
    const off = api.onStatus(setSt)
    // The computer may join Wi-Fi while Settings is open.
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
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }} data-tour="remote">{t('remote.title')}</h2>
      <div className="hint">{t('remote.intro')}</div>
      {pro ? (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }} data-tour="remote-on">
          <input type="checkbox" checked={st.on} disabled={busy} onChange={(e) => void turn(e.target.checked)} /> {t('remote.turnOn')}
        </label>
      ) : !st.on ? (
        <div className="hint">{t('remote.simpleOff')}</div>
      ) : null}
      {st.on && st.problem === 'port' ? (
        <div className="note bad" role="alert">
          {t('remote.portBusy')}
        </div>
      ) : null}
      {st.on && st.problem === 'no-network' ? <div className="note">{t('remote.noNetwork')}</div> : null}
      {st.on && link ? (
        <div className="remotebox" data-tour="remote-code">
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
              {t('remote.phones', { n: st.phones })}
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
          <div className="hint">{t('remote.sameWifi')}</div>
          <div className="hint">{t('remote.firewall')}</div>
          <div className="hint">{t('remote.plain')}</div>
          {pro ? (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }} data-tour="remote-newcode">
              <button className="btn" onClick={() => void api.newCode().then(setSt)}>
                {t('remote.newCode')}
              </button>
              <span className="hint" style={{ flex: '1 1 200px' }}>
                {t('remote.newCodeHint')}
              </span>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  )
}
