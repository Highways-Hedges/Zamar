import { useEffect, useState, type ReactNode } from 'react'
import type { LiveState, MediaInfo, MediaPatch, Theme } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import type { Selected } from './App'
import { useUi } from './ui'
import { Need } from './later/roles'

interface Props {
  selected: Selected | null
  theme: Theme
  stage: { width: number; height: number }
  live: LiveState
  onGoLive(index: number): void
  onEdit(songId: number): void
  onAddToService(): void
  /** The picture, video or sound when the selected item is one. */
  media?: MediaInfo | null
  onMediaChange?(patch: MediaPatch): void
  onCrop?(): void
  onUseBackground?(): void
  onRemoveMedia?(): void
  /** A short note after an action, e.g. "Background set". */
  note?: string
  /** A presentation was renamed. */
  onChanged(): void
  onDeleted(): void
  /** More buttons beside the title (typed words, the item's own look). */
  extra?: ReactNode
}

function sameRef(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function ItemView({ selected, theme: usual, stage, live, onGoLive, onEdit, onAddToService, onChanged, onDeleted, media, onMediaChange, onCrop, onUseBackground, onRemoveMedia, note, extra }: Props) {
  const { t, logoFrame } = useUi()
  const [confirmRemove, setConfirmRemove] = useState(false)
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
        <div style={{ fontSize: 18, color: 'var(--text)', fontWeight: 600 }}>{t('item.pickTitle')}</div>
        <div>{t('item.pickHint')}</div>
      </div>
    )
  }
  const { item } = selected
  // An item with its own saved look shows in that look.
  const theme = item.theme ?? usual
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12, color: 'var(--muted)' }}>
              {t('item.order')}
              {order.map((c, i) => (
                <span key={i} className={`chip ${c.startsWith('C') ? 'c' : ''}`}>
                  {c}
                </span>
              ))}
            </div>
            {item.key ? (
              // The band's key, changeable during the service (also while locked).
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }} title={t('live2.keyHint')}>
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    className="btn"
                    style={{ order: d, padding: '6px 9px' }}
                    aria-label={d < 0 ? t('editor2.down') : t('editor2.up')}
                    onClick={async () => {
                      if (item.ref.kind !== 'song') return
                      await window.zamar.songs.moveKey(item.ref.songId, d)
                      onChanged()
                    }}
                  >
                    {d < 0 ? '−' : '+'}
                  </button>
                ))}
                <span style={{ order: 0, fontWeight: 700, fontSize: 13, padding: '0 4px' }}>{t('live2.key', { key: item.key })}</span>
              </div>
            ) : null}
            <Need action="songs:save">
              <button className="btn" onClick={() => item.ref.kind === 'song' && onEdit(item.ref.songId)}>
                {t('item.edit')}
              </button>
            </Need>
          </>
        ) : null}
        {item.ref.kind === 'presentation' ? (
          <Need action="presentations:rename">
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
                style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }}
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
          </Need>
        ) : null}
        {extra}
        <Need action="services:add">
          <button className="btn" data-tour="add" onClick={onAddToService}>
            {t('item.add')}
          </button>
        </Need>
      </div>
      {item.ref.kind === 'media' && media ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {media.freeToUse ? (
            <span className="freebadge">{t('media.free', { licence: media.licence || '?' })}</span>
          ) : media.source === 'web' ? (
            <span className="webwarn">⚠ {t('media.webWarn')}</span>
          ) : null}
          <Need action="media:update">
          <div className="mediactl">
            {media.kind !== 'audio' ? (
              <label>
                {t('media.darken', { n: media.dim })}
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={media.dim}
                  onChange={(e) => onMediaChange?.({ dim: Number(e.target.value) })}
                  style={{ accentColor: 'var(--live)', width: 140 }}
                />
              </label>
            ) : null}
            {media.kind !== 'image' ? (
              <label>
                <input type="checkbox" checked={media.loop} onChange={(e) => onMediaChange?.({ loop: e.target.checked })} /> {t('media.loop')}
              </label>
            ) : null}
            {media.kind === 'video' ? (
              <label>
                <input type="checkbox" checked={media.sound} onChange={(e) => onMediaChange?.({ sound: e.target.checked })} /> {t('media.playSound')}
              </label>
            ) : null}
            {media.credit && media.kind !== 'audio' ? (
              <label>
                <input type="checkbox" checked={media.showCredit} onChange={(e) => onMediaChange?.({ showCredit: e.target.checked })} /> {t('media.showCredit')}
              </label>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {media.kind === 'image' ? (
              <button className="btn" onClick={onCrop}>
                {t('media.crop')}
              </button>
            ) : null}
            {media.kind !== 'audio' ? (
              <button className="btn" onClick={onUseBackground}>
                {t('media.useBackground')}
              </button>
            ) : null}
            {confirmRemove ? (
              <button
                className="btn danger"
                onClick={() => {
                  setConfirmRemove(false)
                  onRemoveMedia?.()
                }}
              >
                {t('media.removeYes')}
              </button>
            ) : (
              <button className="btn danger" onClick={() => setConfirmRemove(true)}>
                {t('media.remove')}
              </button>
            )}
            {note ? <span className="saved">{note}</span> : null}
          </div>
          </Need>
          {media.kind === 'audio' ? <div className="hint">{t('media.soundNote')}</div> : null}
        </div>
      ) : null}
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
