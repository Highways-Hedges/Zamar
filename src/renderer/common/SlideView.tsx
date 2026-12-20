import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { LogoFrame, SlideContent, Theme } from '../../shared/types'
import { logoBox, logoShows, type LogoBox } from '../../shared/logo'
import { superscript } from '../../shared/bible'
import { mediaUrl } from '../../shared/media'

/**
 * How videos and sound behave in this copy of the slide:
 * play = the projector (sound on), mirror = the operator's live copy (moving, silent),
 * still = thumbnails (a single frame, so a page of slides stays light).
 */
export type MediaMode = 'play' | 'mirror' | 'still'

interface Props {
  slide: SlideContent | null
  theme: Theme
  backgroundUrl: string | null
  black?: boolean
  clear?: boolean
  /** The church logo, if one was added. */
  logo?: LogoFrame | null
  /** Show the logo alone, full screen. */
  logoScreen?: boolean
  /** Size the slide is laid out at (the projector's real size). */
  stage: { width: number; height: number }
  /** Width to draw it at; the layout is scaled down, so previews match the projector exactly. */
  displayWidth?: number
  /** Fill the width of the parent element instead of a fixed width. */
  fit?: boolean
  media?: MediaMode
  /** A video or sound on screen is paused. */
  paused?: boolean
  /** Changes each time a video or sound should start again from the beginning. */
  restart?: number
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

function FixedSlide({ slide, theme, backgroundUrl, black, clear, logo, logoScreen, stage, displayWidth, media = 'still', paused = false, restart = 0 }: Props) {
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
    backgroundImage: backgroundUrl && !theme.backgroundVideo ? `url("${backgroundUrl}")` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    fontFamily: theme.fontFamily,
    color: theme.color,
    textShadow: theme.shadow ? `0 ${3 * unit}px ${12 * unit}px rgba(0,0,0,0.85), 0 0 ${2 * unit}px rgba(0,0,0,0.6)` : 'none'
  }
  const showing = slide && !clear ? slide : null
  const box = logo && logoShows(logo.settings, showing ? showing.kind : 'empty') ? logoBox(logo.settings, stage) : null
  const scaled: CSSProperties = { width: stage.width, height: stage.height, transform: inner.transform, transformOrigin: 'top left', position: 'absolute', inset: 0 }
  const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
  const fullScreen = showing && (showing.kind === 'image' || showing.kind === 'video') ? showing : null
  const bgDim = Math.max(0, Math.min(80, theme.backgroundDim ?? 0))
  const hasBackgroundPicture = !!theme.backgroundVideo || !!backgroundUrl
  return (
    <div style={outer} aria-hidden={displayWidth ? true : undefined}>
      {/* Sound keeps playing under a blank or logo screen; it stops when something else is shown. */}
      {slide?.kind === 'audio' && media === 'play' ? <MediaPlayer kind="audio" src={mediaUrl(slide.file)} loop={false} muted={false} mode="play" paused={paused} restart={restart} /> : null}
      {black ? null : logoScreen && logo ? (
        <div style={{ ...scaled, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
          <img src={logo.url} alt="" draggable={false} style={{ maxHeight: '45%', maxWidth: '60%', minHeight: '25%', objectFit: 'contain' }} />
        </div>
      ) : (
        <div style={inner}>
          {theme.backgroundVideo && !fullScreen ? (
            <MediaPlayer kind="video" src={mediaUrl(theme.backgroundVideo)} loop muted mode={media} paused={false} restart={0} style={{ ...fill, objectFit: 'cover' }} />
          ) : null}
          {bgDim && hasBackgroundPicture && !fullScreen ? <div style={{ ...fill, background: `rgba(0,0,0,${bgDim / 100})` }} /> : null}
          {fullScreen ? (
            <div style={{ ...fill, background: '#000' }}>
              {fullScreen.kind === 'image' ? (
                <img src={mediaUrl(fullScreen.file)} alt="" draggable={false} style={{ ...fill, objectFit: 'contain' }} />
              ) : (
                <MediaPlayer
                  kind="video"
                  src={mediaUrl(fullScreen.file)}
                  loop={fullScreen.loop}
                  muted={media !== 'play' || !fullScreen.sound}
                  mode={media}
                  paused={paused}
                  restart={restart}
                  style={{ ...fill, objectFit: 'contain' }}
                />
              )}
              {fullScreen.dim ? <div style={{ ...fill, background: `rgba(0,0,0,${Math.min(80, fullScreen.dim) / 100})` }} /> : null}
              {fullScreen.credit ? (
                <div
                  style={{
                    position: 'absolute',
                    left: stage.width * 0.02,
                    bottom: stage.height * 0.015,
                    maxWidth: '60%',
                    fontSize: 20 * unit,
                    color: '#fff',
                    opacity: 0.8,
                    textShadow: `0 ${unit}px ${4 * unit}px rgba(0,0,0,0.9)`
                  }}
                >
                  {fullScreen.credit}
                </div>
              ) : null}
            </div>
          ) : showing && showing.kind === 'audio' ? (
            media === 'play' ? null : <SoundBadge title={showing.title} unit={unit} />
          ) : showing && (showing.kind === 'song' || showing.kind === 'bible') ? <SlideBody slide={showing} theme={theme} unit={unit} stage={stage} reserveTop={box?.reserveTop ?? 0} reserveBottom={box?.reserveBottom ?? 0} logoCentred={box?.horizontal === 'center'} /> : null}
          {logo && box ? <CornerLogo url={logo.url} box={box} /> : null}
        </div>
      )}
    </div>
  )
}

function CornerLogo({ url, box }: { url: string; box: LogoBox }) {
  const style: CSSProperties = {
    position: 'absolute',
    height: box.height,
    maxWidth: box.maxWidth,
    objectFit: 'contain',
    opacity: box.opacity,
    [box.vertical]: box.marginY,
    ...(box.horizontal === 'center' ? { left: '50%', transform: 'translateX(-50%)' } : { [box.horizontal]: box.marginX })
  }
  return <img src={url} alt="" draggable={false} style={style} />
}

type WordsSlide = Extract<SlideContent, { kind: 'song' | 'bible' }>

function MediaPlayer({
  kind,
  src,
  loop,
  muted,
  mode,
  paused,
  restart,
  style
}: {
  kind: 'video' | 'audio'
  src: string
  loop: boolean
  muted: boolean
  mode: MediaMode
  paused: boolean
  restart: number
  style?: CSSProperties
}) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  // Start again from the beginning when asked (or when a new file is shown).
  useEffect(() => {
    const el = ref.current
    if (!el || mode === 'still') return
    el.currentTime = 0
    if (!paused) void el.play().catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restart, src, mode])
  useEffect(() => {
    const el = ref.current
    if (!el || mode === 'still') return
    if (paused) el.pause()
    else void el.play().catch(() => undefined)
  }, [paused, mode])
  useEffect(() => {
    if (ref.current) ref.current.muted = muted
  }, [muted])
  if (kind === 'audio') return <audio ref={ref} src={src} loop={loop} autoPlay={!paused} />
  return (
    <video
      ref={ref}
      // A thumbnail shows one frame from just after the start.
      src={mode === 'still' ? `${src}#t=0.5` : src}
      loop={loop}
      muted={muted}
      autoPlay={mode !== 'still' && !paused}
      playsInline
      preload={mode === 'still' ? 'metadata' : 'auto'}
      disablePictureInPicture
      style={style}
    />
  )
}

/** What the operator sees for a sound: the big screen itself shows only the background. */
function SoundBadge({ title, unit }: { title: string; unit: number }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ fontSize: 64 * unit, fontWeight: 600, opacity: 0.85, maxWidth: '80%', textAlign: 'center', overflowWrap: 'break-word' }}>♪ {title}</div>
    </div>
  )
}

