import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, LOOKS, cleanLook, nativeSource, shownLook, windowBackground } from '../src/shared/look'
import { WORDS } from '../src/shared/words'

const css = (file: string) => fs.readFileSync(path.join(__dirname, '../src/renderer/operator', file), 'utf8')
/** The names of the colours a block of CSS sets. */
const names = (block: string) => [...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]).sort()

describe('the look of the Zamar window', () => {
  it('offers the computer\'s look, light, dark and high contrast, each with its words', () => {
    expect(LOOKS).toEqual(['system', 'light', 'dark', 'contrast'])
    for (const l of LOOKS) expect(WORDS).toHaveProperty(`look.${l}`)
  })

  it('stays dark until somebody chooses, and for an old or damaged setting', () => {
    expect(DEFAULT_LOOK).toBe('dark')
    expect(cleanLook(undefined)).toBe('dark')
    expect(cleanLook('')).toBe('dark')
    expect(cleanLook('purple')).toBe('dark')
    expect(cleanLook('contrast')).toBe('contrast')
    expect(cleanLook('light')).toBe('light')
    expect(cleanLook('system')).toBe('system')
  })

  it('tells the computer light, dark or to decide; high contrast is built on dark', () => {
    expect(nativeSource('system')).toBe('system')
    expect(nativeSource('light')).toBe('light')
    expect(nativeSource('dark')).toBe('dark')
    expect(nativeSource('contrast')).toBe('dark')
  })

  it('follows the computer only when asked to', () => {
    expect(shownLook('system', true)).toBe('dark')
    expect(shownLook('system', false)).toBe('light')
    expect(shownLook('light', true)).toBe('light')
    expect(shownLook('dark', false)).toBe('dark')
    expect(shownLook('contrast', false)).toBe('contrast')
  })

  it('opens the window in the right colour so it never flashes', () => {
    expect(windowBackground(true)).toBe('#101217')
    expect(windowBackground(false)).toBe('#eef0f4')
  })

  it('gives the light look every colour the dark look has', () => {
    const dark = names(css('styles.css').match(/:root \{([^}]*)\}/)![1])
    const light = names(css('look.css').match(/:root\[data-look='light'\] \{([^}]*)\}/)![1])
    expect(dark.length).toBeGreaterThan(30)
    expect(light).toEqual(dark)
  })

})
