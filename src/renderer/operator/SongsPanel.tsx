import { useEffect, useState, type RefObject } from 'react'
import type { SongSummary } from '../../shared/types'
import { useUi } from './ui'
import { Need } from './later/roles'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  version: number
  selectedSongId: number | null
  onPick(id: number): void
  onNew(): void
}

export function SongsPanel({ inputRef, version, selectedSongId, onPick, onNew }: Props) {
  const { t } = useUi()
  const [q, setQ] = useState(() => sessionStorage.getItem('zamar.songq') ?? '')
  const [results, setResults] = useState<SongSummary[]>([])

  useEffect(() => {
    sessionStorage.setItem('zamar.songq', q)
    let stale = false
    const t = setTimeout(async () => {
      const r = await window.zamar.songs.search(q)
      if (!stale) setResults(r)
    }, 120)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [q, version])

  return (
    <div className="panel">
      <label className="field">
        {t('songs.search')}
        <input
          ref={inputRef}
          className="input"
          value={q}
          placeholder={t('songs.searchExample')}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) onPick(results[0].id)
          }}
        />
      </label>
      <div className="list" role="list">
        {results.map((s) => (
          <button key={s.id} role="listitem" className={`row ${s.id === selectedSongId ? 'selected' : ''}`} onClick={() => onPick(s.id)}>
            <span style={{ fontWeight: 600 }}>{s.title}</span>
            <span className="sub ellipsis" style={{ maxWidth: '100%' }}>
              {s.match ? `“${s.match}”` : s.firstLine}
            </span>
          </button>
        ))}
        {!results.length ? (
          <div className="hint" style={{ padding: 8 }}>
            {q ? t('songs.none') : t('songs.empty')}
          </div>
        ) : null}
      </div>
      <Need action="songs:save">
        <button className="dashed" onClick={onNew}>
          {t('songs.new')}
        </button>
      </Need>
    </div>
  )
}
