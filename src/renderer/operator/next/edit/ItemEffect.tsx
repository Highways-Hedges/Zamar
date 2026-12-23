// "Effect" beside an item's title: a word effect for this one song (or slide
// show, typed words, Bible passage), and for single slides of it.
// Rules: src/shared/next/edit-fx.ts.
import { useEffect, useMemo, useState } from 'react'
import type { ItemRef, PresentItem, SlideContent, Theme } from '../../../../shared/types'
import { EFFECT_ACCENT, REVEAL_BY, WORD_EFFECTS, effectDef, type EffectDef, type EffectKind, type RevealBy } from '../../../../shared/transitions'
import { accentOf, fxHome, slideKey, transitionsFor, type ItemFx, type OwnEffect } from '../../../../shared/next/edit-fx'
import { isLockedError } from '../../../../shared/safety'
import { refusedNeed } from '../../../../shared/later/roles-rules'
import type { WordKey } from '../../../../shared/words'
import { SlideView } from '../../../common/SlideView'
import { useTransitions } from '../../useExtras'
import { useUi } from '../../ui'

interface FxAnswer {
  where: 'library' | 'list' | null
  fx: ItemFx | null
}

const call = <T,>(ch: string, ...args: unknown[]) => window.zamar.next.call(ch, ...args) as Promise<T>

const KINDS: EffectKind[] = ['entrance', 'emphasis', 'path']
const KIND_WORD: Record<EffectKind, WordKey> = { entrance: 'fxk.entrance', emphasis: 'fxk.emphasis', path: 'fxk.path' }
const BY_WORD: Record<RevealBy, WordKey> = { all: 'trs.byAll', line: 'trs.byLine', word: 'trs.byWord', letter: 'trs.byLetter' }

interface Props {
  ref_: ItemRef
  /** The item's place in today's list, when it was picked from there. */
  serviceItemId: number | null
}

