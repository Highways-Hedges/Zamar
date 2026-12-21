import { useRef, useState, type PointerEvent } from 'react'
import type { WordKey } from '../../shared/words'
import { DEFAULT_CUSTOM_PATH, EFFECT_ACCENT, MAX_PATH_POINTS, MIN_PATH_POINTS, canRepeat, pathPoint, type EffectDef, type PathPoint, type WordEffectSpec } from '../../shared/transitions'
import { useUi } from './ui'

const REPEATS: (number | 'next')[] = [1, 2, 3, 5, 10, 'next']

interface Props {
  fx: WordEffectSpec
  def: EffectDef | null
  setFx(patch: Partial<WordEffectSpec>): void
}

/** The extra choices some word effects have: repeat, colour, and a path to draw. */
export function EffectOptions({ fx, def, setFx }: Props) {
  const { t } = useUi()
  if (!def) return null
  const repeat = canRepeat(def)
  if (!repeat && !def.colored && def.id !== 'pathCustom') return null
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
      {repeat ? (
        <label className="field">
          {t('trs.repeat')}
          <select className="select" value={String(fx.repeat ?? 1)} onChange={(e) => setFx({ repeat: e.target.value === 'next' ? 'next' : Number(e.target.value) })}>
            {REPEATS.map((r) => (
              <option key={r} value={String(r)}>
                {r === 'next' ? t('trs.repeatNext') : r === 1 ? t('trs.repeatOnce') : t('trs.repeatTimes', { n: r })}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {def.colored ? (
        <div className="field">
          {t('trs.color')}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="color" aria-label={t('trs.color')} value={fx.color ?? EFFECT_ACCENT} onChange={(e) => setFx({ color: e.target.value.toUpperCase() })} style={{ width: 44, height: 30, padding: 0, border: 'none', background: 'none' }} />
            {fx.color && fx.color !== EFFECT_ACCENT ? (
              <button className="linkbtn" onClick={() => setFx({ color: undefined })}>
                {t('trs.colorDefault')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {def.id === 'pathCustom' ? <PathEditor points={fx.path ?? DEFAULT_CUSTOM_PATH} onChange={(path) => setFx({ path })} /> : null}
    </div>
  )
}

const W = 320
const H = 180

/** A small slide where the church drags 2 to 5 dots; the words travel along the curve through them. */
export function PathEditor({ points, onChange }: { points: PathPoint[]; onChange(p: PathPoint[]): void }) {
  const { t } = useUi()
  const [draft, setDraft] = useState<PathPoint[] | null>(null)
  const drag = useRef<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const pts = draft ?? points
  const curve = Array.from({ length: 49 }, (_, i) => pathPoint(pts, i / 48, false, W / H))
    .map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`)
    .join(' ')

  const at = (e: PointerEvent): PathPoint => {
    const r = svg.current!.getBoundingClientRect()
    const c = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000
    return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]
  }
  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    const next = pts.slice()
    next[drag.current] = at(e)
    setDraft(next)
  }
  const drop = () => {
    if (drag.current === null) return
    drag.current = null
    if (draft) onChange(draft)
    setDraft(null)
  }
  const add = () => {
    if (pts.length >= MAX_PATH_POINTS) return
    // A new dot half way along the last stretch, so the end stays where it is.
    const a = pts[pts.length - 2]
    const b = pts[pts.length - 1]
    onChange([...pts.slice(0, -1), [(a[0] + b[0]) / 2, Math.max(0, Math.min(1, (a[1] + b[1]) / 2 - 0.15))], b])
  }
  const remove = () => {
    if (pts.length > MIN_PATH_POINTS) onChange([...pts.slice(0, -2), pts[pts.length - 1]])
  }

  return (
    <div className="field" style={{ gap: 6 }}>
      {t('trs.path')}
      <svg
        ref={svg}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        style={{ background: '#0B1A2E', border: '1px solid #333A48', borderRadius: 6, touchAction: 'none', cursor: drag.current === null ? 'default' : 'grabbing' }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <polyline points={curve} fill="none" stroke="#8FA3BF" strokeWidth={2} strokeDasharray="5 4" />
        {pts.map(([x, y], i) => {
          const end = i === pts.length - 1
          return (
            <circle
              key={i}
              role="button"
              aria-label={t('trs.pathPoint', { n: i + 1 })}
              cx={x * W}
              cy={y * H}
              r={end ? 9 : 7}
              fill={end ? EFFECT_ACCENT : '#FFFFFF'}
              stroke="#0B1A2E"
              strokeWidth={2}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                drag.current = i
                ;(e.target as Element).setPointerCapture?.(e.pointerId)
                setDraft(pts.slice())
              }}
            />
          )
        })}
      </svg>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="btn" style={{ padding: '4px 8px', fontSize: 12 }} disabled={pts.length >= MAX_PATH_POINTS} onClick={add}>
          {t('trs.pathAdd')}
        </button>
        <button className="btn" style={{ padding: '4px 8px', fontSize: 12 }} disabled={pts.length <= MIN_PATH_POINTS} onClick={remove}>
          {t('trs.pathRemove')}
        </button>
        <button className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => onChange(DEFAULT_CUSTOM_PATH)}>
          {t('trs.pathReset')}
        </button>
      </div>
      <div className="hint" style={{ maxWidth: W }}>
        {t('trs.pathHint' as WordKey)}
      </div>
    </div>
  )
}
