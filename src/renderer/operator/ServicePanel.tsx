import type { ServiceItem } from '../../shared/types'
import { useUi } from './ui'
import { Need } from './later/roles'

interface Props {
  items: ServiceItem[]
  selectedId: number | null
  liveId: number | null
  onPick(it: ServiceItem): void
  onMove(id: number, delta: number): void
  onRemove(id: number): void
}

export function ServicePanel({ items, selectedId, liveId, onPick, onMove, onRemove }: Props) {
  const { t } = useUi()
  return (
    <section>
      <h2 className="h2">{t('service.title')}</h2>
      {!items.length ? <div className="hint">{t('service.empty')}</div> : null}
      <div className="list">
        {items.map((it, i) => (
          <div key={it.id} className={`svc ${liveId === it.id ? 'live' : selectedId === it.id ? 'selected' : ''}`}>
            <button className="main" onClick={() => onPick(it)}>
              <span className="num">{i + 1}</span>
              <span className="ellipsis" style={{ flex: 1 }}>
                {it.title}
              </span>
              <span className="kind">{it.ref.kind === 'song' ? t('service.song') : it.ref.kind === 'bible' ? t('service.bible') : it.ref.kind === 'presentation' ? t('service.slides') : t('service.media')}</span>
            </button>
            <Need action="services:move">
            <button className="iconbtn" aria-label={t('service.up', { title: it.title })} disabled={i === 0} onClick={() => onMove(it.id, -1)}>
              ↑
            </button>
            <button className="iconbtn" aria-label={t('service.down', { title: it.title })} disabled={i === items.length - 1} onClick={() => onMove(it.id, 1)}>
              ↓
            </button>
            <button className="iconbtn" aria-label={t('service.remove', { title: it.title })} onClick={() => onRemove(it.id)}>
              ✕
            </button>
            </Need>
          </div>
        ))}
      </div>
    </section>
  )
}
