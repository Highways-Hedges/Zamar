import { useEffect, useState } from 'react'
import type { Theme } from '../../shared/types'
import type { WordKey } from '../../shared/words'
import { EASES, MAX_DURATION, MIN_DURATION, REVEAL_BY, TRANSITIONS, WORD_EFFECTS, effectDef, transitionDef, type EffectKind, type TransitionGroup, type TransitionSettings, type TransitionSpec } from '../../shared/transitions'
import { SlideView } from '../common/SlideView'
import { EffectOptions } from './EffectOptions'
import { useUi } from './ui'
import { useSlow, useTransitions } from './useExtras'

const GROUPS: TransitionGroup[] = ['subtle', 'exciting', 'dynamic']
const EFFECT_KINDS: EffectKind[] = ['entrance', 'emphasis', 'path']
const KIND_WORD: Record<EffectKind, WordKey> = { entrance: 'fxk.entrance', emphasis: 'fxk.emphasis', path: 'fxk.path' }
const GROUP_WORD: Record<TransitionGroup, WordKey> = { subtle: 'trs.groupSubtle', exciting: 'trs.groupExciting', dynamic: 'trs.groupDynamic' }
const EASE_WORD = { smooth: 'trs.easeSmooth', gentle: 'trs.easeGentle', snap: 'trs.easeSnap', linear: 'trs.easeLinear' } as const
const BY_WORD = { all: 'trs.byAll', line: 'trs.byLine', word: 'trs.byWord', letter: 'trs.byLetter' } as const
/** Letters are small: a long wait between them would make a line take ages. */
const LETTER_STAGGER = 40
const SPEEDS: [WordKey, number][] = [
  ['trs.quick', 300],
  ['trs.normal', 600],
  ['trs.slow', 1200]
]
const seconds = (ms: number) => (ms / 1000).toFixed(1)
const accent = { accentColor: 'var(--live)' }

interface Props {
  theme: Theme
  stage: { width: number; height: number }
  backgroundUrl: string | null
}

