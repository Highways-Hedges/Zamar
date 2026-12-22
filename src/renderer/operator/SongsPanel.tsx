import { useEffect, useState, type RefObject } from 'react'
import type { SongSummary } from '../../shared/types'
import { useUi } from './ui'
import { Need } from './later/roles'
import { useAgo } from './SongsV2'
import { TagChips } from './v1a/TagChips'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  version: number
  selectedSongId: number | null
  onPick(id: number): void
  onNew(): void
  /** Open the song history and CCLI report. */
  onReport(): void
}

export function SongsPanel({ inputRef, version, selectedSongId, onPick, onNew, onReport }: Props) {
  const { t } = useUi()
  const ago = useAgo()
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
            if (e.key !== 'Enter') return
            // Ask again with what is typed now: the list on screen may still be for the words before
            // (it waits a moment after each key), and a fast typist would get the wrong song.
            const typed = e.currentTarget.value
            void window.zamar.songs.search(typed).then((r) => {
              setResults(r)
              if (r[0]) onPick(r[0].id)
            })
          }}
        />
      </label>
      <TagChips query={q} version={version} onQuery={setQ} />
      <div className="list" role="list">
        {results.map((s) => (
          <button key={s.id} role="listitem" className={`row ${s.id === selectedSongId ? 'selected' : ''}`} onClick={() => onPick(s.id)}>
            <span style={{ display: 'flex', gap: 8, alignItems: 'baseline', width: '100%' }}>
              <span style={{ fontWeight: 600, flex: 1, minWidth: 0 }} className="ellipsis">
                {s.title}
              </span>
              {s.lastUsed ? (
                <span className="sub" style={{ flexShrink: 0 }} title={t('use.last', { ago: ago(s.lastUsed) })}>
                  {ago(s.lastUsed)}
                </span>
              ) : null}
            </span>
            <span className="sub ellipsis" style={{ maxWidth: '100%' }}>
              {s.match ? `“${s.match}”` : s.firstLine}
            </span>
            {s.tags?.length ? <span className="sub ellipsis" style={{ maxWidth: '100%', fontSize: 11 }}>{s.tags.map((x) => '#' + x).join(' ')}</span> : null}
          </button>
        ))}
        {!results.length ? (
          <div className="hint" style={{ padding: 8 }}>
            {q ? (q.includes('#') || /tag:/i.test(q) ? t('tags.none') : t('songs.none')) : t('songs.empty')}
          </div>
        ) : null}
      </div>
      <Need action="songs:save">
        <button className="dashed" onClick={onNew}>
          {t('songs.new')}
        </button>
      </Need>
      <button className="linkbtn" style={{ alignSelf: 'flex-start', fontSize: 12 }} onClick={onReport}>
        {t('use.button')} →
      </button>
    </div>
  )
}
