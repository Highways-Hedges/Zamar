// An effect for one song or one slide, and the look's accent colour.
//
// The word effect in Settings is for everything. A song, a slide show, typed
// words or a Bible passage can carry its own choice instead: one for the whole
// item and one for single slides (e.g. Typewriter only on the sermon points).
// The choice is small ("which effect, piece by piece how, which colour"); how
// long it takes and the rest still come from Settings, so one place sets the pace.
// Pure logic (tests/next-edit.test.ts).

import { REVEAL_BY, cleanColor, effectDef, type RevealBy, type TransitionSettings, type WordEffectSpec } from '../transitions'
import type { ItemRef, PresentItem, Slide, SlideContent, Theme } from '../types'

/** One own choice. id 'none' = no effect here, even when Settings has one. */
export interface OwnEffect {
  id: string
  by?: RevealBy
  /** Only for effects that recolour words. Left out = the look's accent colour. */
  color?: string
}

/** The own choices of one item. */
export interface ItemFx {
  /** For every slide of the item that has no choice of its own. */
  all?: OwnEffect
  /** For single slides, by slideKey(). */
  slides?: Record<string, OwnEffect>
}

export const MAX_FX_SLIDES = 200

export function cleanOwnEffect(raw: unknown): OwnEffect | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<OwnEffect>
  if (typeof r.id !== 'string') return null
  if (r.id === 'none') return { id: 'none' }
  const def = effectDef(r.id)
  if (!def) return null
  const out: OwnEffect = { id: def.id }
  if (REVEAL_BY.includes(r.by as RevealBy)) out.by = r.by
  const color = def.colored ? cleanColor(r.color) : undefined
  if (color) out.color = color
  return out
}

/** Tidy saved choices; null when nothing is left. */
export function cleanItemFx(raw: unknown): ItemFx | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<ItemFx>
  const out: ItemFx = {}
  const all = cleanOwnEffect(r.all)
  if (all) out.all = all
  if (r.slides && typeof r.slides === 'object') {
    const slides: Record<string, OwnEffect> = {}
    for (const [k, v] of Object.entries(r.slides).slice(0, MAX_FX_SLIDES)) {
      const fx = cleanOwnEffect(v)
      if (fx && k.length <= 80) slides[k] = fx
    }
    if (Object.keys(slides).length) out.slides = slides
  }
  return out.all || out.slides ? out : null
}

/**
 * How a slide is remembered. A song's slides go by their part ("C", "V1 2/3"),
 * so the choice follows the chorus wherever it is sung and survives small edits.
 * Other items go by their place.
 */
export function slideKey(kind: ItemRef['kind'], slide: Pick<Slide, 'label'>, index: number): string {
  return kind === 'song' ? slide.label : String(index + 1)
}

/** Where an item's own choices are kept. */
export type FxHome =
  /** With the song or slide show itself, wherever it is used. */
  | { where: 'library'; kind: 'song' | 'presentation'; id: number }
  /** With this one place in a service list (typed words, Bible passages). */
  | { where: 'list' }
  /** Nowhere: e.g. a Bible passage that is not in a list, or a picture. */
  | null

export function fxHome(ref: ItemRef, inList: boolean): FxHome {
  if (ref.kind === 'song') return { where: 'library', kind: 'song', id: ref.songId }
  if (ref.kind === 'presentation') return { where: 'library', kind: 'presentation', id: ref.presentationId }
  if ((ref.kind === 'text' || ref.kind === 'bible') && inList) return { where: 'list' }
  return null
}

/** Put the choices on the slides of a built item. Only slides with words carry one. */
export function attachFx(item: PresentItem, fx: ItemFx | null): PresentItem {
  if (!fx) return item
  item.slides.forEach((s, i) => {
    if (s.content.kind !== 'song' && s.content.kind !== 'bible') return
    const own = fx.slides?.[slideKey(item.ref.kind, s, i)] ?? fx.all
    if (own) s.content.fx = own
  })
  return item
}

/** The word effect a slide plays: its own choice on top of the one from Settings. */
export function ownEffect(usual: WordEffectSpec, own: OwnEffect | null | undefined): WordEffectSpec {
  if (!own) return usual
  if (own.id === 'none') return { ...usual, id: 'none', onClick: false }
  const def = effectDef(own.id)
  if (!def) return usual
  // Some effects only make sense piece by piece (Typewriter: letter by letter).
  const by = own.by ?? def.by ?? usual.by
  const { color: _c, path: _p, ...rest } = usual
  return {
    ...rest,
    id: def.id,
    by,
    // Letters follow each other quickly, or a long line would take all sermon.
    stagger: by === 'letter' ? Math.min(usual.stagger, 40) : usual.stagger,
    // Without an effect in Settings there is no pace to borrow: use a calm one.
    duration: usual.id === 'none' && usual.duration < 100 ? 500 : usual.duration,
    onClick: usual.onClick && by === 'line',
    ...(own.color ? { color: own.color } : {}),
    ...(def.id === usual.id && usual.path ? { path: usual.path } : {})
  }
}

/** The settings the screens play for this slide. */
export function transitionsFor(usual: TransitionSettings, slide: SlideContent | null | undefined): TransitionSettings {
  const own = slide && (slide.kind === 'song' || slide.kind === 'bible') ? slide.fx : undefined
  return own ? { ...usual, effect: ownEffect(usual.effect, own) } : usual
}

// ---------------------------------------------------------------- accent colour

/** The look's accent colour, or undefined when the church has not picked one (then Zamar's gold is used). */
export function accentOf(theme: Pick<Theme, 'accent'> | null | undefined): string | undefined {
  return cleanColor(theme?.accent)
}

/** Colour effects use the look's accent colour unless the effect has a colour of its own. */
export function withAccent<T extends WordEffectSpec | null>(effect: T, theme: Pick<Theme, 'accent'> | null | undefined): T {
  const accent = accentOf(theme)
  if (!effect || effect.color || !accent) return effect
  return { ...effect, color: accent }
}
