// Several projectors joined into one wide picture: the operator window's parts.
// Set-up is Pro only. Simple mode sees one line in the screen status and, in
// Settings, a note that the big screen is made of joined screens.

import { useEffect, useState } from 'react'
import type { DisplayStatus } from '../../../../shared/types'
import type { SpanDisplay, SpanInfo } from '../../../../shared/later/span'
import { joinCount, MAX_BLACK_LIFT, MAX_NUDGE, SPAN_MAX, type SpanSettings, type SpanWords } from '../../../../shared/later/span-tiles'
import type { WordKey } from '../../../../shared/words'
import { useUi } from '../../ui'
import { spanApi } from './client'
import { SpanDiagram } from './Diagram'

const accent = { accentColor: 'var(--live)' }
const check = { display: 'flex', alignItems: 'center', gap: 10 } as const
const GRID_SLOTS: WordKey[] = ['span.pro.slotTl', 'span.pro.slotTr', 'span.pro.slotBl', 'span.pro.slotBr']
const WORDS: { id: SpanWords; label: WordKey; hint: WordKey }[] = [
  { id: 'middle', label: 'span.pro.wordsMiddle', hint: 'span.pro.wordsMiddleHint' },
  { id: 'whole', label: 'span.pro.wordsWhole', hint: 'span.pro.wordsWholeHint' },
  { id: 'each', label: 'span.pro.wordsEach', hint: 'span.pro.wordsEachHint' }
]

function useSpanInfo(): [SpanInfo | null, (i: SpanInfo) => void] {
  const [info, setInfo] = useState<SpanInfo | null>(null)
  useEffect(() => {
    void spanApi.get().then(setInfo)
    return spanApi.onInfo(setInfo)
  }, [])
  return [info, setInfo]
}

