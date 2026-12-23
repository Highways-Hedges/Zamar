import type { LiveState, Theme } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import { useUi } from './ui'
import { StageOverlay } from '../common/StageOverlay'
import { LiveExtras } from './safety/LiveExtras'
import { BackrowLive } from './v2/BackrowLive'
import { useOverlay } from './safety/store'
import { useContrast, useSlow, useTransitions } from './useExtras'
import { buildSteps } from '../../shared/transitions/units'
import { fallbackTransitions } from '../../shared/transitions'
import { transitionsFor } from '../../shared/next/edit-fx'
import type { SpanStatus } from '../../shared/later/span-tiles'
import { CameraButton } from './v2/CameraButton'
import { roomOverlay } from '../../shared/safety'
import { slideWithoutBackground, withoutBackground } from '../../shared/v1a'

interface Props {
  live: LiveState
  theme: Theme
  stage: { width: number; height: number }
  /** Joined screens: the preview shows the whole wide picture. */
  span?: SpanStatus
}

export function LivePanel({ live, theme: usual, stage: slideStage, span }: Props) {
  const wide = span?.joined ? span : null
  const stage = wide ? wide.canvas : slideStage
  const box = wide?.words[0]
  const { t, logoFrame } = useUi()
  const overlay = useOverlay()
  // The item's own saved look, without its picture when only the background is cleared.
  const own = live.item?.theme ?? usual
  const theme = live.noBackground ? withoutBackground(own) : own
  const slide = live.item?.slides[live.index]
  const content = slide ? (live.noBackground ? slideWithoutBackground(slide.content) : slide.content) : null
  const next = live.item?.slides[live.index + 1]
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const nextText = next ? (next.content.kind === 'song' ? next.content.text.split('\n')[0] : next.content.kind === 'bible' ? next.content.reference : next.content.kind === 'image' ? t('livepanel.picture') : '') : null
  const [chosen] = useTransitions()
  const slow = useSlow()
  const contrast = useContrast()
  // A slide with its own word effect plays that one.
  const mine = transitionsFor(chosen, slide?.content)
  const transitions = slow && mine.fallback ? fallbackTransitions(mine) : mine
  const lines = buildSteps(slide?.content, transitions.effect)
  const waiting = !!lines && live.build !== undefined && live.build < lines
  const playing = slide && (slide.content.kind === 'video' || slide.content.kind === 'audio') ? slide.content : null
  return (
    <section>
      <h2 className="h2 live">{live.rehearse ? t('rehearse.panelTitle') : t('livepanel.title')}</h2>
      <div className="liveframe" style={{ position: 'relative' }}>
        <SlideView slide={content} theme={theme} backgroundUrl={bg} black={live.black} clear={live.clear} logo={logoFrame} logoScreen={live.logo} stage={stage} fit media="mirror" paused={live.paused} restart={live.restart} transitions={transitions} build={live.build} guardDim={contrast.guardDim} wordsBoxes={wide?.words} />
        {/* Countdown and message, as the room sees them. */}
        {wide && box ? (
          <div style={{ position: 'absolute', left: `${(box.x / stage.width) * 100}%`, top: `${(box.y / stage.height) * 100}%`, width: `${(box.width / stage.width) * 100}%`, height: `${(box.height / stage.height) * 100}%` }}>
            <StageOverlay overlay={roomOverlay(overlay)} stage={box} hidden={live.black} />
          </div>
        ) : (
          <StageOverlay overlay={roomOverlay(overlay)} stage={stage} hidden={live.black} />
        )}
      </div>
      {playing ? (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => void window.zamar.live.setPaused(!live.paused)}>
            {live.paused ? t('livepanel.play') : t('livepanel.pause')}
          </button>
          <button className="btn" style={{ flex: 1 }} onClick={() => void window.zamar.live.restartMedia()}>
            {t('livepanel.restart')}
          </button>
        </div>
      ) : null}
      {waiting ? (
        <div className="hint" style={{ marginTop: 8, color: 'var(--chorus)' }}>
          {t('trs.buildHint', { n: live.build ?? 1, total: lines })}
        </div>
      ) : null}
      {slow && chosen.fallback ? (
        <div className="hint" role="status" style={{ marginTop: 8, color: 'var(--chorus)' }}>
          {t('trs.slowNote')}{' '}
          <button className="linkbtn" onClick={() => void window.zamar.transitions.retry()}>
            {t('trs.retry')}
          </button>
        </div>
      ) : null}
      <LiveExtras live={live} />
      {/* Version 2: back-row readability. */}
      <BackrowLive live={live} theme={theme} stage={stage} />
      {/* Version 2: the camera behind the words, once one was chosen in Settings. */}
      <CameraButton />
      <div className="hint" style={{ marginTop: 8 }}>
        {next ? t('livepanel.next', { label: next.label, text: nextText ?? '' }) : live.item ? t('livepanel.last') : t('livepanel.nothing')}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn big" disabled={!live.item || (live.index === 0 && !(lines && (live.build ?? 1) > 1))} onClick={() => void window.zamar.live.step(-1)}>
          {t('livepanel.prev')}
        </button>
        <button className="btn big primary" disabled={!next && !waiting} onClick={() => void window.zamar.live.step(1)}>
          {t('livepanel.nextBtn')}
        </button>
      </div>
    </section>
  )
}
