// The singers' screen: faces the people at the front. Big plain words of the
// slide on the big screen, the start of the next one, and the time.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { StageFrame } from '../../shared/types'
import { word } from '../../shared/words'
import { clockText, type OverlayState } from '../../shared/safety'
import { parseChordLine } from '../../shared/chords'
import { withScriptFonts } from '../../shared/scripts'
import '@fontsource-variable/inter'
import '../common/scriptFonts.css'

const AMBER = '#F2A33A'

function Clock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return <>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</>
}

/** Words with the band's chords above them, in amber. */
function ChordLines({ chords }: { chords: string }) {
  return (
    <>
      {chords.split('\n').map((line, i) => (
        <div key={i} style={{ marginBottom: '0.15em' }}>
          {parseChordLine(line).map((seg, k) => (
            <span key={k} style={{ display: 'inline-flex', flexDirection: 'column', verticalAlign: 'bottom' }}>
              <span style={{ color: AMBER, fontSize: '0.6em', fontWeight: 800, lineHeight: 1.1, minHeight: '1.1em', paddingRight: seg.chord && seg.text.trim().length < seg.chord.length ? '0.35em' : 0 }}>
                {seg.chord || '\u00a0'}
              </span>
              <span>{seg.text || '\u00a0'}</span>
            </span>
          ))}
        </div>
      ))}
    </>
  )
}

/** Text as large as fits its box. */
function Fit({ text, max, color, children }: { text: string; max: number; color: string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(max)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const onResize = () => setTick((t) => t + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useLayoutEffect(() => {
    const b = box.current
    const t = inner.current
    if (!b || !t) return
    const fit = () => {
      let lo = 12
      let hi = max
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2
        t.style.fontSize = `${mid}px`
        if (t.scrollHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth) lo = mid
        else hi = mid
      }
      return lo
    }
    // Keep each line on one line, as on the big screen, unless that makes the words too small to read.
    t.style.whiteSpace = 'pre'
    let best = fit()
    if (best < max * 0.5) {
      t.style.whiteSpace = 'pre-line'
      best = fit()
    }
    t.style.fontSize = `${best}px`
    setSize(best)
  }, [text, max, tick])
  return (
    <div ref={box} style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
      <div ref={inner} style={{ fontSize: size, lineHeight: 1.25, fontWeight: 600, color, width: '100%', overflowWrap: 'break-word' }}>
        {/* Each line finds its own direction, so Arabic and Hebrew lines read right to left. */}
        {children ?? text.split('\n').map((line, i) => (
          <div key={i} dir="auto">
            {line || '\u200b'}
          </div>
        ))}
      </div>
    </div>
  )
}

/** The talk timer, the countdown and the message from the person at the computer. */
function Notices({ overlay, u }: { overlay: OverlayState | undefined; u: number }) {
  const [now, setNow] = useState(() => Date.now())
  const ticking = !!overlay?.timer || !!overlay?.countdown
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [ticking])
  if (!overlay || (!overlay.timer && !overlay.countdown && !overlay.banner)) return null
  const left = overlay.timer ? overlay.timer.startedAt + overlay.timer.length - now : 0
  const chip = { fontSize: 40 * u, fontWeight: 700, padding: `${6 * u}px ${20 * u}px`, borderRadius: 10 * u, fontVariantNumeric: 'tabular-nums' } as const
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 * u, alignItems: 'center' }}>
      {overlay.timer ? (
        <div style={{ ...chip, background: left < 0 ? '#B3261E' : left < 120000 ? AMBER : '#1F2937', color: left < 0 ? '#fff' : left < 120000 ? '#101217' : '#fff' }}>
          {left >= 0 ? clockText(left) : `+${clockText(-left)}`}
        </div>
      ) : null}
      {overlay.countdown ? (
        <div style={{ ...chip, background: '#1F2937' }}>
          {overlay.countdown.label ? <span style={{ fontWeight: 500, opacity: 0.8 }}>{overlay.countdown.label} </span> : null}
          {clockText(overlay.countdown.endsAt - now)}
        </div>
      ) : null}
      {overlay.banner ? <div style={{ ...chip, flex: '1 1 40%', background: AMBER, color: '#101217', fontVariantNumeric: 'normal' }}>{overlay.banner.text}</div> : null}
    </div>
  )
}

