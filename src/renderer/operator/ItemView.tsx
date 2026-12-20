import { useEffect, useState } from 'react'
import type { LiveState, Theme } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import type { Selected } from './App'
import { useUi } from './ui'

interface Props {
  selected: Selected | null
  theme: Theme
  stage: { width: number; height: number }
  live: LiveState
  onGoLive(index: number): void
  onEdit(songId: number): void
  onAddToService(): void
  /** A presentation was renamed. */
  onChanged(): void
  onDeleted(): void
}

function sameRef(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function ItemView({ selected, theme, stage, live, onGoLive, onEdit, onAddToService, onChanged, onDeleted }: Props) {
  const { t, logoFrame } = useUi()
  const [renaming, setRenaming] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const refKey = selected ? JSON.stringify(selected.item.ref) : ''
  useEffect(() => {
    setRenaming(null)
    setConfirmDelete(false)
  }, [refKey])
  if (!selected) {
    return (
      <div className="empty">
        <div style={{ fontSize: 18, color: '#E7E9EE', fontWeight: 600 }}>{t('item.pickTitle')}</div>
        <div>{t('item.pickHint')}</div>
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
              {t('item.order')}
              {order.map((c, i) => (
                <span key={i} className={`chip ${c.startsWith('C') ? 'c' : ''}`}>
                  {c}
                </span>
              ))}
            </div>
            <button className="btn" onClick={() => item.ref.kind === 'song' && onEdit(item.ref.songId)}>
              {t('item.edit')}
            </button>
          </>
        ) : null}
        {item.ref.kind === 'presentation' ? (
          <>
            {renaming !== null ? (
              <form
                style={{ display: 'flex', gap: 6 }}
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (item.ref.kind !== 'presentation') return
                  await window.zamar.presentations.rename(item.ref.presentationId, renaming)
                  setRenaming(null)
                  onChanged()
                }}
              >
                <input className="input" autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)} />
                <button className="btn primary" type="submit">
                  {t('item.renameSave')}
                </button>
              </form>
            ) : (
              <button className="btn" onClick={() => setRenaming(item.title)}>
                {t('item.rename')}
              </button>
            )}
            {confirmDelete ? (
              <button
                className="btn"
                style={{ borderColor: '#b5534a', color: '#ffb4a8' }}
                onClick={async () => {
                  if (item.ref.kind !== 'presentation') return
                  await window.zamar.presentations.remove(item.ref.presentationId)
                  onDeleted()
                }}
              >
                {t('item.deleteYes')}
              </button>
            ) : (
              <button className="btn" onClick={() => setConfirmDelete(true)}>
                {t('item.delete')}
              </button>
            )}
          </>
        ) : null}
        <button className="btn" onClick={onAddToService}>
          {t('item.add')}
        </button>
      </div>
      <div className="hint">{t('item.hint')}</div>
      <div className="grid">
        {item.slides.map((s, i) => {
          const isLive = isLiveItem && live.index === i
          return (
            <button key={i} className={`tile ${isLive ? 'live' : ''}`} onClick={() => onGoLive(i)} aria-label={t('item.showAria', { n: i + 1, label: s.label })}>
              <div style={{ borderRadius: 5, overflow: 'hidden', lineHeight: 0 }}>
                <SlideView slide={s.content} theme={theme} backgroundUrl={bg} logo={logoFrame} stage={stage} fit />
              </div>
              <div className="tilefoot">
                <span className={s.label.startsWith('C') && item.ref.kind === 'song' ? 'c' : ''}>{s.label}</span>
                <span className="livemark">{isLive ? t('header.liveTag') : ''}</span>
              </div>
            </button>
          )
        })}
      </div>
    </>
  )
}
