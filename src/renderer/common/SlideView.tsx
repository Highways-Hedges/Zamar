import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { LogoFrame, SlideContent, Theme } from '../../shared/types'
import { logoBox, logoShows, type LogoBox } from '../../shared/logo'
import { superscript } from '../../shared/bible'
import { mediaUrl } from '../../shared/media'
import { NO_TRANSITIONS, type TransitionSettings, type WordEffectSpec } from '../../shared/transitions'
import { TransitionLayer } from './TransitionLayer'
import { useWordEffect } from './useWordEffect'
import { cleanOutline, outlineShadow, WHITE_LOGO_FILTER } from '../../shared/v1a'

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
  /** How slides change. Left out = they swap at once (thumbnails). */
  transitions?: TransitionSettings
  /** Lines shown so far when lines wait for a press of Next. Left out = all of them. */
  build?: number
  /** Extra darkening of the background that keeps the words readable (0 to 80). */
  guardDim?: number
  /**
   * 'full' is the big screen. 'lower' is the livestream caption: words only, in the
   * bottom third, over whatever the camera shows.
   */
  layout?: 'full' | 'lower'
  /** No background at all: only words (and the logo) are drawn, the rest is see-through or one flat colour. */
  bare?: string | null
  /** A dark band behind the words, for captions over a busy picture. */
  band?: boolean
  /** Told when a transition could not keep up on this computer. */
  onStutter?: () => void
  /**
   * Joined screens: where the words (and the corner logo) are laid out, inside a stage
   * that is the whole wide picture. Several areas = the same words in each.
   * Left out = the whole stage, as on a single screen.
   */
  wordsBoxes?: { x: number; y: number; width: number; height: number }[]
  /** Version 2: a live camera behind the words, in place of the background picture (big screen only). */
  camera?: { stream: MediaStream; dim: number } | null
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

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }

/**
 * A slide is three layers, so each can change in its own way:
 * the background (or a full-screen picture or video), the words, and the logo.
 */
