// Version 2: the on/off switch for the camera behind the words, under the copy of
// the big screen. Shown in Simple and Pro, but only once a camera was chosen in Settings.

import { useEffect, useState } from 'react'
import { useUi } from '../ui'
import { useNdiStatus } from './ndiStore'

export function CameraButton() {
  const { t } = useUi()
  const [status, setStatus] = useNdiStatus()
  const [projectorOn, setProjectorOn] = useState(true)
  useEffect(() => {
    const d = window.zamar.displays
    void d.status().then((s) => setProjectorOn(s.projectorOn))
    return d.onChange((s) => setProjectorOn(s.projectorOn))
  }, [])
  if (!status?.camera.deviceId) return null
  const cam = status.camera
  const name = cam.label || t('ndi.camNamed', { n: 1 })
  const toggle = async () => setStatus(await window.zamar.v2.ndi.setCamera({ on: !cam.on }))
  const note = !cam.on ? null : !projectorOn ? t('ndi.camNoScreen') : status.cameraState === 'failed' ? t('ndi.camFailed') : t('ndi.camOnNote')
  return (
    <div style={{ marginTop: 8 }}>
      <button className={`btn ${cam.on ? 'on' : ''}`} style={{ width: '100%' }} aria-pressed={cam.on} title={t('ndi.camButtonHint', { name })} onClick={() => void toggle()}>
        {t('ndi.camButton')}: {cam.on ? t('ndi.camOn') : t('ndi.camOff')}
      </button>
      {note ? (
        <div className="hint" role="status" style={{ marginTop: 4, color: status.cameraState === 'failed' || !projectorOn ? 'var(--chorus)' : undefined }}>
          {note}
        </div>
      ) : null}
    </div>
  )
}
