import type { LiveState, Theme } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import type { Selected } from './App'

interface Props {
  selected: Selected | null
  theme: Theme
  stage: { width: number; height: number }
  live: LiveState
  onGoLive(index: number): void
  onEdit(songId: number): void
  onAddToService(): void
}

function sameRef(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function ItemView({ selected, theme, stage, live, onGoLive, onEdit, onAddToService }: Props) {
  if (!selected) {
    return (
      <div className="empty">
        <div style={{ fontSize: 18, color: '#E7E9EE', fontWeight: 600 }}>Pick a song or a Bible passage</div>
        <div>Its slides appear here. Click a slide to put it on the projector.</div>
      </div>
    )
  }
  const { item } = selected
  const isLiveItem = !!live.item && sameRef(live.item.ref, item.ref)
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const order = item.slides.reduce<string[]>((acc, s) => {
    const code = s.label.split(' ')[0]
    if (item.ref.kind === 'song' && acc[acc.length - 1] !== code) acc.push(code)
    return acc
  }, [])

  return (
    <>
      <div className="itemhead">
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div className="itemtitle">{item.title}</div>
          <div className="hint">{item.subtitle || '\u00a0'}</div>
        </div>
        {item.ref.kind === 'song' ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12, color: '#A9B0BD' }}>
              Order
              {order.map((c, i) => (
                <span key={i} className={`chip ${c.startsWith('C') ? 'c' : ''}`}>
                  {c}
                </span>
              ))}
            </div>
            <button className="btn" onClick={() => item.ref.kind === 'song' && onEdit(item.ref.songId)}>
              Edit song
            </button>
          </>
        ) : null}
        <button className="btn" onClick={onAddToService}>
          + Add to service
        </button>
      </div>
      <div className="hint">Click a slide to show it on the projector. Arrow keys or space move to the next slide.</div>
      <div className="grid">
        {item.slides.map((s, i) => {
          const isLive = isLiveItem && live.index === i
          return (
            <button key={i} className={`tile ${isLive ? 'live' : ''}`} onClick={() => onGoLive(i)} aria-label={`Show slide ${i + 1}, ${s.label}, live`}>
              <div style={{ borderRadius: 5, overflow: 'hidden', lineHeight: 0 }}>
                <SlideView slide={s.content} theme={theme} backgroundUrl={bg} stage={stage} fit />
              </div>
              <div className="tilefoot">
                <span className={s.label.startsWith('C') && item.ref.kind === 'song' ? 'c' : ''}>{s.label}</span>
                <span className="livemark">{isLive ? 'LIVE' : ''}</span>
              </div>
            </button>
          )
        })}
      </div>
    </>
  )
}
