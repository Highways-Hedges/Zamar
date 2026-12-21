// Every transition and word effect Zamar knows, and the church's chosen settings.

import type { Dir, Ease, EffectDef, RevealBy, TransitionDef, TransitionSettings, TransitionSpec, WordEffectSpec } from './types'
import { WAVE1 } from './wave1'
import { EFFECTS1 } from './effects1'
import { WAVE2 } from './wave2'
import { EFFECTS2 } from './effects2'
import { EFFECTS3, cleanColor, cleanRepeat } from './effects3'
import { cleanPath } from './paths'

export * from './types'

/** Wave 1 is the church-useful core; wave 2 is the rest of PowerPoint's list. */
export const TRANSITIONS: TransitionDef[] = [...WAVE1, ...WAVE2]
/** Wave 3 adds letter by letter, restyling emphasis and motion paths. */
export const WORD_EFFECTS: EffectDef[] = [...EFFECTS1, ...EFFECTS2, ...EFFECTS3]

export const MIN_DURATION = 100
export const MAX_DURATION = 5000
export const EASES: Ease[] = ['smooth', 'gentle', 'snap', 'linear']
export const REVEAL_BY: RevealBy[] = ['all', 'line', 'word', 'letter']

export const DEFAULT_TRANSITIONS: TransitionSettings = {
  background: { id: 'fade', dir: 'left', duration: 700, ease: 'smooth' },
  words: { id: 'fade', dir: 'left', duration: 400, ease: 'smooth' },
  effect: { id: 'none', by: 'all', duration: 500, stagger: 120, onClick: false, repeat: 1 },
  fallback: true
}

/** What a slide does when nothing was chosen (thumbnails, old saved frames). */
export const NO_TRANSITIONS: TransitionSettings = {
  background: { id: 'cut', dir: 'left', duration: 0, ease: 'linear' },
  words: { id: 'cut', dir: 'left', duration: 0, ease: 'linear' },
  effect: { id: 'none', by: 'all', duration: 0, stagger: 0, onClick: false },
  fallback: false
}

export function transitionDef(id: string): TransitionDef {
  return TRANSITIONS.find((t) => t.id === id) ?? TRANSITIONS.find((t) => t.id === 'fade')!
}

export function effectDef(id: string): EffectDef | null {
  return WORD_EFFECTS.find((e) => e.id === id) ?? null
}

export function ease(kind: Ease, p: number): number {
  const x = Math.max(0, Math.min(1, p))
  if (kind === 'smooth') return x * x * (3 - 2 * x)
  if (kind === 'gentle') return 1 - (1 - x) ** 3
  if (kind === 'snap') return x < 0.5 ? 8 * x ** 4 : 1 - 8 * (1 - x) ** 4
  return x
}

const clampMs = (v: unknown, fallback: number, min = MIN_DURATION, max = MAX_DURATION) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
}

function cleanSpec(raw: Partial<TransitionSpec> | undefined, fallback: TransitionSpec): TransitionSpec {
  const def = TRANSITIONS.find((t) => t.id === raw?.id)
  if (!def) return { ...fallback }
  const dirs = def.directions ?? []
  const dir: Dir = raw?.dir && dirs.includes(raw.dir) ? raw.dir : (dirs[0] ?? fallback.dir)
  return { id: def.id, dir, duration: clampMs(raw?.duration, fallback.duration), ease: EASES.includes(raw?.ease as Ease) ? (raw!.ease as Ease) : fallback.ease }
}

/** Saved settings made safe: unknown names fall back, numbers stay in range. */
export function cleanTransitions(raw: unknown): TransitionSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TransitionSettings>
  const d = DEFAULT_TRANSITIONS
  const e = (r.effect ?? {}) as Partial<WordEffectSpec>
  const id = e.id && effectDef(e.id) ? e.id : 'none'
  const by: RevealBy = REVEAL_BY.includes(e.by as RevealBy) ? (e.by as RevealBy) : d.effect.by
  return {
    background: cleanSpec(r.background, d.background),
    words: cleanSpec(r.words, d.words),
    effect: {
      id,
      by,
      duration: clampMs(e.duration, d.effect.duration),
      stagger: clampMs(e.stagger, d.effect.stagger, 0, 2000),
      // Line by line on a click only makes sense when there is an effect to play.
      onClick: !!e.onClick && id !== 'none' && by === 'line',
      repeat: cleanRepeat(e.repeat),
      ...(cleanColor(e.color) ? { color: cleanColor(e.color) } : {}),
      ...(cleanPath(e.path) ? { path: cleanPath(e.path) } : {})
    },
    fallback: r.fallback === undefined ? d.fallback : !!r.fallback
  }
}

/** The settings a slow computer falls back to: plain fades, nothing else. */
export function fallbackTransitions(s: TransitionSettings): TransitionSettings {
  const fade = (spec: TransitionSpec): TransitionSpec => (spec.id === 'cut' ? spec : { ...spec, id: 'fade', duration: Math.min(spec.duration, 500) })
  return { ...s, background: fade(s.background), words: fade(s.words), effect: { ...s.effect, id: s.effect.id === 'none' ? 'none' : 'fade' } }
}

export { EFFECT_ACCENT, MAX_REPEAT, canRepeat, cleanColor, cleanRepeat, repeatAt } from './effects3'
export { DEFAULT_CUSTOM_PATH, MAX_PATH_POINTS, MIN_PATH_POINTS, cleanPath, pathOffset, pathPoint } from './paths'
