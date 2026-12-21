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
import { CameraButton } from './v2/CameraButton'

interface Props {
  live: LiveState
  theme: Theme
  stage: { width: number; height: number }
}

export function LivePanel({ live, theme, stage }: Props) {
  const { t, logoFrame } = useUi()
  const overlay = useOverlay()
  const slide = live.item?.slides[live.index]
  const next = live.item?.slides[live.index + 1]
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const nextText = next ? (next.content.kind === 'song' ? next.content.text.split('\n')[0] : next.content.kind === 'bible' ? next.content.reference : next.content.kind === 'image' ? t('livepanel.picture') : '') : null
  const [chosen] = useTransitions()
  const slow = useSlow()
  const contrast = useContrast()
  const transitions = slow && chosen.fallback ? fallbackTransitions(chosen) : chosen
  const lines = buildSteps(slide?.content, transitions.effect)
  const waiting = !!lines && live.build !== undefined && live.build < lines
  const playing = slide && (slide.content.kind === 'video' || slide.content.kind === 'audio') ? slide.content : null
  return (
    <section>
      <h2 className="h2 live">{t('livepanel.title')}</h2>
      <div className="liveframe" style={{ position: 'relative' }}>
        <SlideView slide={slide?.content ?? null} theme={theme} backgroundUrl={bg} black={live.black} clear={live.clear} logo={logoFrame} logoScreen={live.logo} stage={stage} fit media="mirror" paused={live.paused} restart={live.restart} transitions={transitions} build={live.build} guardDim={contrast.guardDim} />
        {/* Countdown and message, as the room sees them. */}
        <StageOverlay overlay={overlay} stage={stage} hidden={live.black} />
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
        <div className="hint" style={{ marginTop: 8, color: '#F7C77A' }}>
          {t('trs.buildHint', { n: live.build ?? 1, total: lines })}
        </div>
      ) : null}
      {slow && chosen.fallback ? (
        <div className="hint" role="status" style={{ marginTop: 8, color: '#F7C77A' }}>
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
