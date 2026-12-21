// Planning Center in Settings (Pro): paste a personal access token once.

import { useEffect, useState } from 'react'
import type { WordKey } from '../../../shared/words'
import { pcoErrorCode, type PcoStatus } from '../../../shared/v2/pco'
import { useUi } from '../ui'

const TOKEN_PAGE = 'https://api.planningcenteronline.com/oauth/applications'

export function pcoErrorWord(e: unknown): WordKey {
  const code = pcoErrorCode(e)
  const map: Record<string, WordKey> = {
    auth: 'pco.errAuth',
    forbidden: 'pco.errForbidden',
    rate: 'pco.errRate',
    offline: 'pco.errOffline',
    server: 'pco.errServer',
    notfound: 'pco.errNotfound',
    notconnected: 'pco.errNotconnected'
  }
  return (code && map[code]) || 'pco.errBad'
}

export function PcoSettings() {
  const { t, pro } = useUi()
  const api = window.zamar.v2.pco
  const [st, setSt] = useState<PcoStatus | null>(null)
  const [appId, setAppId] = useState('')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<WordKey | null>(null)

  useEffect(() => {
    void api.status().then(setSt)
  }, [api])

  if (!pro || !st) return null

  async function connect() {
    setBusy(true)
    setError(null)
    try {
      setSt(await api.connect(appId, secret))
      setAppId('')
      setSecret('')
    } catch (e) {
      setError(pcoErrorWord(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('pco.title')}</h2>
      <div className="hint">{t('pco.intro')}</div>
      {st.fixtures ? <div className="note">{t('pco.fixtures')}</div> : null}
      {st.connected ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="saved" role="status">
            {st.organization ? t('pco.connected', { name: st.organization }) : t('pco.connectedNoName')}
          </span>
          {st.appIdHint ? <span className="hint">{t('pco.tokenHint', { id: st.appIdHint })}</span> : null}
          {!st.fixtures ? (
            <button className="btn" onClick={() => void api.disconnect().then(setSt)}>
              {t('pco.disconnect')}
            </button>
          ) : null}
          <span className="hint" style={{ flexBasis: '100%' }}>
            {t('pco.later')}
          </span>
          {!st.encrypted && !st.fixtures ? <div className="note">{t('pco.plainSecret')}</div> : null}
        </div>
      ) : (
        <>
          <div className="hint">
            <a href={TOKEN_PAGE} target="_blank" rel="noreferrer">
              {t('pco.getToken')}
            </a>{' '}
            {t('pco.tokenSteps')}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ flex: '1 1 220px' }}>
              {t('pco.appId')}
              <input className="input" value={appId} spellCheck={false} autoComplete="off" onChange={(e) => setAppId(e.target.value)} />
            </label>
            <label className="field" style={{ flex: '1 1 220px' }}>
              {t('pco.secret')}
              <input className="input" type="password" value={secret} spellCheck={false} autoComplete="off" onChange={(e) => setSecret(e.target.value)} />
            </label>
            <button className="btn primary" disabled={busy || !appId.trim() || !secret.trim()} onClick={() => void connect()}>
              {busy ? t('pco.connecting') : t('pco.connect')}
            </button>
          </div>
          {!st.encrypted ? <div className="hint">{t('pco.plainSecret')}</div> : null}
        </>
      )}
      {error ? (
        <div className="note bad" role="alert">
          {t(error)}
        </div>
      ) : null}
    </>
  )
}