function SlideBody({
  slide: content,
  theme,
  unit,
  stage,
  reserveTop,
  reserveBottom,
  logoCentred
}: {
  slide: WordsSlide
  theme: Theme
  unit: number
  stage: { width: number; height: number }
  reserveTop: number
  reserveBottom: number
  logoCentred: boolean
}) {
  const slide = content
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const max = theme.maxFontSize * unit * (slide.kind === 'bible' ? 0.8 : 1)
  const [size, setSize] = useState(max)
  const padX = stage.width * 0.06
  const padTop = stage.height * 0.07
  const footerH = 70 * unit
  // A song's small footer sits in the middle, so only a middle logo is in its way;
  // a Bible footer runs edge to edge, so any bottom logo is.
  const footerLift = slide.kind === 'bible' || logoCentred ? reserveBottom : 0
  const textBottom = Math.max(padTop + footerH + footerLift, reserveBottom)
  const key = JSON.stringify(slide) + max + theme.fontFamily + stage.width + stage.height + '/' + reserveTop + '/' + textBottom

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
          top: Math.max(padTop, reserveTop),
          bottom: textBottom,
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
          {/* Two Bibles together: the second one under the first, a little quieter. */}
          {slide.kind === 'bible' && slide.parallel ? (
            <div style={{ marginTop: '0.7em', paddingTop: '0.6em', borderTop: `${Math.max(1, 2 * unit)}px solid currentColor`, opacity: 0.88, fontWeight: 500 }}>
              {slide.parallel.chunks.map((c, i) => (
                <span key={i}>
                  {theme.showVerseNumbers ? <span style={{ fontSize: '0.75em', opacity: 0.85 }}>{superscript(c.verse)} </span> : null}
                  {c.text}
                  {i < slide.parallel!.chunks.length - 1 ? ' ' : ''}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {slide.kind === 'bible' ? (
        <div
          style={{
            position: 'absolute',
            left: padX,
            right: padX,
            bottom: padTop * 0.6 + footerLift,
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
        <div style={{ position: 'absolute', left: padX, right: padX, bottom: padTop * 0.45 + footerLift, textAlign: 'center', fontSize: 24 * unit, fontWeight: 500, opacity: 0.85 }}>
          {footer}
        </div>
      ) : null}
    </>
  )
}
