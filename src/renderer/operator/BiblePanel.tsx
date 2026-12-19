import { useEffect, useState, type RefObject } from 'react'
import type { BibleInfo, BibleQueryResult, ItemRef } from '../../shared/types'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  version: number
  onPick(ref: ItemRef): void
}

interface Recent {
  bibleId: string
  ref: Extract<ItemRef, { kind: 'bible' }>['ref']
  label: string
}

function loadRecent(): Recent[] {
  try {
    return JSON.parse(localStorage.getItem('zamar.recentVerses') ?? '[]')
  } catch {
    return []
  }
}

export function BiblePanel({ inputRef, version, onPick }: Props) {
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [bibleId, setBibleId] = useState(() => localStorage.getItem('zamar.bible') ?? '')
  const [q, setQ] = useState(() => sessionStorage.getItem('zamar.bibleq') ?? '')
  const [result, setResult] = useState<BibleQueryResult | null>(null)
  const [recent, setRecent] = useState<Recent[]>(loadRecent)

  useEffect(() => {
    void window.zamar.bibles.list().then((list) => {
      setBibles(list)
      if (!list.find((b) => b.id === bibleId) && list[0]) setBibleId(list[0].id)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  useEffect(() => {
    if (bibleId) localStorage.setItem('zamar.bible', bibleId)
  }, [bibleId])

  useEffect(() => {
    sessionStorage.setItem('zamar.bibleq', q)
    if (!bibleId || !q.trim()) {
      setResult(null)
      return
    }
    let stale = false
    const t = setTimeout(async () => {
      const r = await window.zamar.bibles.query(bibleId, q)
      if (!stale) setResult(r)
    }, 150)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [q, bibleId])

  const bible = bibles.find((b) => b.id === bibleId)

  function pick(ref: Recent['ref'], label: string, id = bibleId) {
    onPick({ kind: 'bible', bibleId: id, ref })
    const next = [{ bibleId: id, ref, label }, ...recent.filter((r) => !(r.label === label && r.bibleId === id))].slice(0, 8)
    setRecent(next)
    localStorage.setItem('zamar.recentVerses', JSON.stringify(next))
  }

  if (!bibles.length) {
    return (
      <div className="panel">
        <div className="hint">No Bibles yet. Use Import to add a Bible file (OSIS, Zefania or USFM).</div>
      </div>
    )
  }

  return (
    <div className="panel">
      <label className="field">
        Type a reference or words
        <input
          ref={inputRef}
          className="input"
          style={{ fontSize: 16 }}
          value={q}
          placeholder="e.g. jn316 or love is patient"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && result?.kind === 'passage') pick(result.ref, result.label)
          }}
        />
      </label>
      {result?.kind === 'passage' ? (
        <button className="card active" onClick={() => pick(result.ref, result.label)}>
          <div style={{ fontWeight: 600 }}>{result.label}</div>
          <div className="sub">
            {bible?.name} · {result.verses.length} {result.verses.length === 1 ? 'verse' : 'verses'} · press Enter to show
          </div>
        </button>
      ) : null}
      {result?.kind === 'search' ? (
        <div className="list">
          <div className="label">{result.hits.length} verses found</div>
          {result.hits.map((h, i) => (
            <button key={i} className="row" onClick={() => pick(h.ref, h.label)}>
              <span style={{ fontWeight: 600 }}>{h.label}</span>
              <span className="sub">{h.text.length > 110 ? h.text.slice(0, 110) + '…' : h.text}</span>
            </button>
          ))}
        </div>
      ) : null}
      {result?.kind === 'none' && result.message ? <div className="hint">{result.message}</div> : null}
      <label className="field">
        Translation
        <select className="select" value={bibleId} onChange={(e) => setBibleId(e.target.value)}>
          {bibles.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.abbreviation})
            </option>
          ))}
        </select>
      </label>
      <div className="hint">Also understood: “john 3 16”, “Jn 3:16”, “1 cor 13”, “ps23”, “rom 8:28-30”</div>
      {recent.length ? (
        <>
          <div className="label" style={{ marginTop: 4 }}>
            Recent verses
          </div>
          <div className="list">
            {recent.map((r, i) => (
              <button key={i} className="row" onClick={() => pick(r.ref, r.label, r.bibleId)}>
                <span>
                  {r.label} · {bibles.find((b) => b.id === r.bibleId)?.abbreviation ?? ''}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
