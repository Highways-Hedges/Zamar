import { useEffect, useRef, useState } from 'react'
import type { MediaInfo, StageSize } from '../../shared/types'
import { cropToScreen, mediaUrl } from '../../shared/media'
import { useUi } from './ui'

interface Props {
  media: MediaInfo
  stage: StageSize
  onClose(): void
  onSaved(m: MediaInfo): void
}

/** Cut a picture to the big screen's shape: drag the frame, zoom with the slider. */
export function CropDialog({ media, stage, onClose, onSaved }: Props) {
  const { t } = useUi()
  const img = useRef<HTMLImageElement>(null)
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null)
  const [shown, setShown] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [centre, setCentre] = useState({ x: 0.5, y: 0.5 })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const el = img.current
    if (!el) return
    const ro = new ResizeObserver(() => el.naturalWidth && setShown(el.clientWidth / el.naturalWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const rect = natural ? cropToScreen(natural, stage, zoom, centre.x, centre.y) : null

  async function save() {
    if (!rect) return
    setBusy(true)
    setError('')
    try {
      const m = await window.zamar.media.crop(media.id, rect)
      if (m) onSaved(m)
    } catch (e) {
      setError((e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('crop.title')}>
      <div className="modal" style={{ width: 'min(1000px, 100%)' }}>
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('crop.title')}</h1>
          <button className="btn primary" disabled={!rect || busy} onClick={() => void save()}>
            {t('crop.save')}
          </button>
        </div>
        <div className="hint">{t('crop.hint')}</div>
        <div className="cropbox">
          <img
            ref={img}
            src={mediaUrl(media.file)}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const el = e.currentTarget
              setNatural({ width: el.naturalWidth, height: el.naturalHeight })
              setShown(el.clientWidth / el.naturalWidth)
            }}
          />
          {rect && natural ? (
            <div
              className="cropframe"
              style={{ left: rect.x * shown, top: rect.y * shown, width: rect.width * shown, height: rect.height * shown }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { px: e.clientX, py: e.clientY, cx: centre.x, cy: centre.y }
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (!d) return
                const w = natural.width * shown
                const h = natural.height * shown
                // Keep the centre where the frame can still fit.
                const halfW = rect.width / natural.width / 2
                const halfH = rect.height / natural.height / 2
                setCentre({
                  x: Math.min(1 - halfW, Math.max(halfW, d.cx + (e.clientX - d.px) / w)),
                  y: Math.min(1 - halfH, Math.max(halfH, d.cy + (e.clientY - d.py) / h))
                })
              }}
              onPointerUp={() => (drag.current = null)}
            />
          ) : null}
        </div>
        <label className="field" style={{ maxWidth: 360 }}>
          {t('crop.zoom')}
          <input type="range" min={1} max={4} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ accentColor: 'var(--live)' }} />
        </label>
        {error ? <div className="error">{error}</div> : null}
      </div>
    </div>
  )
}
