/**
 * How the Zamar window itself is coloured. Never the slides: those have their own look in Settings.
 *  - system: light or dark, whichever the computer is set to, and it follows when that changes
 *  - light / dark: always that one
 *  - contrast: pure black and white with strong outlines
 */
export type Look = 'system' | 'light' | 'dark' | 'contrast'

/** In the order they are offered in Settings. */
export const LOOKS: readonly Look[] = ['system', 'light', 'dark', 'contrast']

/** What Zamar uses until somebody chooses: the dark look it has always had. */
export const DEFAULT_LOOK: Look = 'dark'

/** Anything that is not one of the four looks (an old or damaged setting) becomes the usual one. */
export function cleanLook(value: unknown): Look {
  return LOOKS.includes(value as Look) ? (value as Look) : DEFAULT_LOOK
}

/**
 * What the computer is told, so that menus and the window's own frame match.
 * High contrast is built on the dark look.
 */
export function nativeSource(look: Look): 'system' | 'light' | 'dark' {
  return look === 'system' || look === 'light' ? look : 'dark'
}

/** The look that is really drawn, once "same as the computer" is worked out. */
export function shownLook(look: Look, computerIsDark: boolean): ShownLook {
  return look === 'system' ? (computerIsDark ? 'dark' : 'light') : look
}

/** The colour a window has before its page is drawn, so that it never flashes the wrong way. */
export function windowBackground(computerIsDark: boolean): string {
  return computerIsDark ? '#101217' : '#eef0f4'
}

/** The look really drawn: the page carries it as data-look, and the stylesheets key off it. */
export type ShownLook = Exclude<Look, 'system'>

export interface LookApi {
  /** What was chosen in Settings. */
  get(): Promise<Look>
  set(look: Look): Promise<Look>
  /** What to draw right now, known before the first screen is drawn. */
  shown(): ShownLook
  /** Called when that changes: a new choice, or the computer went light or dark. Returns "stop listening". */
  onShown(cb: (look: ShownLook) => void): () => void
}
