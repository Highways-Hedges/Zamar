import type { ServiceItem } from '../../shared/types'

interface Props {
  items: ServiceItem[]
  selectedId: number | null
  liveId: number | null
  onPick(it: ServiceItem): void
  onMove(id: number, delta: number): void
  onRemove(id: number): void
}

export function ServicePanel({ items, selectedId, liveId, onPick, onMove, onRemove }: Props) {
  return (
    <section>
      <h2 className="h2">Service order</h2>
      {!items.length ? <div className="hint">Pick a song or verse, then press “Add to service”.</div> : null}
      <div className="list">
        {items.map((it, i) => (
          <div key={it.id} className={`svc ${liveId === it.id ? 'live' : selectedId === it.id ? 'selected' : ''}`}>
            <button className="main" onClick={() => onPick(it)}>
              <span className="num">{i + 1}</span>
              <span className="ellipsis" style={{ flex: 1 }}>
                {it.title}
              </span>
              <span className="kind">{it.ref.kind === 'song' ? 'Song' : 'Bible'}</span>
            </button>
            <button className="iconbtn" aria-label={`Move ${it.title} up`} disabled={i === 0} onClick={() => onMove(it.id, -1)}>
              ↑
            </button>
            <button className="iconbtn" aria-label={`Move ${it.title} down`} disabled={i === items.length - 1} onClick={() => onMove(it.id, 1)}>
              ↓
            </button>
            <button className="iconbtn" aria-label={`Remove ${it.title} from the service`} onClick={() => onRemove(it.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
