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
  // Restyling emphasis effects (src/shared/transitions/effects3.ts). Left out = the words' own look.
  /** Text colour. */
  color?: string
  /** A full CSS background value drawn behind the words (underline, highlight). */
  background?: string
  /** Outline around each letter, e.g. "0.04em #F2A33A". */
  textStroke?: string
  /** Font weight; Inter is a variable font, so any number from 100 to 900 works. */
  fontWeight?: number
}

export interface FrameContext {
  dir: Dir
  /** Size of the layer in pixels, for effects that need real distances. */
  width: number
  height: number
  /** Colour for effects that recolour words (Font colour, Underline...). */
  color?: string
  /** A custom motion path: 2 to 5 points across the slide (0 to 1), the last one where the words rest. */
  path?: PathPoint[]
  /** A repeat after the first play: emphasis effects skip their quick fade-in. */
  again?: boolean
}

/** A point on the slide: x and y from 0 (left/top) to 1 (right/bottom). */
export type PathPoint = [number, number]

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
  /** The restyle stays once it has played: the words keep frame(1) instead of going back to their own look. */
  keeps?: true
  /** Uses a colour (ctx.color), so the settings offer a colour choice. */
  colored?: true
  /** Best piece by piece in this unit; choosing it switches the reveal to it. */
  by?: RevealBy
}

/** One chosen transition with its options. */
export interface TransitionSpec {
  id: string
  dir: Dir
  /** Milliseconds, 100 to 5000. */
  duration: number
  ease: Ease
}

export type RevealBy = 'all' | 'line' | 'word' | 'letter'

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
  /** Emphasis effects: play 1 to 10 times, or keep playing until the next slide. Left out = once. */
  repeat?: number | 'next'
  /** Colour for effects that recolour words, e.g. "#F2A33A". Left out = Zamar's gold. */
  color?: string
  /** Points of the custom motion path (effect "pathCustom"). */
  path?: PathPoint[]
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
