// "Share with other computers" in Settings: choose the shared folder (Pro),
// and see when it last shared.

import { useEffect, useState } from 'react'
import type { ShareStatus } from '../../../shared/v2/sync'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'

const NOTE: Record<string, WordKey> = {
  missing: 'share.missing',
  newer: 'share.newer',
  readonly: 'share.readonly',
  waitingLive: 'share.waitingLive'
}

export function SyncSettings() {
  const { t, pro } = useUi()
  const api = window.zamar.v2.sync
  const [st, setSt] = useState<ShareStatus | null>(null)
  const [, tick] = useState(0)

  useEffect(() => {
    void api.status().then(setSt)
    const off = api.onStatus(setSt)
    // Keep "2 min ago" fresh.
    const timer = setInterval(() => tick((n) => n + 1), 30000)
    return () => {
      off()
      clearInterval(timer)
    }
  }, [api])

  if (!st) return null
  const when = () => {
    const mins = Math.floor((Date.now() - st.lastShared) / 60000)
    return mins < 1 ? t('share.justNow') : t('share.minutes', { n: mins })
  }

  if (!pro) {
    if (!st.on) return null
    return (
      <>
        <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('share.title')}</h2>
        <div className="hint" role="status">
          {st.lastShared ? t('share.simpleOn', { when: when() }) : t('share.stWorking')}
        </div>
        {st.note && NOTE[st.note] ? <div className="note">{t(NOTE[st.note])}</div> : null}
      </>
    )
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('share.title')}</h2>
      <div className="hint">{t('share.intro')}</div>
      {st.on && st.folder ? (
        <>
          <div style={{ fontWeight: 600, wordBreak: 'break-all' }}>{t('share.folder', { folder: st.folder })}</div>
          <div className={st.state === 'ok' ? 'saved' : 'hint'} role="status">
            {st.state === 'working' ? t('share.stWorking') : st.lastShared ? t('share.stOk', { when: when() }) : t('share.stNever')}{' '}
            {st.state === 'ok' ? t('share.counts', { songs: st.counts.songs, services: st.counts.services, media: st.counts.media }) : ''}
          </div>
          {st.received ? <div className="hint">{t('share.received', { n: st.received })}</div> : null}
          {st.note && NOTE[st.note] ? (
            <div className={`note ${st.state === 'error' ? 'bad' : ''}`} role="alert">
              {t(NOTE[st.note])}
            </div>
          ) : null}
          {st.problems.length ? (
            <div className="hint">
              {t('share.problems', { n: st.problems.length })}
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {st.problems.slice(0, 5).map((x) => (
                  <li key={x} style={{ wordBreak: 'break-all' }}>
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" disabled={st.state === 'working'} onClick={() => void api.now().then(setSt)}>
              {t('share.now')}
            </button>
            <button className="btn" onClick={() => void api.choose().then(setSt)}>
              {t('share.change')}
            </button>
            <button className="btn" onClick={() => void api.turnOff().then(setSt)}>
              {t('share.off')}
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => void api.choose().then(setSt)}>
            {t('share.choose')}
          </button>
          <span className="hint">{t('share.stOff')}</span>
        </div>
      )}
      <div className="hint">
        {t('share.notShared')} {t('share.computer', { name: st.computerName })}
      </div>
    </>
  )
}
