import type { LiveState, Theme } from '../../shared/types'
import { SlideView } from '../common/SlideView'

interface Props {
  live: LiveState
  theme: Theme
  stage: { width: number; height: number }
}

export function LivePanel({ live, theme, stage }: Props) {
  const slide = live.item?.slides[live.index]
  const next = live.item?.slides[live.index + 1]
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const nextText = next ? (next.content.kind === 'song' ? next.content.text.split('\n')[0] : next.content.reference) : null
  return (
    <section>
      <h2 className="h2 live">On the projector now</h2>
      <div className="liveframe">
        <SlideView slide={slide?.content ?? null} theme={theme} backgroundUrl={bg} black={live.black} clear={live.clear} stage={stage} fit />
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {next ? `Next: ${next.label}: ${nextText}` : live.item ? 'Last slide of this item' : 'Nothing is showing'}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn big" disabled={!live.item || live.index === 0} onClick={() => void window.zamar.live.step(-1)}>
          ◀ Previous
        </button>
        <button className="btn big primary" disabled={!next} onClick={() => void window.zamar.live.step(1)}>
          Next ▶
        </button>
      </div>
    </section>
  )
}
