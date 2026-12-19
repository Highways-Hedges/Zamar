import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { SlideContent, Theme } from '../../shared/types'
import { superscript } from '../../shared/bible'

interface Props {
  slide: SlideContent | null
  theme: Theme
  backgroundUrl: string | null
  black?: boolean
  clear?: boolean
  /** Size the slide is laid out at (the projector's real size). */
  stage: { width: number; height: number }
  /** Width to draw it at; the layout is scaled down, so previews match the projector exactly. */
  displayWidth?: number
  /** Fill the width of the parent element instead of a fixed width. */
  fit?: boolean
}

/**
 * The one slide renderer used by thumbnails, the live preview and the projector,
 * so what the operator sees is exactly what the room sees.
 */
export function SlideView(props: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!props.fit || !holder.current) return
    const el = holder.current
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [props.fit])
  if (props.fit) {
    return (
      <div ref={holder} style={{ width: '100%' }}>
        {width > 0 ? <FixedSlide {...props} displayWidth={width} /> : <div style={{ aspectRatio: `${props.stage.width} / ${props.stage.height}` }} />}
      </div>
    )
  }
  return <FixedSlide {...props} />
}

function FixedSlide({ slide, theme, backgroundUrl, black, clear, stage, displayWidth }: Props) {
  const scale = displayWidth ? displayWidth / stage.width : 1
  const unit = stage.height / 1080
  const outer: CSSProperties = {
    width: stage.width * scale,
    height: stage.height * scale,
    overflow: 'hidden',
    position: 'relative',
    background: '#000'
  }
  const inner: CSSProperties = {
    width: stage.width,
    height: stage.height,
    transform: scale === 1 ? undefined : `scale(${scale})`,
    transformOrigin: 'top left',
    position: 'absolute',
    inset: 0,
    background: theme.background,
    backgroundImage: backgroundUrl ? `url("${backgroundUrl}")` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    fontFamily: theme.fontFamily,
    color: theme.color,
    textShadow: theme.shadow ? `0 ${3 * unit}px ${12 * unit}px rgba(0,0,0,0.85), 0 0 ${2 * unit}px rgba(0,0,0,0.6)` : 'none'
  }
  return (
    <div style={outer} aria-hidden={displayWidth ? true : undefined}>
      {black ? null : (
        <div style={inner}>{slide && !clear ? <SlideBody slide={slide} theme={theme} unit={unit} stage={stage} /> : null}</div>
      )}
    </div>
  )
}

function SlideBody({ slide, theme, unit, stage }: { slide: SlideContent; theme: Theme; unit: number; stage: { width: number; height: number } }) {
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const max = theme.maxFontSize * unit * (slide.kind === 'bible' ? 0.8 : 1)
  const [size, setSize] = useState(max)
  const padX = stage.width * 0.06
  const padTop = stage.height * 0.07
  const footerH = 70 * unit
  const key = JSON.stringify(slide) + max + theme.fontFamily + stage.width + stage.height

  // Shrink the text until it fits the box: a binary search on font size.
  useLayoutEffect(() => {
    const b = box.current
    const t = text.current
    if (!b || !t) return
    let lo = 14 * unit
    let hi = max
    t.style.fontSize = `${hi}px`
    if (t.scrollHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth) {
      setSize(hi)
      return
    }
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2
      t.style.fontSize = `${mid}px`
      if (t.scrollHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth) lo = mid
      else hi = mid
    }
    t.style.fontSize = `${lo}px`
    setSize(lo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const footer = slide.kind === 'song' ? slide.footer : undefined
  return (
    <>
      <div
        ref={box}
        style={{
          position: 'absolute',
          left: padX,
          right: padX,
          top: padTop,
          bottom: padTop + footerH,
          display: 'flex',
          alignItems: 'center',
          justifyContent: theme.align === 'left' ? 'flex-start' : 'center'
        }}
      >
        <div
          ref={text}
          style={{
            fontSize: size,
            lineHeight: 1.3,
            fontWeight: 600,
            textAlign: slide.kind === 'bible' ? 'left' : theme.align,
            whiteSpace: 'pre-line',
            maxWidth: '100%',
            overflowWrap: 'break-word'
          }}
        >
          {slide.kind === 'song'
            ? slide.text
            : slide.chunks.map((c, i) => (
                <span key={i}>
                  {theme.showVerseNumbers && !c.continued ? <span style={{ fontSize: '0.75em', opacity: 0.85 }}>{superscript(c.verse)} </span> : null}
                  {c.text}
                  {i < slide.chunks.length - 1 ? ' ' : ''}
                </span>
              ))}
        </div>
      </div>
      {slide.kind === 'bible' ? (
        <div
          style={{
            position: 'absolute',
            left: padX,
            right: padX,
            bottom: padTop * 0.6,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 24 * unit,
            fontSize: 38 * unit,
            fontWeight: 600
          }}
        >
          <span>{slide.reference}</span>
          <span style={{ fontSize: 24 * unit, fontWeight: 500, opacity: 0.85, textAlign: 'right' }}>{slide.footer}</span>
        </div>
      ) : footer ? (
        <div style={{ position: 'absolute', left: padX, right: padX, bottom: padTop * 0.45, textAlign: 'center', fontSize: 24 * unit, fontWeight: 500, opacity: 0.85 }}>
          {footer}
        </div>
      ) : null}
    </>
  )
}
