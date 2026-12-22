import { useEffect, useRef, useState } from 'react'
import type { ServiceItem } from '../../shared/types'
import { isBlankText } from '../../shared/v1a'
import { useUi } from './ui'
import { Need } from './later/roles'
import { ListHeading } from './next/edit/ListUndo'

interface Props {
  items: ServiceItem[]
  selectedId: number | null
  liveId: number | null
  onPick(it: ServiceItem): void
  onMove(id: number, delta: number): void
  onRemove(id: number): void
  /** Type an announcement or other words. */
  onAddText?(): void
  /** A slide with only the background (and logo). */
  onAddBlank?(): void
}

export function ServicePanel({ items, selectedId, liveId, onPick, onMove, onRemove, onAddText, onAddBlank }: Props) {
  const { t, pro } = useUi()
  // Drag to change the order: the item being dragged, and the gap it would drop into.
  const [dragId, setDragId] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const kind = (it: ServiceItem) =>
    it.ref.kind === 'song'
      ? t('service.song')
      : it.ref.kind === 'bible'
        ? t('service.bible')
        : it.ref.kind === 'presentation'
          ? t('service.slides')
          : it.ref.kind === 'text'
            ? isBlankText(it.ref)
              ? t('text.kindBlank')
              : t('text.kind')
            : t('service.media')
  const finish = () => {
    if (dragId !== null && dropAt !== null) {
      const from = items.findIndex((x) => x.id === dragId)
      // Dropping into the gap below itself changes nothing; gaps further down count one less.
      const to = dropAt > from ? dropAt - 1 : dropAt
      if (from >= 0 && to !== from) onMove(dragId, to - from)
    }
    setDragId(null)
    setDropAt(null)
  }
  // The picked item changed underneath (an undo, or its own effect was set): pick it again so its slides are rebuilt.
  const pickedRef = useRef<{ id: number; ref: string } | null>(null)
  useEffect(() => {
    const it = selectedId === null ? undefined : items.find((x) => x.id === selectedId)
    const now = it ? { id: it.id, ref: JSON.stringify(it.ref) } : null
    const was = pickedRef.current
    pickedRef.current = now
    if (it && now && was && was.id === now.id && was.ref !== now.ref) onPick(it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, selectedId])
  const line = <div aria-hidden="true" style={{ height: 3, margin: '-2px 0', borderRadius: 2, background: 'var(--live)' }} />
  return (
    <section>
      <ListHeading title={t('service.title')} />
      {!items.length ? <div className="hint">{t('service.empty')}</div> : null}
      <div className="list" onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropAt(null)}>
        {items.map((it, i) => (
          <div key={it.id}>
            {dragId !== null && dropAt === i ? line : null}
            <div
              className={`svc ${liveId === it.id ? 'live' : selectedId === it.id ? 'selected' : ''}`}
              draggable
              title={t('service.dragHint')}
              style={{ opacity: dragId === it.id ? 0.45 : 1, cursor: 'grab' }}
              onDragStart={(e) => {
                setDragId(it.id)
                e.dataTransfer.effectAllowed = 'move'
                // Not a file: the window's "drop a file to bring it in" ignores it.
                e.dataTransfer.setData('application/x-zamar-item', String(it.id))
              }}
              onDragOver={(e) => {
                if (dragId === null) return
                e.preventDefault()
                const box = e.currentTarget.getBoundingClientRect()
                setDropAt(e.clientY < box.top + box.height / 2 ? i : i + 1)
              }}
              onDrop={(e) => {
                e.preventDefault()
                finish()
              }}
              onDragEnd={finish}
            >
              <button className="main" onClick={() => onPick(it)}>
                <span className="num">{i + 1}</span>
                <span className="ellipsis" style={{ flex: 1 }}>
                  {it.title}
                </span>
                <span className="kind">
                  {it.ref.look ? <span style={{ fontSize: 14, color: 'var(--live)', marginRight: 4 }}>◐</span> : null}
                  {kind(it)}
                </span>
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
            {dragId !== null && dropAt === items.length && i === items.length - 1 ? line : null}
          </div>
        ))}
      </div>
      {items.length > 1 && !pro ? (
        <div className="hint" style={{ fontSize: 11, marginTop: 4 }}>
          {t('service.dragHint')}
        </div>
      ) : null}
      {onAddText || onAddBlank ? (
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          {onAddText ? (
            <button className="dashed" style={{ flex: 1, padding: 7 }} title={t('text.addHint')} onClick={onAddText}>
              {t('text.add')}
            </button>
          ) : null}
          {onAddBlank ? (
            <button className="dashed" style={{ flex: 1, padding: 7 }} title={t('text.blankHint')} onClick={onAddBlank}>
              {t('text.blank')}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
