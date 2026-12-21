// The Record and Go live buttons in the top bar. Red means it is happening,
// with the time beside it; stopping asks once, so a stray click mid-sermon
// never ends the recording.

import { useLayoutEffect, useRef, useState } from 'react'
import type { WordKey } from '../../../../shared/words'
import { TRIES_BEFORE_ADVICE, elapsedText, sizeText, type RecordStatus } from '../../../../shared/later/record-logic'
import { useUi } from '../../ui'
import { useNow } from '../../safety/store'
import { KNOWN_PROBLEMS, errorCode, recordApi, useRecordStatus } from './client'
import './record.css'

type Ask = 'rec' | 'live' | null

export function problemText(t: ReturnType<typeof useUi>['t'], code: string): string {
  return KNOWN_PROBLEMS.has(code) ? t(`record.problem.${code}` as WordKey) : t('record.problem.other', { why: code })
}

function serviceName(t: ReturnType<typeof useUi>['t'], s: RecordStatus): string {
  return t(`record.service.${s.service}` as WordKey)
}

export function Toolbar() {
  const { t, pro } = useUi()
  const st = useRecordStatus()
  const [busy, setBusy] = useState<'rec' | 'live' | 'stop' | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const now = useNow(!!(st?.recording || st?.stream), 1000)
  // Messages open towards the middle of the window, whichever side the buttons ended up on.
  const ref = useRef<HTMLDivElement>(null)
  const [atRight, setAtRight] = useState(false)
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    if (r) setAtRight(r.left > window.innerWidth / 2)
  })
  if (!st) return null

  const rec = st.recording
  const live = st.stream
  const run = async (what: 'rec' | 'live' | 'stop', fn: () => Promise<RecordStatus>) => {
    setBusy(what)
    setError('')
    setAsk(null)
    try {
      await fn()
    } catch (e) {
      setError(errorCode(e))
    } finally {
      setBusy(null)
    }
  }

  const onRecord = () => {
    if (busy) return
    if (rec) return setAsk(ask === 'rec' ? null : 'rec')
    setSaved('')
    void run('rec', recordApi.start)
  }
  const stopRecording = () => {
    const file = rec?.file ?? ''
    void run('stop', async () => {
      const s = await recordApi.stop()
      setSaved(file)
      return s
    })
  }
  const onLive = () => {
    if (busy) return
    if (live) return setAsk(ask === 'live' ? null : 'live')
    void run('live', recordApi.goLive)
  }

  const recLabel = busy === 'rec' ? t('record.starting') : busy === 'stop' ? t('record.stopping') : rec ? t('record.recording', { time: elapsedText(now - rec.startedAt) }) : t('record.button')
  const liveLabel =
    busy === 'live' || live?.state === 'starting'
      ? t('record.live.starting')
      : live?.state === 'reconnecting'
        ? t('record.live.reconnecting')
        : live
          ? t('record.live.on', { time: elapsedText(now - live.startedAt) })
          : t('record.live.button')
  const problem = error || st.problem
  const diskLow = rec && rec.disk === 'low' && rec.minutesLeft !== null

  return (
    <>
      <div ref={ref} className={`topbtn recwrap ${atRight ? 'atright' : ''}`}>
        <button
          className={`btn recbtn ${rec ? 'going' : ''}`}
          aria-pressed={!!rec}
          title={rec ? t('record.askStop') : t('record.buttonHint')}
          onClick={onRecord}
          disabled={busy === 'stop'}
        >
          <span className="recdot" aria-hidden="true" />
          {recLabel}
        </button>
        {rec ? <span className="hint recsize">{sizeText(rec.bytes)}</span> : pro ? null : <span className="hint">{t('record.buttonHint')}</span>}
        {ask === 'rec' && rec ? (
          <div className="recpop" role="dialog" aria-label={t('record.askStop')}>
            <strong>{t('record.askStop')}</strong>
            <span className="hint">{t('record.askStopHint', { folder: st.folder })}</span>
            <div className="recpopbtns">
              <button className="btn" autoFocus onClick={() => setAsk(null)}>
                {t('record.keepGoing')}
              </button>
              <button className="btn recstop" onClick={stopRecording}>
                {t('record.stopNow')}
              </button>
            </div>
          </div>
        ) : null}
        {!ask && diskLow ? (
          <div className="recpop warn" role="alert">
            {t('record.problem.diskLow', { min: rec.minutesLeft ?? 0 })}
          </div>
        ) : null}
        {!ask && !diskLow && problem ? (
          <div className="recpop warn" role="alert">
            <span>{problemText(t, problem)}</span>
            <div className="recpopbtns">
              <button
                className="btn"
                onClick={() => {
                  setError('')
                  void recordApi.dismiss()
                }}
              >
                {t('ok')}
              </button>
            </div>
          </div>
        ) : null}
        {!ask && !problem && !rec && saved ? (
          <div className="recpop" role="status">
            <span>{t('record.saved', { file: saved })}</span>
            <div className="recpopbtns">
              <button className="btn" onClick={() => void recordApi.openFolder()}>
                {t('record.showFile')}
              </button>
              <button className="btn" onClick={() => setSaved('')}>
                {t('ok')}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {st.streamReady || live ? (
        <div className={`topbtn recwrap ${atRight ? 'atright' : ''}`}>
          <button
            className={`btn recbtn ${live ? (live.state === 'live' ? 'going' : 'trying') : ''}`}
            aria-pressed={!!live}
            title={live ? t('record.live.askStop') : t('record.live.hint', { service: serviceName(t, st) })}
            onClick={onLive}
          >
            <span className="recdot" aria-hidden="true" />
            {liveLabel}
          </button>
          {pro ? null : <span className="hint">{t('record.live.hint', { service: serviceName(t, st) })}</span>}
          {ask === 'live' && live ? (
            <div className="recpop" role="dialog" aria-label={t('record.live.askStop')}>
              <strong>{t('record.live.askStop')}</strong>
              <span className="hint">{t('record.live.askStopHint', { service: serviceName(t, st) })}</span>
              <div className="recpopbtns">
                <button className="btn" autoFocus onClick={() => setAsk(null)}>
                  {t('record.live.keep')}
                </button>
                <button
                  className="btn recstop"
                  onClick={() => {
                    setAsk(null)
                    void recordApi.endLive()
                  }}
                >
                  {t('record.live.stopNow')}
                </button>
              </div>
            </div>
          ) : null}
          {!ask && live?.state === 'reconnecting' && live.tries >= TRIES_BEFORE_ADVICE ? (
            <div className="recpop warn" role="alert">
              {t('record.live.advice')}
              {pro && live.error ? <span className="hint">{live.error}</span> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
