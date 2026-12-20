// Shapes shared by every transition (how one slide gives way to the next)
// and every word effect (how words arrive on a slide).
//
// A transition or effect is plain data plus one pure function: given how far
// along it is (0 to 1), it returns the CSS for that moment. One animation loop
// in src/renderer/common/TransitionLayer.tsx applies those styles, so adding a
// new one never needs new CSS or a new component.

export type Dir = 'left' | 'right' | 'up' | 'down' | 'in' | 'out' | 'horizontal' | 'vertical'

export type Ease = 'linear' | 'smooth' | 'gentle' | 'snap'

/** CSS for one layer at one moment. Anything left out is reset. */
export interface LayerStyle {
  opacity?: number
  transform?: string
  /** Where transforms turn around, e.g. "left center". */
  transformOrigin?: string
  clipPath?: string
  /** A full CSS mask value (image, position, size, repeat). */
  mask?: string
  /** Show everything except what the mask covers. */
  maskInverted?: boolean
  filter?: string
  /** Hide the back of a layer that has been turned around in 3D. */
  hideBack?: boolean
}

export interface FrameContext {
  dir: Dir
  /** Size of the layer in pixels, for effects that need real distances. */
  width: number
  height: number
}

export interface TransitionFrame {
  /** The slide that is leaving. */
  out: LayerStyle
  /** The slide that is arriving. */
  in: LayerStyle
  /** Draw the arriving slide above the leaving one (the default) or below it. */
  inOnTop?: boolean
  /** 3D depth in pixels for the two layers' parent; needed by 3D turns. */
  perspective?: number
  /** A plain colour washed over both layers, e.g. the white of a flash. */
  overlay?: { background: string; opacity: number }
}

export type TransitionGroup = 'subtle' | 'exciting' | 'dynamic'

export interface TransitionDef {
  id: string
  group: TransitionGroup
  /** Offered in Simple mode too. */
  simple?: true
  /** Directions it can run in; the first is the default. None = no choice. */
  directions?: Dir[]
  /** p runs from 0 (only the old slide) to 1 (only the new one), already eased. */
  frame(p: number, ctx: FrameContext): TransitionFrame
  /** Smart move: lines found on both slides glide to their new places (see renderer/common/smartMove.ts). */
  smart?: true
}

/** Entrance = how words arrive; emphasis = they arrive, then catch the eye; path = they travel in along a line or curve. */
export type EffectKind = 'entrance' | 'emphasis' | 'path'

export interface EffectDef {
  id: string
  /** Which list it is shown under. Left out = entrance. */
  kind?: EffectKind
  /** Offered in Simple mode too. */
  simple?: true
  /** The entrance: p = 0 is before the words arrive, p = 1 is the words at rest. Leaving plays it backwards. */
  frame(p: number, ctx: FrameContext): LayerStyle
}

/** One chosen transition with its options. */
export interface TransitionSpec {
  id: string
  dir: Dir
  /** Milliseconds, 100 to 5000. */
  duration: number
  ease: Ease
}

export type RevealBy = 'all' | 'line' | 'word'

/** How the words of a new slide arrive. */
export interface WordEffectSpec {
  /** 'none' = the words simply follow the words transition. */
  id: string
  by: RevealBy
  /** Milliseconds each piece takes to arrive. */
  duration: number
  /** Milliseconds between one piece starting and the next. */
  stagger: number
  /** Wait for the operator to press Next before each line (only with by: 'line'). */
  onClick: boolean
}

export interface TransitionSettings {
  /** Used when the background or a full-screen picture or video changes. */
  background: TransitionSpec
  /** Used when the words change. */
  words: TransitionSpec
  effect: WordEffectSpec
  /** Fall back to a plain fade if this computer cannot keep up. */
  fallback: boolean
}