function FixedSlide({
  slide,
  theme,
  backgroundUrl,
  black,
  clear,
  logo,
  logoScreen,
  stage,
  displayWidth,
  media = 'still',
  paused = false,
  restart = 0,
  transitions,
  build,
  guardDim = 0,
  layout = 'full',
  bare = null,
  band = false,
  onStutter,
  wordsBoxes,
  camera = null
}: Props) {
  const scale = displayWidth ? displayWidth / stage.width : 1
  const unit = stage.height / 1080
  const tr = transitions ?? NO_TRANSITIONS
  const animate = !!transitions
  const isBare = bare !== null
  const outer: CSSProperties = {
    width: stage.width * scale,
    height: stage.height * scale,
    overflow: 'hidden',
    position: 'relative',
    background: isBare ? bare : '#000'
  }
  const inner: CSSProperties = {
    width: stage.width,
    height: stage.height,
    transform: scale === 1 ? undefined : `scale(${scale})`,
    transformOrigin: 'top left',
    position: 'absolute',
    inset: 0,
    fontFamily: theme.fontFamily,
    color: theme.color,
    textShadow:
      [
        // An outline round the letters (a saved look's setting), drawn under the soft shadow.
        outlineShadow(cleanOutline(theme.outline) * unit, theme.outlineColor || '#000000'),
        theme.shadow || isBare ? `0 ${3 * unit}px ${12 * unit}px rgba(0,0,0,0.85), 0 0 ${2 * unit}px rgba(0,0,0,0.6)` : ''
      ]
        .filter(Boolean)
        .join(', ') || 'none'
  }
  const logoFilter = theme.logoWhite ? WHITE_LOGO_FILTER : undefined
  const blank = !!black
  const logoOnly = !blank && !!logoScreen && !!logo
  const showing = slide && !clear && !blank && !logoOnly ? slide : null
  const areas = wordsBoxes?.length ? wordsBoxes : null
  const fullScreen = !isBare && showing && (showing.kind === 'image' || showing.kind === 'video') ? showing : null
  const dim = Math.max(0, Math.min(80, Math.max(theme.backgroundDim ?? 0, guardDim)))
  const hasBackgroundPicture = !!theme.backgroundVideo || !!backgroundUrl

  // ---- background layer
  let backKey: string
  let back: ReactNode
  if (isBare) {
    backKey = 'bare'
    back = null
  } else if (blank) {
    backKey = 'black'
    back = <div style={{ ...FILL, background: '#000' }} />
  } else if (logoOnly) {
    backKey = 'logo'
    back = (
      <div style={{ ...FILL, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
        <img src={logo!.url} alt="" draggable={false} style={{ maxHeight: '45%', maxWidth: '60%', minHeight: '25%', objectFit: 'contain', filter: logoFilter }} />
      </div>
    )
  } else if (fullScreen) {
    backKey = `media|${fullScreen.kind}|${fullScreen.file}`
    back = (
      <div style={{ ...FILL, background: '#000' }}>
        {fullScreen.kind === 'image' ? (
          <img src={mediaUrl(fullScreen.file)} alt="" draggable={false} style={{ ...FILL, objectFit: 'contain' }} />
        ) : (
          <MediaPlayer
            kind="video"
            src={mediaUrl(fullScreen.file)}
            loop={fullScreen.loop}
            muted={media !== 'play' || !fullScreen.sound}
            mode={media}
            paused={paused}
            restart={restart}
            style={{ ...FILL, objectFit: 'contain' }}
          />
        )}
        {fullScreen.dim ? <div style={{ ...FILL, background: `rgba(0,0,0,${Math.min(80, fullScreen.dim) / 100})` }} /> : null}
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
    )
  } else if (camera) {
    // The camera stands in for the background picture; the darkening keeps the words readable.
    const camDim = Math.max(dim, camera.dim)
    backKey = 'camera'
    back = (
      <div style={{ ...FILL, background: theme.background }}>
        <CameraVideo stream={camera.stream} />
        {camDim ? <div style={{ ...FILL, background: `rgba(0,0,0,${camDim / 100})`, transition: animate ? 'background 400ms' : undefined }} /> : null}
      </div>
    )
  } else {
    backKey = `theme|${theme.background}|${backgroundUrl ?? ''}|${theme.backgroundVideo ?? ''}`
    back = (
      <div
        style={{
          ...FILL,
          background: theme.background,
          backgroundImage: backgroundUrl && !theme.backgroundVideo ? `url("${backgroundUrl}")` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      >
        {theme.backgroundVideo ? (
          <MediaPlayer kind="video" src={mediaUrl(theme.backgroundVideo)} loop muted mode={media} paused={false} restart={0} style={{ ...FILL, objectFit: 'cover' }} />
        ) : null}
        {dim && hasBackgroundPicture ? <div style={{ ...FILL, background: `rgba(0,0,0,${dim / 100})`, transition: animate ? 'background 400ms' : undefined }} /> : null}
      </div>
    )
  }

  // ---- words layer (and the corner logo), once per words area
  const words = showing && (showing.kind === 'song' || showing.kind === 'bible') ? showing : null
  const effectOn = animate && !!words && tr.effect.id !== 'none'
  const wordsLayer = (area: { width: number; height: number }) => {
    const aUnit = area.height / 1080
    const box = logo && !blank && !logoOnly && logoShows(logo.settings, showing ? showing.kind : 'empty') ? logoBox(logo.settings, area) : null
    // Keeps words (and a bottom logo) clear of the bottom of the screen, where heads get in the way.
    const safe = layout === 'full' ? (area.height * Math.max(0, Math.min(25, theme.safeBottom ?? 0))) / 100 : 0
    let wordsKey = ''
    let front: ReactNode = null
    if (words) {
      wordsKey = JSON.stringify(words)
      front = (
        <SlideBody
          slide={words}
          theme={theme}
          unit={aUnit}
          stage={area}
          reserveTop={box?.reserveTop ?? 0}
          reserveBottom={(box?.reserveBottom ?? 0) + safe}
          lift={safe}
          logoCentred={box?.horizontal === 'center'}
          layout={layout}
          band={band}
          effect={effectOn ? tr.effect : null}
          build={build}
        />
      )
    } else if (showing && showing.kind === 'audio' && media !== 'play' && !isBare) {
      wordsKey = `audio|${showing.title}`
      front = <SoundBadge title={showing.title} unit={aUnit} />
    }
    return (
      <>
        <TransitionLayer k={wordsKey} spec={tr.words} animate={animate} stage={area} seeThrough outOnly={effectOn} onStutter={onStutter}>
          {front}
        </TransitionLayer>
        {logo && box ? <CornerLogo url={logo.url} box={box} lift={safe} filter={logoFilter} /> : null}
      </>
    )
  }

  return (
    <div style={outer} aria-hidden={displayWidth ? true : undefined}>
      {/* Sound keeps playing under a blank or logo screen; it stops when something else is shown. */}
      {slide?.kind === 'audio' && media === 'play' ? <MediaPlayer kind="audio" src={mediaUrl(slide.file)} loop={false} muted={false} mode="play" paused={paused} restart={restart} /> : null}
      <div style={inner}>
        <TransitionLayer k={backKey} spec={tr.background} animate={animate} stage={stage} onStutter={onStutter}>
          {back}
        </TransitionLayer>
        {areas
          ? areas.map((a, i) => (
              <div key={i} style={{ position: 'absolute', left: a.x, top: a.y, width: a.width, height: a.height }}>
                {wordsLayer(a)}
              </div>
            ))
          : wordsLayer(stage)}
      </div>
    </div>
  )
}

/** A live camera picture, filling the screen, without sound. */
function CameraVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = stream
    void v.play().catch(() => undefined)
  }, [stream])
  return <video ref={ref} muted autoPlay playsInline style={{ ...FILL, objectFit: 'cover' }} />
}

function CornerLogo({ url, box, lift, filter }: { url: string; box: LogoBox; lift: number; filter?: string }) {
  const style: CSSProperties = {
    filter,
    position: 'absolute',
    zIndex: 5,
    height: box.height,
    maxWidth: box.maxWidth,
    objectFit: 'contain',
    opacity: box.opacity,
    [box.vertical]: box.marginY + (box.vertical === 'bottom' ? lift : 0),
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
  lift,
  logoCentred,
  layout,
  band,
  effect,
  build
}: {
  slide: WordsSlide
  theme: Theme
  unit: number
  stage: { width: number; height: number }
  reserveTop: number
  reserveBottom: number
  /** How far the footer moves up to stay out of the safe bottom margin. */
  lift: number
  logoCentred: boolean
  layout: 'full' | 'lower'
  band: boolean
  /** The word effect to bring the words in with, or null for none. */
  effect: WordEffectSpec | null
  build: number | undefined
}) {
  const slide = content
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const lower = layout === 'lower'
  const max = theme.maxFontSize * unit * (slide.kind === 'bible' ? 0.8 : 1) * (lower ? 0.6 : 1)
  const [size, setSize] = useState(max)
  const padX = stage.width * 0.06
  const padTop = stage.height * 0.07
  const footerH = 70 * unit
  // A song's small footer sits in the middle, so only a middle logo is in its way;
  // a Bible footer runs edge to edge, so any bottom logo is.
  const footerLift = slide.kind === 'bible' || logoCentred ? reserveBottom : lift
  const textTop = lower ? Math.max(stage.height * 0.66, reserveTop) : Math.max(padTop, reserveTop)
  const textBottom = lower ? Math.max(stage.height * 0.05, reserveBottom) : Math.max(padTop + footerH + footerLift, reserveBottom)
  const by = effect?.by ?? 'all'
  const key = JSON.stringify(slide) + max + theme.fontFamily + stage.width + stage.height + '/' + textTop + '/' + textBottom + by + band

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

  // After the fit, so measuring never sees words that are mid-flight.
  useWordEffect(text, effect, build, stage)

  const footer = slide.kind === 'song' && !lower ? slide.footer : undefined
  const verseNumber = (verse: number) => <span style={{ fontSize: '0.75em', opacity: 0.85 }}>{superscript(verse)} </span>
  /** Words as separate pieces, so each can arrive on its own. group = which piece a word belongs to. */
  const pieces = (line: string, group: (wordIndex: number) => number, lead?: ReactNode) =>
    line.split(/(\s+)/).map((w, i) =>
      /^\s*$/.test(w) ? (
        w
      ) : (
        <span key={i} data-u={group(i >> 1)} style={{ display: 'inline-block' }}>
          {i === 0 ? lead : null}
          {w}
        </span>
      )
    )
  let counter = 0
  let body: ReactNode
  if (slide.kind === 'song') {
    const lines = slide.text.split('\n')
    const main: ReactNode[] =
      by === 'all'
        ? lines.map((line, li) => (
            // data-line lets Smart move find the lines that stay on screen.
            <div key={li} data-line={line || undefined}>
              {line || '\u200b'}
            </div>
          ))
        : lines.map((line, li) =>
            by === 'line' ? (
              // A zero-width space keeps an empty line's height.
              <div key={li} data-u={li} data-line={line || undefined}>
                {line || '\u200b'}
              </div>
            ) : (
              <div key={li} data-line={line || undefined}>{line ? pieces(line, () => counter++) : '\u200b'}</div>
            )
          )
    // A second language: under each line when the lines pair up, otherwise all together underneath.
    const second = slide.second ? slide.second.split('\n') : null
    if (!second) body = main
    else {
      const quiet: CSSProperties = { fontSize: '0.72em', fontWeight: 500, opacity: 0.85 }
      // Each second-language line arrives with the line it translates.
      const arrive = (i: number, of: number) => (by === 'all' ? undefined : by === 'line' ? Math.min(lines.length - 1, Math.floor((i * lines.length) / of)) : Math.max(0, counter - 1))
      if (slide.secondLayout !== 'block' && second.length === lines.length) {
        body = main.map((m, i) => (
          <Fragment key={i}>
            {m}
            <div data-u={arrive(i, second.length)} style={{ ...quiet, marginBottom: i < lines.length - 1 ? '0.25em' : 0 }}>
              {second[i] || '\u200b'}
            </div>
          </Fragment>
        ))
      } else {
        body = (
          <>
            {main}
            <div style={{ ...quiet, marginTop: '0.6em', paddingTop: '0.5em', borderTop: `${Math.max(1, 2 * unit)}px solid currentColor` }}>
              {second.map((l, i) => (
                <div key={i} data-u={arrive(i, second.length)}>
                  {l || '\u200b'}
                </div>
              ))}
            </div>
          </>
        )
      }
    }
  } else {
    body = slide.chunks.map((c, i) => {
      const lead = theme.showVerseNumbers && !c.continued ? verseNumber(c.verse) : null
      return (
        <span key={i}>
          {by === 'all' ? (
            <>
              {lead}
              {c.text}
            </>
          ) : (
            pieces(c.text, () => (by === 'line' ? i : counter++), lead)
          )}
          {i < slide.chunks.length - 1 ? ' ' : ''}
        </span>
      )
    })
  }
  return (
    <>
      <div
        ref={box}
        style={{
          position: 'absolute',
          left: padX,
          right: padX,
          top: textTop,
          bottom: textBottom,
          display: 'flex',
          alignItems: lower ? 'flex-end' : 'center',
          justifyContent: theme.align === 'left' && !lower ? 'flex-start' : 'center'
        }}
      >
        <div
          ref={text}
          data-u={effect && by === 'all' ? 0 : undefined}
          style={{
            fontSize: size,
            lineHeight: 1.3,
            fontWeight: 600,
            textAlign: slide.kind === 'bible' && !lower ? 'left' : lower ? 'center' : theme.align,
            whiteSpace: 'pre-line',
            maxWidth: '100%',
            overflowWrap: 'break-word',
            ...(band ? { background: 'rgba(0,0,0,0.6)', padding: `${14 * unit}px ${32 * unit}px`, borderRadius: 14 * unit, boxSizing: 'border-box' } : null)
          }}
        >
          {body}
          {lower && slide.kind === 'bible' ? <div style={{ fontSize: '0.6em', fontWeight: 500, opacity: 0.9, marginTop: '0.3em' }}>{slide.reference}</div> : null}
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
      {lower ? null : slide.kind === 'bible' ? (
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
        <div data-line={footer} style={{ position: 'absolute', left: padX, right: padX, bottom: padTop * 0.45 + footerLift, textAlign: 'center', fontSize: 24 * unit, fontWeight: 500, opacity: 0.85 }}>
          {footer}
        </div>
      ) : null}
    </>
  )
}
