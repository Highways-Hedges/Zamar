// The settings part for this version 2 feature: the camera behind the words and
// NDI output. Pro only; in Simple the camera button under the big-screen copy is enough.

import { useEffect, useState } from 'react'
import type { NdiSourceId, NdiSourceStatus, NdiStatus } from '../../../shared/v2/ndi'
import { useUi } from '../ui'
import { useNdiStatus } from './ndiStore'

const accent = { accentColor: 'var(--live)' }
const check = { display: 'flex', alignItems: 'center', gap: 10 } as const

interface Cam {
  deviceId: string
  label: string
}

/** The cameras this computer sees. Names only appear once a camera was allowed, so ask once if needed. */
async function listCameras(): Promise<Cam[]> {
  const md = navigator.mediaDevices
  if (!md) return []
  let all = (await md.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  if (all.length && all.every((d) => !d.label)) {
    try {
      const s = await md.getUserMedia({ video: true, audio: false })
      s.getTracks().forEach((t) => t.stop())
      all = (await md.enumerateDevices()).filter((d) => d.kind === 'videoinput')
    } catch {
      // no names then
    }
  }
  return all.map((d) => ({ deviceId: d.deviceId, label: d.label }))
}

export function NdiSettings() {
  const { pro } = useUi()
  const [status, setStatus] = useNdiStatus()
  if (!pro || !status) return null
  return (
    <>
      <CameraPart status={status} set={setStatus} />
      <NdiPart status={status} set={setStatus} />
    </>
  )
}

function CameraPart({ status, set }: { status: NdiStatus; set(s: NdiStatus): void }) {
  const { t } = useUi()
  const [cams, setCams] = useState<Cam[] | null>(null)
  const [dim, setDim] = useState(status.camera.dim)
  const cam = status.camera
  const find = () =>
    void listCameras()
      .then(setCams)
      .catch(() => setCams([]))
  useEffect(find, [])
  useEffect(() => setDim(cam.dim), [cam.dim])
  const save = async (patch: Partial<NdiStatus['camera']>) => set(await window.zamar.v2.ndi.setCamera(patch))
  const list = cams ?? []
  // Keep the chosen camera in the list even while it is unplugged.
  const shown = cam.deviceId && !list.some((c) => c.deviceId === cam.deviceId) ? [...list, { deviceId: cam.deviceId, label: cam.label }] : list
  const name = (c: Cam, i: number) => c.label || t('ndi.camNamed', { n: i + 1 })
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('ndi.camTitle')}</h2>
      <div className="hint">{t('ndi.camHint')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, alignItems: 'end' }}>
        <label className="field">
          {t('ndi.camPick')}
          <select
            className="select"
            value={cam.deviceId}
            onChange={(e) => {
              const i = shown.findIndex((c) => c.deviceId === e.target.value)
              const c = shown[i]
              void save(c ? { deviceId: c.deviceId, label: name(c, i) } : { deviceId: '', label: '', on: false })
            }}
          >
            <option value="">{t('ndi.camNone')}</option>
            {shown.map((c, i) => (
              <option key={c.deviceId || i} value={c.deviceId}>
                {name(c, i)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('ndi.camDim', { n: dim })}
          <input
            type="range"
            min={0}
            max={80}
            step={5}
            value={dim}
            disabled={!cam.deviceId}
            onChange={(e) => setDim(Number(e.target.value))}
            onPointerUp={() => void save({ dim })}
            onKeyUp={() => void save({ dim })}
            style={accent}
          />
        </label>
      </div>
      {cams && !cams.length ? (
        <div className="hint" style={{ color: 'var(--chorus)' }}>
          {t('ndi.camNoneFound')}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={check}>
          <input type="checkbox" checked={cam.on} disabled={!cam.deviceId} onChange={(e) => void save({ on: e.target.checked })} /> {t('ndi.camShow')}
        </label>
        <button className="linkbtn" onClick={find}>
          {t('ndi.camLook')}
        </button>
      </div>
      {cam.on && status.cameraState === 'failed' ? (
        <div className="hint" role="status" style={{ color: 'var(--chorus)' }}>
          {t('ndi.camFailed')}
        </div>
      ) : null}
      {cam.deviceId ? <div className="hint">{t('ndi.camToggleHint')}</div> : null}
    </>
  )
}

function NdiPart({ status, set }: { status: NdiStatus; set(s: NdiStatus): void }) {
  const { t } = useUi()
  const api = window.zamar.v2.ndi
  const found = status.runtime === 'found'
  const line = (s: NdiSourceStatus) =>
    !s.on ? '' : !s.sending ? t('ndi.starting') : s.receivers < 0 ? t('ndi.sending') : s.receivers === 0 ? t('ndi.waiting') : s.receivers === 1 ? t('ndi.receivers1') : t('ndi.receivers', { n: s.receivers })
  const source = (id: NdiSourceId, label: string) => {
    const s = status.sources[id]
    const note = found ? line(s) : ''
    return (
      <div>
        <label style={check}>
          <input type="checkbox" checked={s.on} disabled={!found && !s.on} onChange={async (e) => set(await api.setOut({ [id]: e.target.checked }))} /> {label}
        </label>
        {note ? (
          <div className="hint" role="status" style={{ marginLeft: 26, color: s.receivers > 0 ? 'var(--ok)' : undefined }}>
            {note}
          </div>
        ) : null}
      </div>
    )
  }
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('ndi.title')}</h2>
      <div className="hint">{t('ndi.hint')}</div>
      <div className="hint" role="status" style={{ color: found ? 'var(--ok)' : 'var(--chorus)' }}>
        {found ? (status.version ? t('ndi.found', { version: status.version }) : t('ndi.foundPlain')) : status.runtime === 'failed' ? t('ndi.failed', { error: status.error }) : t('ndi.missing')}
      </div>
      {!found ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn primary" onClick={() => void api.download()}>
            {t('ndi.get')}
          </button>
          <button className="btn" onClick={async () => set(await api.recheck())}>
            {t('ndi.recheck')}
          </button>
        </div>
      ) : null}
      {source('slides', t('ndi.slides'))}
      {source('words', t('ndi.words'))}
      <div className="hint">{t('ndi.wordsHint')}</div>
      <div className="hint" style={{ opacity: 0.7 }}>
        {t('ndi.trademark')}
      </div>
    </>
  )
}
