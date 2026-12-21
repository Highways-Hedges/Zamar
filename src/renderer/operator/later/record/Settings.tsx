// The recording and streaming part of Settings. Everything is chosen once;
// on Sunday the volunteer only presses Record in the top bar.

import { useEffect, useRef, useState } from 'react'
import type { WordKey } from '../../../../shared/words'
import {
  SOUND_DEFAULT,
  SOUND_NONE,
  bitrates,
  secondsLeft,
  sizeText,
  type RecordSettings,
  type RecordSetup,
  type StreamService,
  type ToolStatus
} from '../../../../shared/later/record-logic'
import { useUi } from '../../ui'
import { useLock } from '../../safety/store'
import { errorCode, recordApi } from './client'
import { problemText } from './Toolbar'
import './record.css'

interface Device {
  id: string
  label: string
}

/** Cameras and sound inputs on this computer, kept up to date as they are plugged in. */
function useDevices(): { cameras: Device[]; inputs: Device[]; refresh(): void } {
  const [all, setAll] = useState<MediaDeviceInfo[]>([])
  const refresh = () => void navigator.mediaDevices.enumerateDevices().then(setAll, () => setAll([]))
  useEffect(() => {
    refresh()
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh)
  }, [])
  const pick = (kind: MediaDeviceKind, name: string) =>
    all.filter((d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, label: d.label || `${name} ${i + 1}` }))
  return { cameras: pick('videoinput', 'Camera'), inputs: pick('audioinput', 'Input'), refresh }
}

/** Open the chosen sound input while Settings is open, to show how loud it is. */
function useLevel(soundId: string, onOpened: () => void): number {
  const [level, setLevel] = useState(0)
  useEffect(() => {
    if (soundId === SOUND_NONE) return void setLevel(0)
    let stop = false
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    let timer = 0
    const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    void navigator.mediaDevices
      .getUserMedia({ audio: soundId === SOUND_DEFAULT ? plain : { ...plain, deviceId: { exact: soundId } } })
      .then((s) => {
        if (stop) return s.getTracks().forEach((tr) => tr.stop())
        stream = s
        onOpened()
        ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 1024
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Float32Array(an.fftSize)
        timer = window.setInterval(() => {
          an.getFloatTimeDomainData(buf)
          let peak = 0
          for (const v of buf) peak = Math.max(peak, Math.abs(v))
          setLevel(peak)
        }, 100)
      })
      .catch(() => setLevel(-1))
    return () => {
      stop = true
      clearInterval(timer)
      stream?.getTracks().forEach((tr) => tr.stop())
      void ctx?.close()
    }
  }, [soundId])
  return level
}

function CameraCheck({ id, label, onOpened }: { id: string; label: string; onOpened: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    void navigator.mediaDevices
      .getUserMedia({ video: id ? { deviceId: { exact: id } } : true, audio: false })
      .then((s) => {
        if (stop) return s.getTracks().forEach((tr) => tr.stop())
        stream = s
        onOpened()
        if (ref.current) ref.current.srcObject = s
      })
      .catch(() => {})
    return () => {
      stop = true
      stream?.getTracks().forEach((tr) => tr.stop())
    }
  }, [id])
  return <video ref={ref} className="reccam" autoPlay muted playsInline aria-label={label} />
}

