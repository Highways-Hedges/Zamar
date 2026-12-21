// Version 2 "backrow" feature: can the back row read the words, and test
// patterns for setting up the big screen. Shapes and plain logic shared by the
// main process, the windows and the tests. No Electron here.
//
// The readability rule. Signage and AV guidance (the old "4-6-8" screen rule,
// AVIXA's DISCAS for text you need to read, ADA-style sign tables) comes down to
// the angle a letter fills in the eye. The rule worship teams use most is
// "1 inch of capital-letter height for every 10 feet to the farthest seat"
// for comfortable reading, and "1 inch per 15 feet" as the least that can be
// read at all. Song words are read while singing, often by older eyes, so
// Zamar aims for the comfortable rule:
//   good:     capital height >= distance / 120   (1 in per 10 ft, about 8 mm per metre)
//   readable: capital height >= distance / 180   (1 in per 15 ft, about 5.6 mm per metre)
// Capital letters are about 0.7 of the font size for the fonts Zamar offers
// (Inter 0.73, Arial 0.72, Georgia 0.69).

import type { StageSize } from '../types'

export type DistanceUnit = 'm' | 'ft'

/** The room, as measured by the church. Lengths are kept in metres; unit is only how they are shown. */
export interface RoomSettings {
  /** Width of the picture on the screen (not the screen's frame), in metres; null until entered. */
  screenWidth: number | null
  /** Distance from the screen to the back row, in metres; null until entered. */
  backRow: number | null
  unit: DistanceUnit
  /** Soften the back-row view a little, as typical eyesight sees it. */
  blur: boolean
}

export const M_PER_FT = 0.3048

/** Countries that measure rooms in feet. Everywhere else: metres. */
const FEET_COUNTRIES = ['US', 'LR', 'MM']

export function defaultUnit(country: string | null | undefined): DistanceUnit {
  return FEET_COUNTRIES.includes(String(country ?? '').toUpperCase()) ? 'ft' : 'm'
}

export function toMetres(value: number, unit: DistanceUnit): number {
  return unit === 'ft' ? value * M_PER_FT : value
}

export function fromMetres(metres: number, unit: DistanceUnit): number {
  return unit === 'ft' ? metres / M_PER_FT : metres
}

/** A length for a text box: one decimal place, no trailing ".0". */
export function showLength(metres: number | null, unit: DistanceUnit): string {
  if (metres === null) return ''
  return String(Math.round(fromMetres(metres, unit) * 10) / 10)
}

/** Read what the person typed ("4.5", "4,5", " 15 ") as metres, or null when it is not a sensible length. */
export function parseLength(text: string, unit: DistanceUnit): number | null {
  const n = Number(String(text).trim().replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return null
  const m = toMetres(n, unit)
  return m >= 0.3 && m <= 300 ? m : null
}

export function cleanRoom(raw: unknown, fallbackUnit: DistanceUnit): RoomSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RoomSettings>
  const len = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0.3 && v <= 300 ? v : null)
  return {
    screenWidth: len(r.screenWidth),
    backRow: len(r.backRow),
    unit: r.unit === 'ft' || r.unit === 'm' ? r.unit : fallbackUnit,
    blur: r.blur !== false
  }
}

/** Capital letters' height as a share of the font size. */
export const CAP_HEIGHT = 0.7
/** Distance divided by this = comfortable capital height (1 inch per 10 feet). */
export const GOOD_RATIO = 120
/** Distance divided by this = the smallest readable capital height (1 inch per 15 feet). */
export const MIN_RATIO = 180

/** The picture's height in metres, from its width and the screen's shape. */
export function screenHeight(width: number, stage: StageSize): number {
  return (width * stage.height) / stage.width
}

/** How tall capital letters are on the wall, in metres, for a font size given on a 1080-pixel-tall screen. */
export function capHeight(fontPx: number, pictureHeight: number): number {
  return (fontPx / 1080) * pictureHeight * CAP_HEIGHT
}

/** The font size (on a 1080-pixel-tall screen) whose capitals are distance/ratio tall. */
export function neededFontPx(distance: number, pictureHeight: number, ratio = GOOD_RATIO): number {
  return Math.ceil(((distance / ratio / CAP_HEIGHT) * 1080) / pictureHeight)
}

export type ReadabilityState = 'ok' | 'tight' | 'small' | 'unknown'

export interface Readability {
  /** ok = comfortable; tight = readable but small; small = too small; unknown = room not measured. */
  state: ReadabilityState
  /** The font size for comfortable reading. */
  goodPx: number
  /** The smallest font size that can still be read. */
  minPx: number
  /** Capital letters' height on the wall, in centimetres. */
  letterCm: number
}

