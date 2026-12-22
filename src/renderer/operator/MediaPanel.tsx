import { AddOldVideo } from './next/keep/AddOldVideo'
import { useEffect, useState } from 'react'
import type { MediaInfo } from '../../shared/types'
import { mediaUrl } from '../../shared/media'
import { useUi } from './ui'
import { Need } from './later/roles'
import { StarterOffer } from './v2/StarterOffer'

interface Props {
  version: number
  selectedId: number | null
  onPick(id: number): void
  onFind(): void
  onAdded(added: MediaInfo[]): void
}

/** The church's pictures, videos and sounds. */
export function MediaPanel({ version, selectedId, onPick, onFind, onAdded }: Props) {
  const { t } = useUi()
  const [q, setQ] = useState('')
  const [items, setItems] = useState<MediaInfo[]>([])

  useEffect(() => {
    let stale = false
    const timer = setTimeout(async () => {
      const r = await window.zamar.media.list(q)
      if (!stale) setItems(r)
    }, 120)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [q, version])

  return (
    <div className="panel">
      <button className="btn primary" style={{ padding: 12 }} onClick={onFind} title={t('media.findHint')}>
        {t('media.find')}
      </button>
      <div className="hint" style={{ marginTop: -4 }}>
        {t('media.findHint')}
      </div>
      <label className="field">
        {t('media.search')}
        <input className="input" value={q} placeholder={t('media.searchExample')} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="mediagrid" role="list">
        {items.map((m) => (
          <button key={m.id} role="listitem" className={`mediatile ${m.id === selectedId ? 'selected' : ''}`} onClick={() => onPick(m.id)} title={m.name}>
            <div className="mediathumb">
              {m.kind === 'image' ? (
                <img src={mediaUrl(m.file)} alt="" loading="lazy" draggable={false} />
              ) : m.kind === 'video' ? (
                <video src={`${mediaUrl(m.file)}#t=0.5`} preload="metadata" muted />
              ) : (
                <span style={{ fontSize: 30 }}>♪</span>
              )}
              {m.kind !== 'image' ? <span className="mediakind">{t(m.kind === 'video' ? 'media.kind.video' : 'media.kind.audio')}</span> : null}
            </div>
            <span className="ellipsis" style={{ fontSize: 12, maxWidth: '100%' }}>
              {m.name}
            </span>
          </button>
        ))}
      </div>
      {!items.length ? <div className="hint">{q ? t('media.none') : t('media.empty')}</div> : null}
      {/* Version 2: the free starter pack of backgrounds. */}
      <StarterOffer empty={!items.length && !q} version={version} onAdded={onAdded} />
      <Need action="media:pick">
        <button
          className="dashed"
          onClick={async () => {
            const added = await window.zamar.media.pick()
            if (added.length) onAdded(added)
          }}
        >
          {t('media.add')}
        </button>
      </Need>
      {/* Old videos (.wmv, .avi…) are converted to MP4 on the way in. */}
      <Need action="keep2:convert:add">
        <AddOldVideo dashed />
      </Need>
    </div>
  )
}