function Stage() {
  const [f, setFrame] = useState<StageFrame | null>(null)
  const [h, setH] = useState(window.innerHeight)
  useEffect(() => {
    const off = window.zamarStage.onFrame(setFrame)
    window.zamarStage.ready()
    const onResize = () => setH(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => {
      off()
      window.removeEventListener('resize', onResize)
    }
  }, [])
  if (!f) return null
  const u = h / 1080
  const scale = f.settings.textSize / 100
  // The people on stage are not the operator: they always get the plain words.
  const t = (key: Parameters<typeof word>[1], vars?: Record<string, string>) => word('simple', key, vars)
  const hidden = f.hidden === 'black' ? t('stage.hiddenBlack') : f.hidden === 'logo' ? t('stage.hiddenLogo') : f.hidden === 'clear' ? t('stage.hiddenClear') : ''
  const current = f.current || (f.media ? `▶ ${f.media}` : '')
  return (
    <div style={{ height: '100%', boxSizing: 'border-box', padding: `${28 * u}px ${48 * u}px`, display: 'flex', flexDirection: 'column', gap: 16 * u, background: '#000', color: '#fff', fontFamily: withScriptFonts('"Inter Variable", Inter, "Segoe UI", sans-serif') }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 * u, fontSize: 34 * u, color: '#A9B0BD' }}>
        <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {f.title}
          {f.label ? <span style={{ color: AMBER, fontWeight: 700 }}> · {f.label}</span> : null}
        </span>
        {f.key ? <span style={{ color: '#101217', background: AMBER, fontWeight: 800, padding: `${2 * u}px ${14 * u}px`, borderRadius: 8 * u }}>{t('stage2.key', { key: f.key })}</span> : null}
        {f.total ? (
          <span>
            {f.index} / {f.total}
          </span>
        ) : null}
        {f.settings.showClock ? (
          <span style={{ color: '#fff', fontWeight: 700, fontSize: 44 * u }}>
            <Clock />
          </span>
        ) : null}
      </div>
      <Notices overlay={f.overlay} u={u} />
      {hidden ? <div style={{ fontSize: 30 * u, fontWeight: 700, color: '#101217', background: AMBER, padding: `${8 * u}px ${18 * u}px`, borderRadius: 8 * u, alignSelf: 'flex-start' }}>{hidden}</div> : null}
      <div style={{ flex: 3, minHeight: 0, display: 'flex', opacity: hidden ? 0.55 : 1 }}>
        {current ? (
          <Fit text={f.chords ?? current} max={(f.chords ? 84 : 96) * u * scale} color="#fff">
            {f.chords ? <ChordLines chords={f.chords} /> : undefined}
          </Fit>
        ) : (
          <div style={{ fontSize: 40 * u, color: '#6C7482', alignSelf: 'center' }}>{t('stage.nothing')}</div>
        )}
      </div>
      {current && f.second ? (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', opacity: hidden ? 0.55 : 1 }}>
          <Fit text={f.second} max={56 * u * scale} color="#C9CED8" />
        </div>
      ) : null}
      {f.settings.showNext ? (
        <div style={{ flex: 1.3, minHeight: 0, display: 'flex', flexDirection: 'column', borderTop: `${2 * u}px solid #333A48`, paddingTop: 12 * u }}>
          <div style={{ fontSize: 26 * u, fontWeight: 700, color: AMBER, letterSpacing: 1 }}>
            {f.next || f.nextLabel ? `${t('stage.next')}${f.nextLabel ? ' · ' + f.nextLabel : ''}` : f.total ? t('stage.last') : ''}
          </div>
          {f.next ? (
            <Fit text={f.nextChords ?? f.next} max={56 * u * scale} color="#C9CED8">
              {f.nextChords ? <ChordLines chords={f.nextChords} /> : undefined}
            </Fit>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Stage />)
