import { useEffect, useState, type RefObject } from 'react'
import type { BibleInfo, BibleQueryResult, ItemRef, ServiceItem } from '../../shared/types'
import { useUi } from './ui'
import { PreacherVerses } from './v2/PreacherVerses'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  version: number
  onPick(ref: ItemRef): void
  /** Today's list changed (the preacher's verses were added to it). */
  onListChanged?(items: ServiceItem[]): void
}

interface Recent {
  bibleId: string
  ref: Extract<ItemRef, { kind: 'bible' }>['ref']
  label: string
  /** A second Bible shown under the first. */
  second?: string
  /** A third Bible. */
  third?: string
  /** Under each other or side by side. */
  layout?: 'under' | 'side'
}

function loadRecent(): Recent[] {
  try {
    return JSON.parse(localStorage.getItem('zamar.recentVerses') ?? '[]')
  } catch {
    return []
  }
}

export function BiblePanel({ inputRef, version, onPick, onListChanged }: Props) {
  const { t, pro } = useUi()
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [bibleId, setBibleId] = useState(() => localStorage.getItem('zamar.bible') ?? '')
  // A second Bible to show under the first ('' = just one).
  const [secondId, setSecondId] = useState(() => localStorage.getItem('zamar.bible2') ?? '')
  // A third Bible, and how two or three Bibles share the slide.
  const [thirdId, setThirdId] = useState(() => localStorage.getItem('zamar.bible3') ?? '')
  const [layout, setLayout] = useState<'under' | 'side'>(() => (localStorage.getItem('zamar.bibleLayout') === 'side' ? 'side' : 'under'))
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

  // This computer moved to a campus with its own default Bible (src/renderer/operator/later/roles).
  useEffect(() => {
    const onDefault = (e: Event) => setBibleId(String((e as CustomEvent<string>).detail))
    window.addEventListener('zamar:bible', onDefault)
    return () => window.removeEventListener('zamar:bible', onDefault)
  }, [])

  useEffect(() => {
    localStorage.setItem('zamar.bible2', secondId)
  }, [secondId])

  useEffect(() => {
    localStorage.setItem('zamar.bible3', thirdId)
  }, [thirdId])

  useEffect(() => {
    localStorage.setItem('zamar.bibleLayout', layout)
  }, [layout])

  // The second Bible is a Pro feature, and must be one that is still here.
  const second = pro && secondId !== bibleId && bibles.some((b) => b.id === secondId) ? secondId : ''
  // A third Bible only goes with a second one.
  const third = second && thirdId !== bibleId && thirdId !== second && bibles.some((b) => b.id === thirdId) ? thirdId : ''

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

  function pick(ref: Recent['ref'], label: string, id = bibleId, other = second, more = third, how = layout) {
    const two = other && other !== id ? other : ''
    const three = two && more && more !== id && more !== two ? more : ''
    onPick({
      kind: 'bible',
      bibleId: id,
      ref,
      ...(two ? { parallelBibleId: two } : {}),
      ...(three ? { thirdBibleId: three } : {}),
      ...(two && how === 'side' ? { versionsLayout: 'side' as const } : {})
    })
    const entry: Recent = { bibleId: id, ref, label, second: two || undefined, third: three || undefined, layout: two && how === 'side' ? 'side' : undefined }
    const same = (r: Recent) => r.label === label && r.bibleId === id && (r.second ?? '') === two && (r.third ?? '') === three && (r.layout ?? 'under') === (entry.layout ?? 'under')
    const next = [entry, ...recent.filter((r) => !same(r))].slice(0, 8)
    setRecent(next)
    localStorage.setItem('zamar.recentVerses', JSON.stringify(next))
  }

  if (!bibles.length) {
    return (
      <div className="panel">
        <div className="hint">{t('bible.none')}</div>
      </div>
    )
  }

  return (
    <div className="panel">
      <PreacherVerses bibleId={bibleId} second={second} bibleName={bibles.find((b) => b.id === bibleId)?.abbreviation ?? ''} onPick={(ref, label) => pick(ref, label)} onListChanged={onListChanged} />
      <label className="field">
        {t('bible.search')}
        <input
          ref={inputRef}
          className="input"
          style={{ fontSize: 16 }}
          value={q}
          placeholder={t('bible.searchExample')}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Ask again with what is typed now: the answer on screen may still be for the reference before
            // (it waits a moment after each key), and a fast typist would get the wrong passage or none.
            const typed = e.currentTarget.value
            if (!bibleId || !typed.trim()) return
            void window.zamar.bibles.query(bibleId, typed).then((r) => {
              setResult(r)
              if (r.kind === 'passage') pick(r.ref, r.label)
            })
          }}
        />
      </label>
      {result?.kind === 'passage' ? (
        <button className="card active" onClick={() => pick(result.ref, result.label)}>
          <div style={{ fontWeight: 600 }}>{result.label}</div>
          <div className="sub">
            {bible?.name} · {result.verses.length} {result.verses.length === 1 ? t('bible.verse') : t('bible.verses')} · {t('bible.enter')}
          </div>
        </button>
      ) : null}
      {result?.kind === 'search' ? (
        <div className="list">
          <div className="label">{t('bible.found', { n: result.hits.length })}</div>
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
        {t('bible.translation')}
        <select className="select" value={bibleId} onChange={(e) => setBibleId(e.target.value)}>
          {bibles.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.abbreviation})
            </option>
          ))}
        </select>
      </label>
      {pro && bibles.length > 1 ? (
        <label className="field">
          {t('bible.second')}
          <select className="select" value={second} onChange={(e) => setSecondId(e.target.value)}>
            <option value="">{t('bible.secondNone')}</option>
            {bibles
              .filter((b) => b.id !== bibleId)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.abbreviation})
                </option>
              ))}
          </select>
        </label>
      ) : null}
      {second && bibles.length > 2 ? (
        <label className="field">
          {t('bible.third')}
          <select className="select" value={third} onChange={(e) => setThirdId(e.target.value)}>
            <option value="">{t('bible.secondNone')}</option>
            {bibles
              .filter((b) => b.id !== bibleId && b.id !== second)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.abbreviation})
                </option>
              ))}
          </select>
        </label>
      ) : null}
      {second ? (
        <div className="field">
          {t('bible.layout')}
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="radio" name="bibleLayout" checked={layout === 'under'} onChange={() => setLayout('under')} /> {t('bible.layoutUnder')}
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="radio" name="bibleLayout" checked={layout === 'side'} onChange={() => setLayout('side')} /> {t('bible.layoutSide')}
            </label>
          </div>
        </div>
      ) : null}
      <div className="hint">{t('bible.understood')}</div>
      {recent.length ? (
        <>
          <div className="label" style={{ marginTop: 4 }}>
            {t('bible.recent')}
          </div>
          <div className="list">
            {recent.map((r, i) => (
              <button
                key={i}
                className="row"
                onClick={() => {
                  const here = (x?: string) => (x && bibles.some((b) => b.id === x) ? x : '')
                  pick(r.ref, r.label, r.bibleId, here(r.second), here(r.third), r.layout ?? 'under')
                }}
              >
                <span>
                  {r.label} · {bibles.find((b) => b.id === r.bibleId)?.abbreviation ?? ''}
                  {r.second ? ` + ${bibles.find((b) => b.id === r.second)?.abbreviation ?? ''}` : ''}
                  {r.third ? ` + ${bibles.find((b) => b.id === r.third)?.abbreviation ?? ''}` : ''}
                  {r.second && r.layout === 'side' ? ` (${t('bible.layoutSide')})` : ''}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