export function Settings() {
  const { t, pro } = useUi()
  const lock = useLock()
  const [cfg, setCfg] = useState<RecordSetup | null>(null)
  const [keyDraft, setKeyDraft] = useState('')
  const [editingKey, setEditingKey] = useState(false)
  const [urlDraft, setUrlDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const devices = useDevices()
  const s = cfg?.settings
  const level = useLevel(s?.soundId ?? SOUND_NONE, devices.refresh)

  useEffect(() => {
    void recordApi.config().then(setCfg)
    return recordApi.onTool((tool: ToolStatus) => setCfg((c) => (c ? { ...c, tool } : c)))
  }, [])

  if (!cfg || !s) return null
  const locked = lock.locked

  const act = async (fn: () => Promise<RecordSetup>) => {
    setError('')
    try {
      setCfg(await fn())
      return true
    } catch (e) {
      setError(errorCode(e))
      return false
    }
  }
  const save = (patch: Partial<RecordSettings>) => void act(() => recordApi.save(patch))

  const tool = cfg.tool
  const rate = bitrates(s.quality, 'file')
  const hours = cfg.freeBytes === null ? null : Math.floor(secondsLeft(cfg.freeBytes, rate.video + rate.audio) / 360) / 10
  const services: StreamService[] = pro ? ['youtube', 'facebook', 'custom'] : ['youtube', 'facebook']
  const cameraId = s.cameraId && devices.cameras.some((c) => c.id === s.cameraId) ? s.cameraId : (devices.cameras.find((c) => c.label === s.cameraLabel)?.id ?? '')
  const soundKnown = s.soundId === SOUND_NONE || s.soundId === SOUND_DEFAULT || devices.inputs.some((d) => d.id === s.soundId)

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('record.title')}</h2>
      <div className="hint">{t('record.intro')}</div>
      {locked ? <div className="note">{t('record.locked')}</div> : null}
      <fieldset className="recset" disabled={locked}>
        <div className="field">
          {t('record.what')}
          <div className="recchoices" role="radiogroup">
            {(['slides', 'camera'] as const).map((src) => (
              <label key={src} className={`recchoice ${s.source === src ? 'sel' : ''}`}>
                <input type="radio" name="recsource" checked={s.source === src} onChange={() => save({ source: src })} />
                <span>
                  <strong style={{ color: 'var(--text)' }}>{t(src === 'slides' ? 'record.slides' : 'record.camera')}</strong>
                  <span className="hint">{t(src === 'slides' ? 'record.slidesHint' : 'record.cameraHint')}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {s.source === 'camera' ? (
          <div className="recrow" style={{ alignItems: 'flex-start' }}>
            <label className="field" style={{ flex: '1 1 220px' }}>
              {t('record.whichCamera')}
              {devices.cameras.length ? (
                <select
                  className="select"
                  value={cameraId}
                  onChange={(e) => {
                    const c = devices.cameras.find((d) => d.id === e.target.value)
                    save({ cameraId: c?.id ?? '', cameraLabel: c?.label ?? '' })
                  }}
                >
                  {cameraId ? null : <option value="">{devices.cameras[0].label}</option>}
                  {devices.cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="note bad">{t('record.noCameras')}</span>
              )}
            </label>
            {devices.cameras.length ? <CameraCheck id={cameraId} label={t('record.cameraPicture')} onOpened={devices.refresh} /> : null}
          </div>
        ) : null}

        <label className="field" style={{ maxWidth: 420 }}>
          {t('record.sound')}
          <select
            className="select"
            value={soundKnown ? s.soundId : SOUND_DEFAULT}
            onChange={(e) => {
              const v = e.target.value
              const d = devices.inputs.find((x) => x.id === v)
              save({ soundId: v, soundLabel: d?.label ?? '' })
            }}
          >
            <option value={SOUND_DEFAULT}>{t('record.soundDefault')}</option>
            {devices.inputs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
            <option value={SOUND_NONE}>{t('record.soundNone')}</option>
          </select>
        </label>
        {s.soundId !== SOUND_NONE ? (
          <div className="field" style={{ maxWidth: 420 }}>
            {t('record.level')}
            {level < 0 ? (
              <span className="note bad">{t('record.problem.sound')}</span>
            ) : (
              <div className="recmeter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} aria-label={t('record.level')}>
                <div style={{ width: `${Math.min(100, Math.round(Math.sqrt(level) * 100))}%` }} />
              </div>
            )}
          </div>
        ) : null}
        <div className="hint">{t('record.soundHint')}</div>

        <label className="field" style={{ maxWidth: 420 }}>
          {t('record.quality')}
          <select className="select" value={s.quality} onChange={(e) => save({ quality: e.target.value === '1080p' ? '1080p' : '720p' })}>
            <option value="720p">{t('record.q720')}</option>
            <option value="1080p">{t('record.q1080')}</option>
          </select>
        </label>

        <div className="field">
          {t('record.folder')}
          <div className="recrow">
            <span className="recpath" style={{ flex: '1 1 240px' }}>
              {cfg.folder}
            </span>
            <button className="btn" onClick={() => void act(recordApi.chooseFolder)}>
              {t('record.change')}
            </button>
          </div>
          {cfg.freeBytes !== null && hours !== null ? <span className="hint">{t('record.free', { size: sizeText(cfg.freeBytes), hours })}</span> : null}
        </div>
      </fieldset>
      <div className="recrow">
        <button className="btn" onClick={() => void recordApi.openFolder()}>
          {t('record.open')}
        </button>
      </div>

      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('record.online')}</h2>
      <div className="hint">{t('record.onlineIntro')}</div>
      <fieldset className="recset" disabled={locked}>
        <div className="field">
          {t('record.tool')}
          {tool.ready ? (
            <span className="saved">{t('record.toolReady')}</span>
          ) : !tool.available ? (
            <span className="note">{t('record.toolNone')}</span>
          ) : (
            <>
              <span className="hint">{t('record.toolNeeded', { size: sizeText(tool.size) })}</span>
              <div className="recrow">
                <button className="btn primary" disabled={tool.progress !== null} onClick={() => void act(recordApi.setupTool)}>
                  {tool.progress !== null ? t('record.toolGetting', { n: Math.round(tool.progress * 100) }) : t('record.toolGet')}
                </button>
                {tool.progress !== null ? (
                  <div className="recprogress">
                    <div style={{ width: `${Math.round(tool.progress * 100)}%` }} />
                  </div>
                ) : null}
              </div>
              {tool.error ? <span className="note bad">{t(tool.error === 'wrong' ? 'record.toolWrong' : 'record.toolFailed')}</span> : null}
            </>
          )}
        </div>

        <label className="field" style={{ maxWidth: 420 }}>
          {t('record.where')}
          <select className="select" value={services.includes(s.service) ? s.service : 'youtube'} onChange={(e) => save({ service: e.target.value as StreamService })}>
            {services.map((sv) => (
              <option key={sv} value={sv}>
                {sv === 'custom' ? t('record.pro.custom') : t(`record.service.${sv}` as WordKey)}
              </option>
            ))}
          </select>
        </label>
        {pro && s.service === 'custom' ? (
          <label className="field" style={{ maxWidth: 520 }}>
            {t('record.pro.url')}
            <input
              className="input"
              value={urlDraft ?? s.customUrl}
              placeholder="rtmp://"
              spellCheck={false}
              onChange={(e) => setUrlDraft(e.target.value)}
              onBlur={() => {
                if (urlDraft !== null && urlDraft !== s.customUrl) save({ customUrl: urlDraft })
                setUrlDraft(null)
              }}
            />
            <span className="hint">{t('record.pro.urlHint')}</span>
          </label>
        ) : null}

        <div className="field" style={{ maxWidth: 520 }}>
          {t('record.key')}
          {cfg.key.hasKey && !editingKey ? (
            <div className="recrow">
              <span className="saved">{t('record.keySaved', { masked: cfg.key.masked })}</span>
              <button className="btn" onClick={() => setEditingKey(true)}>
                {t('record.keyChange')}
              </button>
              <button className="btn" onClick={() => void act(recordApi.removeKey)}>
                {t('record.keyRemove')}
              </button>
            </div>
          ) : (
            <form
              className="recrow"
              onSubmit={(e) => {
                e.preventDefault()
                void act(() => recordApi.saveKey(keyDraft)).then((ok) => {
                  if (ok) {
                    setKeyDraft('')
                    setEditingKey(false)
                  }
                })
              }}
            >
              <input
                className="input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={t('record.keyPaste')}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                style={{ flex: '1 1 240px' }}
              />
              <button className="btn primary" type="submit" disabled={!keyDraft.trim()}>
                {t('record.keySave')}
              </button>
              {editingKey ? (
                <button className="btn" type="button" onClick={() => setEditingKey(false)}>
                  {t('cancel')}
                </button>
              ) : null}
            </form>
          )}
          <span className="hint">{t('record.keyPrivate')}</span>
        </div>
      </fieldset>
      {error && !error.includes('zamar-locked') ? (
        <div className="note bad" role="alert">
          {problemText(t, error)}
        </div>
      ) : null}
    </>
  )
}