/** Settings for how slides change: a short choice in Simple, the full gallery in Pro. */
export function TransitionSettingsSection({ theme, stage, backgroundUrl }: Props) {
  const { t, pro, logoFrame } = useUi()
  const [tr, save] = useTransitions()
  const slow = useSlow()
  // The preview flips between two sample slides; `side` says which one is up.
  const [side, setSide] = useState(0)
  const [dark, setDark] = useState(false)
  const replay = (what: 'words' | 'background') => {
    if (what === 'background') setDark((d) => !d)
    else setSide((s) => s + 1)
  }
  // Keep the preview moving so the choice can be judged without clicking.
  useEffect(() => {
    const id = setInterval(() => setSide((s) => s + 1), Math.max(2600, tr.words.duration + tr.effect.duration + 1800))
    return () => clearInterval(id)
  }, [tr.words.duration, tr.effect.duration])

  const set = (patch: Partial<TransitionSettings>, show: 'words' | 'background' = 'words') => {
    save({ ...tr, ...patch })
    setTimeout(() => replay(show), 60)
  }

  const preview = (
    <div style={{ width: 420, maxWidth: '100%', flex: 'none', borderRadius: 8, overflow: 'hidden', lineHeight: 0, border: '1px solid var(--line2)' }}>
      <SlideView
        slide={{ kind: 'song', text: side % 2 ? t('trs.sample2') : t('trs.sample1') }}
        theme={dark ? { ...theme, background: '#2A1330', backgroundImage: null, backgroundVideo: null } : theme}
        backgroundUrl={dark ? null : backgroundUrl}
        logo={logoFrame}
        stage={stage}
        fit
        transitions={tr}
      />
    </div>
  )

  const slowNote = slow ? (
    <div className="hint" role="status" style={{ color: 'var(--chorus)' }}>
      {t('trs.slowNote')}{' '}
      <button className="linkbtn" onClick={() => void window.zamar.transitions.retry()}>
        {t('trs.retry')}
      </button>
    </div>
  ) : null

  if (!pro) {
    // Simple: one choice for everything, three speeds.
    const current = tr.effect.id === 'none' && tr.words.id === tr.background.id && ['cut', 'fade', 'push'].includes(tr.words.id) ? tr.words.id : ''
    const choose = (id: string) => {
      const spec = (old: TransitionSpec, ms: number): TransitionSpec => ({ ...old, id, dir: 'left', duration: ms })
      const ms = tr.words.duration
      set({ words: spec(tr.words, ms), background: spec(tr.background, Math.round(ms * 1.3)), effect: { ...tr.effect, id: 'none', onClick: false } })
    }
    const speed = (ms: number) => set({ words: { ...tr.words, duration: ms }, background: { ...tr.background, duration: Math.round(ms * 1.3) } })
    return (
      <>
        <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('trs.title')}</h2>
        <div className="hint">{t('trs.simpleHint')}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label={t('trs.title')}>
          {(
            [
              ['cut', 'trs.none'],
              ['fade', 'trs.fade'],
              ['push', 'trs.slide']
            ] as [string, WordKey][]
          ).map(([id, key]) => (
            <button key={id} role="radio" aria-checked={current === id} className={`btn ${current === id ? 'on' : ''}`} onClick={() => choose(id)}>
              {t(key)}
            </button>
          ))}
          <span style={{ width: 12 }} />
          {tr.words.id !== 'cut'
            ? SPEEDS.map(([key, ms]) => (
                <button key={key} aria-pressed={tr.words.duration === ms} className={`btn ${tr.words.duration === ms ? 'blue' : ''}`} onClick={() => speed(ms)}>
                  {t(key)}
                </button>
              ))
            : null}
        </div>
        {preview}
        {slowNote}
        <div className="hint">{t('trs.moreInPro')}</div>
      </>
    )
  }

  const gallery = (which: 'words' | 'background') => {
    const spec = tr[which]
    const def = transitionDef(spec.id)
    const change = (patch: Partial<TransitionSpec>) => set({ [which]: { ...spec, ...patch } }, which)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {GROUPS.map((g) => {
          const list = TRANSITIONS.filter((x) => x.group === g)
          if (!list.length) return null
          return (
            <div key={g} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="hint" style={{ width: 62 }}>
                {t(GROUP_WORD[g])}
              </span>
              {list.map((x) => (
                <button
                  key={x.id}
                  aria-pressed={spec.id === x.id}
                  className={`btn ${spec.id === x.id ? 'on' : ''}`}
                  style={{ padding: '5px 9px', fontSize: 12 }}
                  onClick={() => change({ id: x.id, dir: x.directions?.includes(spec.dir) ? spec.dir : (x.directions?.[0] ?? spec.dir), duration: spec.id === 'cut' ? 600 : spec.duration })}
                >
                  {t(`tr.${x.id}` as WordKey)}
                </button>
              ))}
            </div>
          )
        })}
        {spec.id !== 'cut' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, alignItems: 'end' }}>
            {def.directions ? (
              <label className="field">
                {t('trs.direction')}
                <select className="select" value={spec.dir} onChange={(e) => change({ dir: e.target.value as TransitionSpec['dir'] })}>
                  {def.directions.map((d) => (
                    <option key={d} value={d}>
                      {t(`dir.${d}` as WordKey)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span />
            )}
            <label className="field">
              {t('trs.duration', { n: seconds(spec.duration) })}
              <input type="range" min={MIN_DURATION} max={MAX_DURATION} step={100} value={spec.duration} onChange={(e) => change({ duration: Number(e.target.value) })} style={accent} />
            </label>
            <label className="field">
              {t('trs.ease')}
              <select className="select" value={spec.ease} onChange={(e) => change({ ease: e.target.value as TransitionSpec['ease'] })}>
                {EASES.map((x) => (
                  <option key={x} value={x}>
                    {t(EASE_WORD[x])}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
      </div>
    )
  }

  const fx = tr.effect
  const setFx = (patch: Partial<TransitionSettings['effect']>) => set({ effect: { ...fx, ...patch } })
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('trs.title')}</h2>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {preview}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn" onClick={() => replay('words')}>
            ▶ {t('trs.words')}
          </button>
          <button className="btn" onClick={() => replay('background')}>
            ▶ {t('trs.background')}
          </button>
        </div>
      </div>
      {slowNote}
      <div className="label">{t('trs.words')}</div>
      <div className="hint">{t('trs.wordsHint')}</div>
      {gallery('words')}
      <div className="label" style={{ marginTop: 6 }}>
        {t('trs.background')}
      </div>
      <div className="hint">{t('trs.backgroundHint')}</div>
      {gallery('background')}
      <div className="label" style={{ marginTop: 6 }}>
        {t('trs.effect')}
      </div>
      <div className="hint">{t('trs.effectHint')}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {EFFECT_KINDS.map((kind, k) => (
          <div key={kind} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="hint" style={{ width: 62 }}>
              {t(KIND_WORD[kind])}
            </span>
            {k === 0 ? (
              <button aria-pressed={fx.id === 'none'} className={`btn ${fx.id === 'none' ? 'on' : ''}`} style={{ padding: '5px 9px', fontSize: 12 }} onClick={() => setFx({ id: 'none', onClick: false })}>
                {t('fx.none')}
              </button>
            ) : null}
            {WORD_EFFECTS.filter((x) => (x.kind ?? 'entrance') === kind).map((x) => (
              <button key={x.id} aria-pressed={fx.id === x.id} className={`btn ${fx.id === x.id ? 'on' : ''}`} style={{ padding: '5px 9px', fontSize: 12 }} onClick={() => setFx(x.by ? { id: x.id, by: x.by, onClick: false, stagger: x.by === 'letter' ? Math.min(fx.stagger, LETTER_STAGGER) : fx.stagger } : { id: x.id })}>
                {t(`fx.${x.id}` as WordKey)}
              </button>
            ))}
          </div>
        ))}
      </div>
      {fx.id !== 'none' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, alignItems: 'end' }}>
            <label className="field">
              {t('trs.by')}
              <select className="select" value={fx.by} onChange={(e) => setFx({ by: e.target.value as typeof fx.by, onClick: e.target.value === 'line' ? fx.onClick : false, ...(e.target.value === 'letter' ? { stagger: Math.min(fx.stagger, LETTER_STAGGER) } : {}) })}>
                {REVEAL_BY.map((b) => (
                  <option key={b} value={b}>
                    {t(BY_WORD[b])}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('trs.effectDuration', { n: seconds(fx.duration) })}
              <input type="range" min={MIN_DURATION} max={3000} step={100} value={fx.duration} onChange={(e) => setFx({ duration: Number(e.target.value) })} style={accent} />
            </label>
            {fx.by !== 'all' ? (
              <label className="field">
                {t('trs.stagger', { n: (fx.stagger / 1000).toFixed(2) })}
                <input type="range" min={0} max={1000} step={20} value={fx.stagger} onChange={(e) => setFx({ stagger: Number(e.target.value) })} style={accent} />
              </label>
            ) : (
              <span />
            )}
          </div>
          <EffectOptions fx={fx} def={effectDef(fx.id)} setFx={setFx} />
          {fx.by === 'line' ? (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="checkbox" checked={fx.onClick} onChange={(e) => setFx({ onClick: e.target.checked })} /> {t('trs.onClick')}
              </label>
              <div className="hint">{t('trs.onClickHint')}</div>
            </>
          ) : null}
        </>
      ) : null}
      <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={tr.fallback} onChange={(e) => save({ ...tr, fallback: e.target.checked })} /> {t('trs.fallback')}
      </label>
    </>
  )
}
