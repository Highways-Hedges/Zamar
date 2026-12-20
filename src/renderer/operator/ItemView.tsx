import { useState } from 'react'
import type { LiveState, MediaInfo, MediaPatch, Theme } from '../../shared/types'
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
  /** The picture, video or sound when the selected item is one. */
  media?: MediaInfo | null
  onMediaChange?(patch: MediaPatch): void
  onCrop?(): void
  onUseBackground?(): void
  onRemoveMedia?(): void
  /** A short note after an action, e.g. "Background set". */
  note?: string
}

function sameRef(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function ItemView({ selected, theme, stage, live, onGoLive, onEdit, onAddToService, media, onMediaChange, onCrop, onUseBackground, onRemoveMedia, note }: Props) {
  const { t, logoFrame } = useUi()
  const [confirmRemove, setConfirmRemove] = useState(false)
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
        <button className="btn" onClick={onAddToService}>
          {t('item.add')}
        </button>
      </div>
      {item.ref.kind === 'media' && media ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {media.freeToUse ? (
            <span className="freebadge">{t('media.free', { licence: media.licence || '?' })}</span>
          ) : media.source === 'web' ? (
            <span className="webwarn">⚠ {t('media.webWarn')}</span>
          ) : null}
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
                  style={{ accentColor: '#F2A33A', width: 140 }}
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
