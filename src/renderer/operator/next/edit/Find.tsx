// Find and replace in the song editor (rules: src/shared/next/edit-find.ts).
// FindBar is the row of boxes and buttons; Marked draws the marks over the words.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { findAll, markPieces, matchFrom, replaceAll, replaceOne, stepMatch, type Match } from '../../../../shared/next/edit-find'
import { useUi } from '../../ui'

/** What the editor needs to draw the marks. */
export interface FindMarks {
  matches: Match[]
  /** The match Replace would change, or -1. */
  current: number
}

interface BarProps {
  /** The words being searched (the language tab that is open). */
  text: string
  /** Put changed words back into the song; one call is one undo step. */
  onText(text: string): void
  onMarks(m: FindMarks | null): void
  onClose(): void
}

export function FindBar({ text, onText, onMarks, onClose }: BarProps) {
  const { t } = useUi()
  const [query, setQuery] = useState('')
  const [to, setTo] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [current, setCurrent] = useState(-1)
  const [note, setNote] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // After a replace: look for the next match from here.
  const from = useRef(0)

  const matches = useMemo(() => findAll(text, query, { matchCase, wholeWord }), [text, query, matchCase, wholeWord])

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  // The words or the search changed: stay near where the person was.
  useEffect(() => {
    setCurrent(matchFrom(matches, from.current))
  }, [matches])
  useEffect(() => {
    onMarks(query ? { matches, current } : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, current, query])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => onMarks(null), [])

  const go = (dir: 1 | -1) => {
    const next = stepMatch(matches.length, current, dir)
    if (next >= 0) from.current = matches[next].start
    setCurrent(next)
  }
  const one = () => {
    const m = matches[current]
    if (!m) return
    const r = replaceOne(text, m, to)
    from.current = r.cursor
    setNote('')
    onText(r.text)
  }
  const all = () => {
    const r = replaceAll(text, query, to, { matchCase, wholeWord })
    if (!r.count) return
    from.current = 0
    onText(r.text)
    setNote(t('edit.find.done', { n: r.count }))
  }
  const keys = (e: React.KeyboardEvent, enter: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      enter()
    } else if (e.key === 'Escape') {
      // Close only the bar, not the whole editor.
      e.preventDefault()
      e.stopPropagation()
      e.nativeEvent.stopImmediatePropagation()
      onClose()
    }
  }
  const check: CSSProperties = { display: 'flex', gap: 5, alignItems: 'center' }
  return (
    <div className="card" data-edit="find" role="search" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          ref={input}
          className="input"
          style={{ flex: '1 1 130px', minWidth: 0, padding: '7px 9px' }}
          placeholder={t('edit.find.find')}
          aria-label={t('edit.find.find')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setNote('')
          }}
          onKeyDown={(e) => keys(e, () => go(e.shiftKey ? -1 : 1))}
        />
        <span className="hint" role="status" style={{ minWidth: 62, textAlign: 'center', color: query && !matches.length ? 'var(--chorus)' : undefined }}>
          {!query ? '' : matches.length ? t('edit.find.count', { n: current + 1, total: matches.length }) : t('edit.find.none')}
        </span>
        <button className="iconbtn" disabled={!matches.length} title={t('edit.find.prev')} aria-label={t('edit.find.prev')} onClick={() => go(-1)}>
          ↑
        </button>
        <button className="iconbtn" disabled={!matches.length} title={t('edit.find.next')} aria-label={t('edit.find.next')} onClick={() => go(1)}>
          ↓
        </button>
        <button className="iconbtn" title={t('edit.find.close')} aria-label={t('edit.find.close')} onClick={onClose}>
          ✕
        </button>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ flex: '1 1 130px', minWidth: 0, padding: '7px 9px' }}
          placeholder={t('edit.find.replace')}
          aria-label={t('edit.find.replace')}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onKeyDown={(e) => keys(e, one)}
        />
        <button className="btn" disabled={current < 0} onClick={one}>
          {t('edit.find.one')}
        </button>
        <button className="btn" disabled={!matches.length} onClick={all}>
          {t('edit.find.all')}
        </button>
      </div>
      <div className="hint" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={check}>
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> {t('edit.find.case')}
        </label>
        <label style={check}>
          <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> {t('edit.find.whole')}
        </label>
        {note ? (
          <span className="saved" role="status">
            {note}
          </span>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Wraps the words box and paints a mark over every match. The marks are drawn in
 * a see-through copy of the words laid exactly over the box, so they wrap and
 * scroll with it; clicks pass straight through to the box.
 */
export function Marked({ text, marks, children }: { text: string; marks: FindMarks | null; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<CSSProperties | null>(null)
  const pieces = useMemo(() => (marks ? markPieces(text, marks.matches) : []), [text, marks])
  const on = !!marks && marks.matches.length > 0

  useLayoutEffect(() => {
    const area = wrap.current?.querySelector('textarea')
    if (!on || !area) {
      setBox(null)
      return
    }
    const measure = () => {
      const cs = getComputedStyle(area)
      setBox({
        position: 'absolute',
        left: area.offsetLeft + area.clientLeft,
        top: area.offsetTop + area.clientTop,
        width: area.clientWidth,
        height: area.clientHeight,
        overflow: 'hidden',
        pointerEvents: 'none',
        font: cs.font,
        lineHeight: cs.lineHeight,
        letterSpacing: cs.letterSpacing,
        tabSize: cs.tabSize,
        textAlign: cs.textAlign as CSSProperties['textAlign'],
        direction: cs.direction as CSSProperties['direction'],
        // The copy's own padding box, so lines break in the same places.
        ['--pad' as string]: cs.padding
      })
    }
    const scroll = () => {
      if (inner.current) inner.current.style.transform = `translateY(${-area.scrollTop}px)`
    }
    measure()
    scroll()
    area.addEventListener('scroll', scroll)
    const ro = new ResizeObserver(() => {
      measure()
      scroll()
    })
    ro.observe(area)
    return () => {
      area.removeEventListener('scroll', scroll)
      ro.disconnect()
    }
  }, [on])

  // Bring the current match into view.
  useLayoutEffect(() => {
    const area = wrap.current?.querySelector('textarea')
    const mark = inner.current?.querySelector<HTMLElement>('[data-current]')
    if (!area || !mark || !box) return
    const top = mark.offsetTop
    if (top < area.scrollTop + 8 || top + mark.offsetHeight > area.scrollTop + area.clientHeight - 8) area.scrollTop = Math.max(0, top - area.clientHeight / 3)
    if (inner.current) inner.current.style.transform = `translateY(${-area.scrollTop}px)`
  }, [marks?.current, box, pieces])

  return (
    <div ref={wrap} style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1 }}>
      {children}
      {on && box ? (
        <div aria-hidden="true" style={box}>
          <div ref={inner} style={{ padding: 'var(--pad)', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', color: 'transparent', position: 'relative' }}>
            {pieces.map((p, i) =>
              p.match < 0 ? (
                p.text
              ) : (
                <mark
                  key={i}
                  data-current={p.match === marks!.current ? '' : undefined}
                  style={{
                    color: 'transparent',
                    borderRadius: 3,
                    background: p.match === marks!.current ? 'rgba(242, 163, 58, 0.55)' : 'rgba(138, 180, 255, 0.28)',
                    boxShadow: p.match === marks!.current ? '0 0 0 1px #F2A33A' : undefined
                  }}
                >
                  {p.text}
                </mark>
              )
            )}
            {/* A last empty line keeps its height, as it does in the box. */}
            {'\u200b'}
          </div>
        </div>
      ) : null}
    </div>
  )
}
