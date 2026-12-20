import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_LOGO, type LogoSettings, type PresentItem } from '../src/shared/types'
import { logoBox, logoShows } from '../src/shared/logo'
import { LiveController } from '../src/main/live'

const stage = { width: 1920, height: 1080 }
const withFile: LogoSettings = { ...DEFAULT_LOGO, file: 'logo.png' }

describe('church logo', () => {
  it('does not show until a logo is added', () => {
    expect(logoShows(DEFAULT_LOGO, 'song')).toBe(false)
    expect(logoShows(withFile, 'song')).toBe(true)
  })

  it('follows the per-kind switches', () => {
    expect(logoShows({ ...withFile, onBible: false }, 'bible')).toBe(false)
    expect(logoShows({ ...withFile, onBible: false }, 'song')).toBe(true)
    expect(logoShows({ ...withFile, onClear: false }, 'empty')).toBe(false)
    expect(logoShows({ ...withFile, show: false }, 'song')).toBe(false)
  })

  it('sits in the chosen corner and keeps words clear of it', () => {
    const br = logoBox({ ...withFile, position: 'br', size: 'm' }, stage)
    expect(br.vertical).toBe('bottom')
    expect(br.horizontal).toBe('right')
    expect(br.height).toBe(108)
    expect(br.reserveBottom).toBeGreaterThan(br.height)
    expect(br.reserveTop).toBe(0)
    const tc = logoBox({ ...withFile, position: 'tc', size: 'l' }, stage)
    expect(tc.vertical).toBe('top')
    expect(tc.horizontal).toBe('center')
    expect(tc.reserveTop).toBeGreaterThan(tc.height)
    expect(tc.reserveBottom).toBe(0)
  })

  it('keeps opacity in a visible range', () => {
    expect(logoBox({ ...withFile, opacity: 0 }, stage).opacity).toBe(0.2)
    expect(logoBox({ ...withFile, opacity: 250 }, stage).opacity).toBe(1)
  })
})

describe('logo screen', () => {
  const item: PresentItem = { ref: { kind: 'song', songId: 1 }, title: 'T', subtitle: '', slides: [{ label: 'V1', content: { kind: 'song', text: 'a' } }, { label: 'V2', content: { kind: 'song', text: 'b' } }] } as PresentItem
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-live-')), 'live-state.json')

  it('turns off when a slide is shown, and swaps with the blank screen', () => {
    const live = new LiveController(file)
    live.show(item, 0, null)
    live.setLogo(true)
    expect(live.state.logo).toBe(true)
    live.setBlack(true)
    expect(live.state.logo).toBe(false)
    live.setLogo(true)
    expect(live.state.black).toBe(false)
    live.step(1)
    expect(live.state.logo).toBe(false)
    expect(live.state.index).toBe(1)
  })

  it('comes back after a restart', () => {
    const a = new LiveController(file)
    a.show(item, 1, null)
    a.setLogo(true)
    const b = new LiveController(file)
    expect(b.restore()).toBe(true)
    expect(b.state.logo).toBe(true)
  })
})