/** Is a font size big enough for the back row? */
export function checkReadability(fontPx: number, room: Pick<RoomSettings, 'screenWidth' | 'backRow'>, stage: StageSize): Readability {
  if (!room.screenWidth || !room.backRow || !stage.width || !stage.height) return { state: 'unknown', goodPx: 0, minPx: 0, letterCm: 0 }
  const h = screenHeight(room.screenWidth, stage)
  const goodPx = neededFontPx(room.backRow, h, GOOD_RATIO)
  const minPx = neededFontPx(room.backRow, h, MIN_RATIO)
  const letterCm = Math.round(capHeight(fontPx, h) * 1000) / 10
  const state: ReadabilityState = fontPx >= goodPx ? 'ok' : fontPx >= minPx ? 'tight' : 'small'
  return { state, goodPx, minPx, letterCm }
}

/** How far the person is assumed to sit from their own computer screen (an arm's length). */
export const EYE_DISTANCE = 0.6
/** CSS pixels per metre: browsers lay out 96 pixels to the inch. */
export const PX_PER_M = 96 / 0.0254

/**
 * The width, in pixels on this computer, at which the big screen looks the same size
 * from an arm's length as the real one does from the back row.
 */
export function backRowWidthPx(room: Pick<RoomSettings, 'screenWidth' | 'backRow'>): number | null {
  if (!room.screenWidth || !room.backRow) return null
  return Math.max(24, Math.round(room.screenWidth * (EYE_DISTANCE / room.backRow) * PX_PER_M))
}

/** A little softness for ordinary eyesight (about 20/30: 1.5 minutes of arc), in pixels at an arm's length. */
export function eyesightBlurPx(): number {
  return Math.round(EYE_DISTANCE * Math.tan(((1.5 / 60) * Math.PI) / 180) * PX_PER_M * 10) / 10
}

// ---------------------------------------------------------------- test patterns

export const TEST_PATTERNS = ['grid', 'bars', 'grey', 'edges', 'circle', 'ladder', 'white', 'black', 'red', 'green', 'blue'] as const
export type TestPatternId = (typeof TEST_PATTERNS)[number]

export function isTestPattern(v: unknown): v is TestPatternId {
  return typeof v === 'string' && (TEST_PATTERNS as readonly string[]).includes(v)
}

/** A test pattern switches itself off after this long, in case it is forgotten. */
export const PATTERN_TIMEOUT = 10 * 60 * 1000

export interface PatternState {
  pattern: TestPatternId | null
  /** When it went on, for the time limit. */
  since: number
}

export const NO_PATTERN: PatternState = { pattern: null, since: 0 }

/**
 * What happens to the test pattern. It is never saved, and anything that means
 * "the service is going on" takes it off the big screen at once.
 */
export type PatternEvent =
  | { type: 'show'; pattern: TestPatternId; now: number; projectorOn: boolean }
  /** The Turn off button, or the Settings window closed. */
  | { type: 'off' }
  /** A slide, black, logo or clear was chosen. */
  | { type: 'live' }
  /** A countdown or message was started. */
  | { type: 'overlay' }
  /** The big screen window closed. */
  | { type: 'projectorOff' }
  | { type: 'tick'; now: number }

export function nextPattern(s: PatternState, e: PatternEvent): PatternState {
  switch (e.type) {
    case 'show':
      if (!e.projectorOn || !isTestPattern(e.pattern)) return s.pattern ? NO_PATTERN : s
      return { pattern: e.pattern, since: e.now }
    case 'tick':
      return s.pattern && e.now - s.since >= PATTERN_TIMEOUT ? NO_PATTERN : s
    default:
      return s.pattern ? NO_PATTERN : s
  }
}

/** What the main window may ask of this feature (window.zamar.v2.backrow). */
export interface BackrowApi {
  room(): Promise<RoomSettings>
  setRoom(patch: Partial<RoomSettings>): Promise<RoomSettings>
  onRoom(cb: (r: RoomSettings) => void): () => void
  /** The test pattern on the big screen now, or null. */
  pattern(): Promise<TestPatternId | null>
  /** Put a test pattern on the big screen (refused while the Sunday lock is on). */
  setPattern(id: TestPatternId): Promise<TestPatternId | null>
  /** Take the test pattern off the big screen. Always allowed. */
  patternOff(): Promise<void>
  onPattern(cb: (p: TestPatternId | null) => void): () => void
}
