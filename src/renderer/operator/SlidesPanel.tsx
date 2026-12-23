import { useEffect, useState, type RefObject } from 'react'
import type { PresentationSummary } from '../../shared/types'
import { useUi } from './ui'
import { Need } from './later/roles'

interface Props {
  inputRef?: RefObject<HTMLInputElement | null>
  version: number
  selectedId: number | null
  onPick(id: number): void
  onImport(): void
}

/** Slide shows brought in from PowerPoint, Keynote or PDF. */
export function SlidesPanel({ inputRef, version, selectedId, onPick, onImport }: Props) {
  const { t } = useUi()
  const [q, setQ] = useState(() => sessionStorage.getItem('zamar.slidesq') ?? '')
  const [results, setResults] = useState<PresentationSummary[]>([])

  useEffect(() => {
    sessionStorage.setItem('zamar.slidesq', q)
    let stale = false
    const timer = setTimeout(async () => {
      const r = await window.zamar.presentations.search(q)
      if (!stale) setResults(r)
    }, 120)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [q, version])

  return (
    <div className="panel">
      <label className="field">
        {t('slides.search')}
        <input
          ref={inputRef}
          className="input"
          value={q}
          placeholder={t('slides.searchExample')}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Ask again with what is typed now: the list on screen may still be for the words before (it waits a moment after each key).
            const typed = e.currentTarget.value
            void window.zamar.presentations.search(typed).then((r) => {
              setResults(r)
              if (r[0]) onPick(r[0].id)
            })
          }}
        />
      </label>
      <div className="list" role="list">
        {results.map((p) => (
          <button key={p.id} role="listitem" className={`row ${p.id === selectedId ? 'selected' : ''}`} onClick={() => onPick(p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {p.thumb ? (
              <img src={window.zamar.settings.mediaUrl(p.thumb)} alt="" style={{ width: 64, height: 36, objectFit: 'contain', background: '#000', borderRadius: 3, flex: 'none' }} />
            ) : (
              <span style={{ width: 64, height: 36, background: 'var(--field)', borderRadius: 3, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#5b6474' }} aria-hidden="true">
                T
              </span>
            )}
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
              <span style={{ fontWeight: 600 }} className="ellipsis">
                {p.title}
              </span>
              <span className="sub ellipsis">
                {p.mode === 'pictures' ? t('slides.pictures') : t('slides.words')} · {t('slides.count', { n: p.slideCount })}
              </span>
            </span>
          </button>
        ))}
        {!results.length ? (
          <div className="hint" style={{ padding: 8 }}>
            {q ? t('slides.none') : t('slides.empty')}
          </div>
        ) : null}
      </div>
      <Need action="import:pick">
        <button className="dashed" onClick={onImport}>
          {t('slides.new')}
        </button>
      </Need>
    </div>
  )
}