/** Its part of the Settings window. */
export function SpanSettings() {
  const { t, pro } = useUi()
  const [info, setInfo] = useSpanInfo()
  const [error, setError] = useState('')
  if (!info) return null
  const s = info.settings
  if (!pro) {
    // Simple: nothing to set up, only say how the big screen is made when it is joined.
    return s.on && s.displays.length >= 2 ? <div className="hint">{t('span.simpleNote', { n: s.displays.length })}</div> : null
  }

  const save = async (patch: Partial<SpanSettings>) => {
    setError('')
    try {
      setInfo(await spanApi.save(patch))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const lineup = async (on: boolean) => {
    try {
      setInfo(on ? await spanApi.setLineup(true) : await spanApi.hideLineup())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const byId = (id: number) => info.displays.find((d) => d.id === id)
  const name = (d: SpanDisplay) => `${d.label} (${d.width} × ${d.height})`
  const slots = s.layout === 'grid' ? 4 : Math.max(2, s.displays.length)
  const slotName = (i: number) => (s.layout === 'grid' ? t(GRID_SLOTS[i]) : t('span.pro.slot', { n: i + 1 }))
  const names = Array.from({ length: slots }, (_, i) => {
    const d = byId(s.displays[i])
    return d ? d.label : ''
  })

  /** Put a display in a slot; if it was in another slot, the two swap. */
  const choose = (slot: number, id: number) => {
    const list = [...s.displays]
    const was = list.indexOf(id)
    if (was >= 0 && slot < list.length) [list[was], list[slot]] = [list[slot], list[was]]
    else if (was >= 0) return
    else if (slot < list.length) list[slot] = id
    else list.push(id)
    void save({ displays: list })
  }
  const move = (i: number, by: number) => {
    const list = [...s.displays]
    const j = i + by
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    const nudge = [...s.nudge]
    ;[nudge[i], nudge[j]] = [nudge[j], nudge[i]]
    void save({ displays: list, nudge })
  }
  const remove = (i: number) => {
    void save({ displays: s.displays.filter((_, k) => k !== i), nudge: s.nudge.filter((_, k) => k !== i), overlap: s.overlap.filter((_, k) => k !== Math.min(i, s.overlap.length - 1)) })
  }
  const setOverlap = (i: number, v: number) => {
    const overlap = Array.from({ length: joinCount(s.layout, s.displays.length) }, (_, k) => s.overlap[k] ?? 0)
    overlap[i] = v
    void save({ overlap })
  }
  const setNudge = (i: number, axis: 'x' | 'y', v: number) => {
    const nudge = s.displays.map((_, k) => ({ ...(s.nudge[k] ?? { x: 0, y: 0 }) }))
    nudge[i][axis] = v
    void save({ nudge })
  }

  const enough = s.layout === 'grid' ? s.displays.length === 4 : s.displays.length >= 2
  const chosen = s.displays.map(byId).filter((d): d is SpanDisplay => !!d)
  const differ = chosen.some((d) => d.width !== chosen[0].width || d.height !== chosen[0].height)
  const joins = joinCount(s.layout, s.displays.length)
  const label = (i: number) => (s.layout === 'grid' ? '' : String(i + 1))

  return (
    <section aria-labelledby="span-title">
      <h2 id="span-title" style={{ margin: '12px 0 0', fontSize: 15 }}>
        {t('span.pro.title')}
      </h2>
      <div className="hint">{t('span.pro.hint')}</div>
      <label style={check}>
        <input type="checkbox" checked={s.on} onChange={(e) => void save({ on: e.target.checked })} /> {t('span.pro.on')}
      </label>
      {info.test ? <div className="hint">{t('span.pro.test')}</div> : null}
      {s.on ? (
        <>
          <div role="radiogroup" aria-label={t('span.pro.layout')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="hint">{t('span.pro.layout')}</span>
            {(['row', 'grid'] as const).map((l) => (
              <button key={l} role="radio" aria-checked={s.layout === l} className={`btn ${s.layout === l ? 'blue' : ''}`} onClick={() => void save({ layout: l })}>
                {t(l === 'row' ? 'span.pro.row' : 'span.pro.grid')}
              </button>
            ))}
          </div>

          <div className="hint">{t('span.pro.screens')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${s.layout === 'grid' ? 2 : slots}, minmax(0, 1fr))`, gap: 10, alignItems: 'end' }}>
            {Array.from({ length: slots }, (_, i) => {
              const id = s.displays[i]
              const here = id !== undefined ? byId(id) : undefined
              return (
                <div key={i} className="field" style={{ gap: 4 }}>
                  <span>{slotName(i)}</span>
                  <select className="select" aria-label={slotName(i)} value={id ?? ''} disabled={i > s.displays.length} onChange={(e) => e.target.value && choose(i, Number(e.target.value))}>
                    <option value="">{t('span.pro.pick')}</option>
                    {id !== undefined && !here ? <option value={id}>{t('span.pro.notHere', { id })}</option> : null}
                    {info.displays.map((d) => {
                      const used = d.usedBy === 'operator' ? 'span.pro.usedOperator' : d.usedBy === 'singers' ? 'span.pro.usedSingers' : d.usedBy === 'stream' ? 'span.pro.usedStream' : null
                      return (
                        <option key={d.id} value={d.id} disabled={!!used && d.id !== id}>
                          {used ? t(used, { name: name(d) }) : name(d)}
                        </option>
                      )
                    })}
                  </select>
                  {s.layout === 'row' && id !== undefined ? (
                    <span style={{ display: 'flex', gap: 4 }}>
                      <button className="btn" title={t('span.pro.left')} aria-label={t('span.pro.left')} disabled={i === 0} onClick={() => move(i, -1)}>
                        ◀
                      </button>
                      <button className="btn" title={t('span.pro.right')} aria-label={t('span.pro.right')} disabled={i >= s.displays.length - 1} onClick={() => move(i, 1)}>
                        ▶
                      </button>
                      {s.displays.length > 2 ? (
                        <button className="btn" onClick={() => remove(i)}>
                          {t('span.pro.remove')}
                        </button>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
          {s.layout === 'row' && s.displays.length >= 2 && s.displays.length < SPAN_MAX ? (
            <AddSlot info={info} onPick={(id) => choose(s.displays.length, id)} />
          ) : null}

          {!enough ? (
            <div className="hint" style={{ color: 'var(--chorus)' }}>
              {t(s.layout === 'grid' ? 'span.pro.needFour' : 'span.pro.needMore')}
            </div>
          ) : (
            <div className="hint" role="status" style={{ color: info.missing.length ? 'var(--chorus)' : 'var(--ok)' }}>
              {info.missing.length ? t('span.pro.missing', { n: info.missing.length }) : t('span.pro.joined')}
            </div>
          )}
          {differ ? (
            <div className="hint" style={{ color: 'var(--chorus)' }}>
              {t('span.pro.sizesDiffer')}
            </div>
          ) : null}

          <SpanDiagram settings={s} tile={info.tile} missing={info.missing} names={names} />

          <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>{t('span.pro.words')}</h3>
          <div role="radiogroup" aria-label={t('span.pro.words')} style={{ display: 'grid', gap: 6 }}>
            {WORDS.map((w) => (
              <label key={w.id} style={check}>
                <input type="radio" name="span-words" checked={s.words === w.id} onChange={() => void save({ words: w.id })} />
                <span>
                  {t(w.label)} <span className="hint">· {t(w.hint)}</span>
                </span>
              </label>
            ))}
          </div>

          <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>{t('span.pro.blend')}</h3>
          <div className="hint">{t('span.pro.blendHint')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {Array.from({ length: joins }, (_, i) => (
              <label key={i} className="field">
                {s.layout === 'grid' ? t(i === 0 ? 'span.pro.overlapAcross' : 'span.pro.overlapDown') : t('span.pro.overlapJoin', { a: label(i), b: label(i + 1) })}
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={Math.floor((s.layout === 'grid' && i === 1 ? info.tile.height : info.tile.width) / 2)}
                  step={2}
                  value={s.overlap[i] ?? 0}
                  onChange={(e) => setOverlap(i, Number(e.target.value))}
                />
              </label>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <label className="field">
              {t('span.pro.gamma', { n: s.gamma.toFixed(1) })}
              <input type="range" min={1} max={3} step={0.1} value={s.gamma} onChange={(e) => void save({ gamma: Number(e.target.value) })} style={accent} />
              <span className="hint">{t('span.pro.gammaHint')}</span>
            </label>
            <label className="field">
              {t('span.pro.blackLift', { n: s.blackLift })}
              <input type="range" min={0} max={MAX_BLACK_LIFT} step={1} value={s.blackLift} onChange={(e) => void save({ blackLift: Number(e.target.value) })} style={accent} />
              <span className="hint">{t('span.pro.blackLiftHint')}</span>
            </label>
          </div>

          <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>{t('span.pro.nudge')}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className={`btn ${info.lineup ? 'on' : ''}`} aria-pressed={info.lineup} disabled={!enough} onClick={() => void lineup(!info.lineup)}>
              {info.lineup ? t('span.pro.lineupHide') : t('span.pro.lineup')}
            </button>
            <span className="hint">{t('span.pro.lineupHint')}</span>
          </div>
          <div className="hint">{t('span.pro.nudgeHint')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
            {s.displays.map((_, i) => (
              <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'end' }}>
                <label className="field" style={{ flex: 1 }}>
                  {t('span.pro.nudgeX', { name: slotName(i) })}
                  <input className="input" type="number" min={-MAX_NUDGE} max={MAX_NUDGE} value={s.nudge[i]?.x ?? 0} onChange={(e) => setNudge(i, 'x', Number(e.target.value))} />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  {t('span.pro.nudgeY')}
                  <input className="input" type="number" min={-MAX_NUDGE} max={MAX_NUDGE} value={s.nudge[i]?.y ?? 0} onChange={(e) => setNudge(i, 'y', Number(e.target.value))} />
                </label>
              </div>
            ))}
          </div>
          {info.test ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => void spanApi.testScreens(Math.max(0, info.displays.length - 1)).then(setInfo)}>
                {t('span.pro.testUnplug')}
              </button>
              <button className="btn" onClick={() => void spanApi.testScreens(4).then(setInfo)}>
                {t('span.pro.testReplug')}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      {error ? (
        <div className="hint" role="alert" style={{ color: 'var(--bad)' }}>
          {error}
        </div>
      ) : null}
    </section>
  )
}

/** "+ Add a screen": a picker for one more display at the end of the row. */
function AddSlot({ info, onPick }: { info: SpanInfo; onPick(id: number): void }) {
  const { t } = useUi()
  const free = info.displays.filter((d) => !info.settings.displays.includes(d.id) && !d.usedBy)
  if (!free.length) return null
  return (
    <label className="field" style={{ maxWidth: 280 }}>
      {t('span.pro.add')}
      <select className="select" value="" onChange={(e) => e.target.value && onPick(Number(e.target.value))}>
        <option value="">{t('span.pro.pick')}</option>
        {free.map((d) => (
          <option key={d.id} value={d.id}>
            {`${d.label} (${d.width} × ${d.height})`}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Its button(s) in the top bar: only while the line-up picture is showing, so it is never forgotten on. */
export function SpanToolbar() {
  const { t } = useUi()
  const [on, setOn] = useState(false)
  useEffect(() => {
    void window.zamar.displays.status().then((s) => setOn(!!s.span?.lineup))
    return window.zamar.displays.onChange((s) => setOn(!!s.span?.lineup))
  }, [])
  if (!on) return null
  return (
    <div className="topbtn">
      <button className="btn" style={{ borderColor: 'var(--chorus)', color: 'var(--chorus)' }} title={t('span.lineupOnHint')} onClick={() => void spanApi.hideLineup().then(() => setOn(false))}>
        {t('span.lineupOn')}
      </button>
    </div>
  )
}

/** The screen status line in the top bar while screens are joined. */
export function SpanScreenNote({ status }: { status: DisplayStatus }) {
  const { t } = useUi()
  const span = status.span
  if (!span) return null
  if (!status.projectorOn) return <>{t('screen.off')}</>
  if (span.missing > 0) return <span style={{ color: 'var(--chorus)' }}>{t('span.missing', { n: span.missing })}</span>
  return <>{t('span.note', { n: span.screens })}</>
}
