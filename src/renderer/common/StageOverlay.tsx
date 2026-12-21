import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { clockText, type OverlayState } from '../../shared/safety'
import { withScriptFonts } from '../../shared/scripts'
import { mediaUrl, mediaKindOf } from '../../shared/media'

interface Props {
  overlay: OverlayState | null | undefined
  /** The size slides are laid out at (the big screen's real size). */
  stage: { width: number; height: number }
  /** Nothing is drawn over a blank screen. */
  hidden?: boolean
}

/**
 * The countdown and the message, drawn over a slide. It fills its parent
 * (which must be positioned) and scales with it, so the small copy the
 * operator sees matches the big screen.
 */
export function StageOverlay({ overlay, stage, hidden }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const countdown = overlay?.countdown ?? null
  const banner = overlay?.banner ?? null

  useLayoutEffect(() => {
    const el = holder.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!countdown) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [countdown])

  const show = !hidden && (countdown || banner)
  const scale = width / stage.width
  const unit = stage.height / 1080
  const font = withScriptFonts('"Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif')
  const inner: CSSProperties = { position: 'absolute', left: 0, top: 0, width: stage.width, height: stage.height, transform: `scale(${scale})`, transformOrigin: 'top left', fontFamily: font, color: '#fff' }
  const time = countdown ? clockText(countdown.endsAt - now) : ''
  const shade = countdown?.background ? `0 ${3 * unit}px ${14 * unit}px rgba(0,0,0,0.75)` : undefined
  return (
    <div ref={holder} style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden="true">
      {show && width > 0 ? (
        <div style={inner}>
          {countdown && countdown.place === 'full' ? (
            <div style={{ position: 'absolute', inset: 0, background: '#070B14', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 * unit }}>
              {countdown.background ? <CountdownBackground file={countdown.background} /> : null}
              {countdown.label ? <div style={{ position: 'relative', fontSize: 64 * unit, fontWeight: 500, opacity: 0.85, maxWidth: '85%', textAlign: 'center', textShadow: shade }}>{countdown.label}</div> : null}
              <div style={{ position: 'relative', fontSize: 300 * unit, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums', letterSpacing: -4 * unit, textShadow: shade }}>{time}</div>
            </div>
          ) : null}
          {countdown && countdown.place === 'corner' ? (
            <div
              style={{
                position: 'absolute',
                top: 28 * unit,
                right: 36 * unit,
                padding: `${10 * unit}px ${24 * unit}px`,
                borderRadius: 14 * unit,
                background: 'rgba(7,11,20,0.78)',
                display: 'flex',
                alignItems: 'baseline',
                gap: 16 * unit
              }}
            >
              {countdown.label ? <span style={{ fontSize: 30 * unit, opacity: 0.85 }}>{countdown.label}</span> : null}
              <span style={{ fontSize: 60 * unit, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{time}</span>
            </div>
          ) : null}
          {banner ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                [banner.place === 'top' ? 'top' : 'bottom']: 0,
                padding: `${22 * unit}px ${60 * unit}px`,
                background: '#F2A33A',
                color: '#14100A',
                fontSize: 50 * unit,
                fontWeight: 700,
                lineHeight: 1.25,
                textAlign: 'center',
                overflowWrap: 'break-word',
                boxShadow: `0 0 ${24 * unit}px rgba(0,0,0,0.5)`
              }}
            >
              {banner.text}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** A starter countdown's picture or moving background, darkened a little so the numbers stand out. */
function CountdownBackground({ file }: { file: string }) {
  const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }
  return (
    <>
      {mediaKindOf(file) === 'video' ? <video src={mediaUrl(file)} autoPlay loop muted playsInline style={fill} /> : <img src={mediaUrl(file)} alt="" style={fill} />}
      <div style={{ ...fill, background: 'rgba(0,0,0,0.3)' }} />
    </>
  )
}