/** The button; it shows a dot when the item already has a choice of its own. */
export function ItemEffect({ ref_, serviceItemId }: Props) {
  const { t } = useUi()
  const [answer, setAnswer] = useState<FxAnswer | null>(null)
  const [open, setOpen] = useState(false)
  const possible = !!fxHome(ref_, serviceItemId !== null)
  const refKey = JSON.stringify(ref_)

  useEffect(() => {
    let live = true
    // The old answer stays until the new one arrives: saving a choice rebuilds the item, and the window must not blink shut.
    if (possible) void call<FxAnswer>('edit2:fx:get', ref_, serviceItemId).then((a) => live && setAnswer(a))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey, serviceItemId, possible])

  if (!possible || !answer?.where) return null
  return (
    <>
      <button className="btn" data-edit="fx" title={t('edit.fx.buttonHint')} onClick={() => setOpen(true)}>
        {t('edit.fx.button')}
        {answer.fx ? <span style={{ color: 'var(--live)', marginLeft: 6 }}>●</span> : null}
      </button>
      {open ? <EffectDialog ref_={ref_} serviceItemId={serviceItemId} answer={answer} onAnswer={setAnswer} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function EffectDialog({ ref_, serviceItemId, answer, onAnswer, onClose }: Props & { answer: FxAnswer; onAnswer(a: FxAnswer): void; onClose(): void }) {
  const { t, pro } = useUi()
  const [item, setItem] = useState<PresentItem | null>(null)
  const [theme, setTheme] = useState<Theme | null>(null)
  const [usual] = useTransitions()
  const [note, setNote] = useState('')
  // Which row the small screen plays, and a number that goes up to play it again.
  const [shown, setShown] = useState<string>('')
  const [plays, setPlays] = useState(0)
  const fx = answer.fx ?? {}

  useEffect(() => {
    void window.zamar.items.build(ref_).then(setItem)
    void window.zamar.settings.theme().then(setTheme)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows = useMemo(
    () =>
      (item?.slides ?? [])
        .map((s, i) => ({ key: slideKey(ref_.kind, s, i), label: s.label, content: s.content }))
        .filter((r): r is { key: string; label: string; content: Extract<SlideContent, { kind: 'song' | 'bible' }> } => r.content.kind === 'song' || r.content.kind === 'bible')
        // A song's chorus comes round several times: one row for it.
        .filter((r, i, all) => all.findIndex((x) => x.key === r.key) === i),
    [item, ref_.kind]
  )

  const save = async (next: ItemFx, show: string) => {
    setNote('')
    try {
      const a = answer.where === 'library' ? await call<FxAnswer>('edit2:fx:putLibrary', ref_, next) : await call<FxAnswer>('edit2:fx:putList', ref_, serviceItemId, next)
      onAnswer(a)
      setShown(show)
      setPlays((n) => n + 1)
    } catch (e) {
      if (isLockedError(e)) setNote(t('edit.fx.locked'))
      else if (refusedNeed(e)) setNote(t('edit.fx.refused'))
      else throw e
    }
  }
  const setAll = (own: OwnEffect | null) => {
    const { all: _a, ...rest } = fx
    void save(own ? { ...rest, all: own } : rest, '')
  }
  const setSlide = (key: string, own: OwnEffect | null) => {
    const slides = { ...(fx.slides ?? {}) }
    if (own) slides[key] = own
    else delete slides[key]
    void save({ ...fx, slides }, key)
  }

  const nameOf = (id: string) => (id === 'none' ? t('edit.fx.none') : t(`fx.${id}` as WordKey))
  const wholeName = fx.all ? nameOf(fx.all.id) : nameOf(usual.effect.id)
  const firstLine = (c: SlideContent) => (c.kind === 'song' ? c.text.split('\n').find((l) => l.trim()) ?? '' : c.kind === 'bible' ? c.reference : '')

  // The small screen: the chosen row's slide (or the first one for "whole item"), with its effect.
  const playRow = rows.find((r) => r.key === shown) ?? rows[0]
  const playOwn = playRow ? (fx.slides?.[playRow.key] ?? fx.all) : undefined
  const playContent: SlideContent | null = playRow ? { ...playRow.content, fx: playOwn } : null
  const bg = theme?.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('edit.fx.title', { title: item?.title ?? '' })}>
      <div className="modal" style={{ width: 'min(860px, 100%)' }}>
        <div className="modalhead">
          <h1>{t('edit.fx.title', { title: item?.title ?? '' })}</h1>
          {answer.fx ? (
            <button className="btn" onClick={() => void save({}, '')}>
              {t('edit.fx.clear')}
            </button>
          ) : null}
          <button className="btn primary" onClick={onClose}>
            {t('done')}
          </button>
        </div>
        <div className="hint">{t(answer.where === 'library' ? 'edit.fx.introLibrary' : 'edit.fx.introList')}</div>
        {note ? (
          <div className="notice" role="alert">
            {note}
          </div>
        ) : null}
        <div className="split">
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: '1 1 420px', minWidth: 0 }}>
            <Row
              label={t('edit.fx.whole')}
              sub=""
              own={fx.all}
              emptyName={t('edit.fx.usual', { name: nameOf(usual.effect.id) })}
              pro={pro}
              accent={accentOf(theme) ?? EFFECT_ACCENT}
              onChange={setAll}
              onPlay={() => {
                setShown('')
                setPlays((n) => n + 1)
              }}
            />
            {rows.length > 1 ? (
              <>
                <h2 style={{ margin: '8px 0 0', fontSize: 14 }}>{t('edit.fx.slides')}</h2>
                <div className="hint">{t('edit.fx.slidesHint')}</div>
                {rows.map((r) => (
                  <Row
                    key={r.key}
                    label={r.label}
                    sub={firstLine(r.content)}
                    own={fx.slides?.[r.key]}
                    emptyName={t('edit.fx.asWhole', { name: wholeName })}
                    pro={pro}
                    accent={accentOf(theme) ?? EFFECT_ACCENT}
                    onChange={(own) => setSlide(r.key, own)}
                    onPlay={() => {
                      setShown(r.key)
                      setPlays((n) => n + 1)
                    }}
                  />
                ))}
              </>
            ) : null}
          </section>
          <section style={{ flex: '0 0 300px', width: 300, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {theme && playContent ? (
              <div style={{ borderRadius: 8, overflow: 'hidden', lineHeight: 0, border: '1px solid var(--line2)', position: 'sticky', top: 0 }}>
                <SlideView key={`${shown}/${plays}`} slide={playContent} theme={theme} backgroundUrl={bg} stage={{ width: 1920, height: 1080 }} fit transitions={transitionsFor(usual, playContent)} />
              </div>
            ) : null}
            {playRow ? <div className="hint">{playRow.label}</div> : null}
          </section>
        </div>
      </div>
    </div>
  )
}

interface RowProps {
  label: string
  sub: string
  own: OwnEffect | undefined
  /** The words for "no choice of its own". */
  emptyName: string
  pro: boolean
  accent: string
  onChange(own: OwnEffect | null): void
  onPlay(): void
}

function Row({ label, sub, own, emptyName, pro, accent, onChange, onPlay }: RowProps) {
  const { t } = useUi()
  const def: EffectDef | null = own && own.id !== 'none' ? effectDef(own.id) : null
  // Simple shows the few plain effects, plus whatever is already chosen.
  const offered = WORD_EFFECTS.filter((x) => pro || x.simple || x.id === 'typewriter' || x.id === own?.id)
  return (
    <div className="svc" style={{ border: '1px solid var(--line)', flexWrap: 'wrap', gap: 8 }}>
      <div style={{ flex: '1 1 120px', minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        {sub ? <div className="hint ellipsis">{sub}</div> : null}
      </div>
      <select
        className="select"
        style={{ padding: '6px 8px', fontSize: 13, maxWidth: 290 }}
        aria-label={`${label}: ${t('edit.fx.button')}`}
        value={own?.id ?? ''}
        onChange={(e) => onChange(e.target.value ? { id: e.target.value } : null)}
      >
        <option value="">{emptyName}</option>
        <option value="none">{t('edit.fx.none')}</option>
        {KINDS.map((kind) => {
          const list = offered.filter((x) => (x.kind ?? 'entrance') === kind)
          if (!list.length) return null
          return (
            <optgroup key={kind} label={t(KIND_WORD[kind])}>
              {list.map((x) => (
                <option key={x.id} value={x.id}>
                  {t(`fx.${x.id}` as WordKey)}
                </option>
              ))}
            </optgroup>
          )
        })}
      </select>
      {pro && own && def ? (
        <select
          className="select"
          style={{ padding: '6px 8px', fontSize: 13 }}
          aria-label={`${label}: ${t('edit.fx.by')}`}
          value={own.by ?? ''}
          onChange={(e) => {
            const { by: _b, ...rest } = own
            onChange(e.target.value ? { ...rest, by: e.target.value as RevealBy } : rest)
          }}
        >
          <option value="">{t('edit.fx.byUsual')}</option>
          {REVEAL_BY.map((b) => (
            <option key={b} value={b}>
              {t(BY_WORD[b])}
            </option>
          ))}
        </select>
      ) : null}
      {pro && own && def?.colored ? (
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input
            type="color"
            aria-label={`${label}: ${t('edit.fx.color')}`}
            value={own.color ?? (accent.length === 4 ? accent.replace(/[0-9A-F]/gi, (c) => c + c) : accent)}
            onChange={(e) => onChange({ ...own, color: e.target.value.toUpperCase() })}
            style={{ width: 36, height: 28, padding: 0, border: 'none', background: 'none' }}
          />
          {own.color ? (
            <button
              className="linkbtn"
              style={{ fontSize: 12 }}
              onClick={() => {
                const { color: _c, ...rest } = own
                onChange(rest)
              }}
            >
              {t('edit.fx.colorAccent')}
            </button>
          ) : null}
        </span>
      ) : null}
      <button className="iconbtn" title={t('edit.fx.play')} aria-label={`${label}: ${t('edit.fx.play')}`} onClick={onPlay}>
        ▶
      </button>
    </div>
  )
}
