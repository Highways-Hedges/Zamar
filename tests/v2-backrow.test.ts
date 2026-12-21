import { describe, expect, it } from 'vitest'
import {
  backRowWidthPx,
  capHeight,
  checkReadability,
  cleanRoom,
  defaultUnit,
  eyesightBlurPx,
  fromMetres,
  isTestPattern,
  neededFontPx,
  nextPattern,
  NO_PATTERN,
  parseLength,
  PATTERN_TIMEOUT,
  screenHeight,
  showLength,
  toMetres,
  type PatternState
} from '../src/shared/v2/backrow'

const HD = { width: 1920, height: 1080 }

describe('units', () => {
  it('uses feet in the US and metres elsewhere', () => {
    expect(defaultUnit('US')).toBe('ft')
    expect(defaultUnit('us')).toBe('ft')
    expect(defaultUnit('GB')).toBe('m')
    expect(defaultUnit('NG')).toBe('m')
    expect(defaultUnit('')).toBe('m')
    expect(defaultUnit(null)).toBe('m')
  })

  it('converts feet and metres both ways', () => {
    expect(toMetres(10, 'ft')).toBeCloseTo(3.048)
    expect(toMetres(4, 'm')).toBe(4)
    expect(fromMetres(3.048, 'ft')).toBeCloseTo(10)
    expect(fromMetres(toMetres(37, 'ft'), 'ft')).toBeCloseTo(37)
  })

  it('reads typed lengths, including a decimal comma, and refuses nonsense', () => {
    expect(parseLength('4.5', 'm')).toBe(4.5)
    expect(parseLength(' 4,5 ', 'm')).toBe(4.5)
    expect(parseLength('50', 'ft')).toBeCloseTo(15.24)
    expect(parseLength('', 'm')).toBeNull()
    expect(parseLength('abc', 'm')).toBeNull()
    expect(parseLength('-2', 'm')).toBeNull()
    expect(parseLength('0.1', 'm')).toBeNull()
    expect(parseLength('5000', 'm')).toBeNull()
  })

  it('shows lengths in the chosen unit, rounded', () => {
    expect(showLength(null, 'm')).toBe('')
    expect(showLength(4, 'm')).toBe('4')
    expect(showLength(15.24, 'ft')).toBe('50')
    expect(showLength(3.333, 'm')).toBe('3.3')
  })

  it('cleans saved room settings', () => {
    expect(cleanRoom(null, 'ft')).toEqual({ screenWidth: null, backRow: null, unit: 'ft', blur: true })
    expect(cleanRoom({ screenWidth: 3, backRow: 'x', unit: 'm', blur: false }, 'ft')).toEqual({ screenWidth: 3, backRow: null, unit: 'm', blur: false })
    expect(cleanRoom({ screenWidth: -1, backRow: 1e9 }, 'm').screenWidth).toBeNull()
  })
})

describe('back-row readability rule', () => {
  it('works out the picture height from its width and shape', () => {
    expect(screenHeight(3.2, HD)).toBeCloseTo(1.8)
    expect(screenHeight(4, { width: 1024, height: 768 })).toBeCloseTo(3)
  })

  it('1 inch of capital height per 10 feet is comfortable, 1 per 15 feet is the least', () => {
    // A 1.8 m tall picture, back row 30 ft away: comfortable capitals are 3 inches.
    const h = 1.8
    const d = toMetres(30, 'ft')
    const good = neededFontPx(d, h)
    expect(capHeight(good, h)).toBeGreaterThanOrEqual(0.0762 - 1e-9)
    expect(capHeight(good - 1, h)).toBeLessThan(0.0762)
    const min = neededFontPx(d, h, 180)
    expect(capHeight(min, h)).toBeGreaterThanOrEqual(0.0508 - 1e-9)
    expect(min).toBeLessThan(good)
  })

  it('says ok, tight or small', () => {
    const room = { screenWidth: 3.2, backRow: 12 }
    const r = checkReadability(84, room, HD)
    // 12 m / 120 = 10 cm capitals; 0.1 / 0.7 * 1080 / 1.8 = 85.7 -> 86
    expect(r.goodPx).toBe(86)
    expect(r.minPx).toBe(58)
    expect(r.state).toBe('tight')
    expect(checkReadability(90, room, HD).state).toBe('ok')
    expect(checkReadability(50, room, HD).state).toBe('small')
    expect(checkReadability(90, room, HD).letterCm).toBeCloseTo(10.5, 1)
  })

  it('cannot judge until the room is measured', () => {
    expect(checkReadability(84, { screenWidth: null, backRow: 10 }, HD).state).toBe('unknown')
    expect(checkReadability(84, { screenWidth: 3, backRow: null }, HD).state).toBe('unknown')
  })

  it('shows the back-row view at the size it looks from an arm’s length', () => {
    // 3 m wide screen, back row 15 m: from 0.6 m it looks 12 cm wide, about 454 pixels.
    expect(backRowWidthPx({ screenWidth: 3, backRow: 15 })).toBe(454)
    expect(backRowWidthPx({ screenWidth: 3, backRow: null })).toBeNull()
    expect(backRowWidthPx({ screenWidth: 0.5, backRow: 200 })).toBe(24)
    expect(eyesightBlurPx()).toBeGreaterThan(0.5)
    expect(eyesightBlurPx()).toBeLessThan(2)
  })
})

describe('test pattern switching', () => {
  const on: PatternState = { pattern: 'grid', since: 1000 }

  it('shows a pattern only when the big screen is on', () => {
    expect(nextPattern(NO_PATTERN, { type: 'show', pattern: 'bars', now: 5, projectorOn: true })).toEqual({ pattern: 'bars', since: 5 })
    expect(nextPattern(NO_PATTERN, { type: 'show', pattern: 'bars', now: 5, projectorOn: false })).toBe(NO_PATTERN)
    expect(nextPattern(on, { type: 'show', pattern: 'bars', now: 5, projectorOn: false })).toEqual(NO_PATTERN)
  })

  it('switches off by itself when the service goes on', () => {
    for (const type of ['off', 'live', 'overlay', 'projectorOff'] as const) expect(nextPattern(on, { type })).toEqual(NO_PATTERN)
  })

  it('switches off after the time limit, not before', () => {
    expect(nextPattern(on, { type: 'tick', now: 1000 + PATTERN_TIMEOUT - 1 })).toBe(on)
    expect(nextPattern(on, { type: 'tick', now: 1000 + PATTERN_TIMEOUT })).toEqual(NO_PATTERN)
  })

  it('leaves nothing to do when already off', () => {
    expect(nextPattern(NO_PATTERN, { type: 'live' })).toBe(NO_PATTERN)
    expect(nextPattern(NO_PATTERN, { type: 'tick', now: 1e12 })).toBe(NO_PATTERN)
  })

  it('knows its patterns', () => {
    expect(isTestPattern('ladder')).toBe(true)
    expect(isTestPattern('nope')).toBe(false)
    expect(isTestPattern(3)).toBe(false)
  })
})
