import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_TRANSITIONS, TRANSITIONS, WORD_EFFECTS, cleanTransitions, ease, fallbackTransitions, transitionDef, type Dir, type LayerStyle } from '../src/shared/transitions'
import { buildSteps, lineCount } from '../src/shared/transitions/units'
import { WAVE1 } from '../src/shared/transitions/wave1'
import { EFFECTS1 } from '../src/shared/transitions/effects1'
import { dissolveMask, scatter } from '../src/shared/transitions/masks'
import { WORDS } from '../src/shared/words'
import { LiveController } from '../src/main/live'
import type { PresentItem, SlideContent } from '../src/shared/types'

const ctx = (dir: Dir) => ({ dir, width: 1920, height: 1080 })
const sane = (s: LayerStyle, where: string) => {
  for (const [k, v] of Object.entries(s)) {
    if (typeof v === 'number') expect(Number.isFinite(v), `${where} ${k}`).toBe(true)
    if (typeof v === 'string') expect(v, `${where} ${k}`).not.toMatch(/NaN|undefined|Infinity/)
  }
}
/** Nothing in the style moves, hides or cuts the layer. */
const atRest = (s: LayerStyle) =>
  (s.opacity === undefined || s.opacity === 1) &&
  // Two halves of 50% each are the whole layer (doors).
  (!s.mask || s.mask === 'none' || /left \/ 50\.00% 100%|top \/ 100% 50\.00%/.test(s.mask)) &&
  (!s.transform || /^(translate3d\((-?0(\.0+)?(%|px|em)?,? ?){3}\)|scale\(1(\.0+)?\)|scaleX\(1(\.0+)?\)|rotateY\(-?0(\.0+)?deg\)|translateZ\(-?\d+px\) rotate[XY]\(-?0(\.0+)?deg\) translateZ\(\d+px\))$/.test(s.transform)) &&
  (!s.clipPath || /^(inset\(0(\.0+)?%?( 0(\.0+)?%?)*\)|circle\(75(\.0+)?% at center\))$/.test(s.clipPath))

describe('transitions (wave 1)', () => {
  it('has the 23 transitions and 25 word effects of the plan, each named once', () => {
    expect(WAVE1).toHaveLength(23)
    expect(EFFECTS1).toHaveLength(25)
    expect(new Set(TRANSITIONS.map((t) => t.id)).size).toBe(TRANSITIONS.length)
    expect(new Set(WORD_EFFECTS.map((t) => t.id)).size).toBe(WORD_EFFECTS.length)
    expect(WAVE1.filter((t) => t.group === 'subtle')).toHaveLength(12)
    expect(WAVE1.filter((t) => t.group === 'exciting')).toHaveLength(11)
  })

  it('has Simple and Pro words for every transition, effect and direction', () => {
    const keys = Object.keys(WORDS)
    for (const t of TRANSITIONS) {
      expect(keys, t.id).toContain(`tr.${t.id}`)
      for (const d of t.directions ?? []) expect(keys, `${t.id} ${d}`).toContain(`dir.${d}`)
    }
    for (const e of WORD_EFFECTS) expect(keys, e.id).toContain(`fx.${e.id}`)
  })

  it('offers exactly cut, fade and push in Simple mode', () => {
    expect(TRANSITIONS.filter((t) => t.simple).map((t) => t.id)).toEqual(['cut', 'fade', 'push'])
  })

  it('gives clean CSS at every moment, in every direction', () => {
    for (const t of TRANSITIONS)
      for (const dir of t.directions ?? (['left'] as Dir[]))
        for (const p of [0, 0.01, 0.25, 0.5, 0.75, 0.99, 1]) {
          const f = t.frame(p, ctx(dir))
          sane(f.out, `${t.id}/${dir}@${p} out`)
          sane(f.in, `${t.id}/${dir}@${p} in`)
          if (f.overlay) expect(f.overlay.opacity).toBeGreaterThanOrEqual(0)
        }
  })

  it('ends with the new slide whole and in place', () => {
    for (const t of TRANSITIONS)
      for (const dir of t.directions ?? (['left'] as Dir[])) {
        const f = t.frame(1, ctx(dir))
        // Either the new slide is on top and untouched, or the old one is fully gone.
        const outGone = f.out.opacity === 0 || /100(\.0+)?%/.test(f.out.transform ?? '') || /circle\(0|inset\(50/.test(f.out.clipPath ?? '') || / 0(\.00)?% (100%|no-repeat)|100% 0(\.00)?%/.test(f.out.mask ?? '')
        expect(atRest(f.in), `${t.id}/${dir} in: ${JSON.stringify(f.in)}`).toBe(true)
        if (f.inOnTop === false) expect(outGone, `${t.id}/${dir} out: ${JSON.stringify(f.out)}`).toBe(true)
        expect(f.overlay?.opacity ?? 0, t.id).toBe(0)
      }
  })

  it('starts with the old slide whole', () => {
    for (const t of TRANSITIONS)
      for (const dir of t.directions ?? (['left'] as Dir[])) {
        const f = t.frame(0, ctx(dir))
        expect(atRest(f.out), `${t.id}/${dir} out: ${JSON.stringify(f.out)}`).toBe(true)
      }
  })

  it('word effects end with the words at rest', () => {
    for (const e of WORD_EFFECTS) {
      for (const p of [0, 0.3, 0.6, 1]) sane(e.frame(p, ctx('up')), `${e.id}@${p}`)
      const end = e.frame(1, ctx('up'))
      expect(end.opacity ?? 1, e.id).toBe(1)
      expect(end.mask ?? 'none', e.id).toBe('none')
      if (end.transform) expect(end.transform, e.id).toMatch(/^(perspective\(1200px\) )?(translate3d\(0, -?0\.0000(em|px|%), 0\)|scale\(1\.0000\)( rotate\(-?0\.0000deg\))?|scaleX\(1\.0000\)|rotateY\(0\.0000deg\))$/)
      if (end.clipPath) expect(end.clipPath, e.id).toMatch(/^(inset\(0(\.0000%)?( 0(\.0000%)?)*\)|circle\(75\.0000% at center\)|polygon\(.*)$/)
    }
  })

  it('eases from 0 to 1 without leaving that range', () => {
    for (const k of ['linear', 'smooth', 'gentle', 'snap'] as const) {
      expect(ease(k, 0)).toBe(0)
      expect(ease(k, 1)).toBe(1)
      expect(ease(k, -2)).toBe(0)
      expect(ease(k, 3)).toBe(1)
      let last = 0
      for (let p = 0; p <= 1; p += 0.05) {
        const v = ease(k, p)
        expect(v).toBeGreaterThanOrEqual(last - 1e-9)
        last = v
      }
    }
  })

  it('dissolve shows more squares as it goes on, the same way every time', () => {
    expect(scatter(5)).toBe(scatter(5))
    const count = (m: string) => (m.match(/%3Crect/g) ?? []).length
    expect(count(dissolveMask(0))).toBe(0)
    expect(count(dissolveMask(0.5))).toBeGreaterThan(count(dissolveMask(0.25)))
    expect(dissolveMask(1)).toBe('none')
  })

  it('makes saved settings safe', () => {
    expect(cleanTransitions(null)).toEqual(DEFAULT_TRANSITIONS)
    const c = cleanTransitions({ words: { id: 'nonsense' }, background: { id: 'cube', dir: 'sideways', duration: 99999, ease: 'x' }, effect: { id: 'flyIn', by: 'word', onClick: true, stagger: -5 } })
    expect(c.words).toEqual(DEFAULT_TRANSITIONS.words)
    expect(c.background).toEqual({ id: 'cube', dir: 'left', duration: 5000, ease: 'smooth' })
    // Waiting for a click only goes with line by line.
    expect(c.effect).toMatchObject({ id: 'flyIn', by: 'word', onClick: false, stagger: 0 })
    expect(cleanTransitions({ effect: { id: 'none', by: 'line', onClick: true } }).effect.onClick).toBe(false)
    expect(transitionDef('gone').id).toBe('fade')
  })

  it('falls back to plain fades on a slow computer, but leaves a cut alone', () => {
    const f = fallbackTransitions(cleanTransitions({ words: { id: 'cube', duration: 2000 }, background: { id: 'cut' }, effect: { id: 'bounce', by: 'word' } }))
    expect(f.words).toMatchObject({ id: 'fade', duration: 500 })
    expect(f.background.id).toBe('cut')
    expect(f.effect.id).toBe('fade')
  })
})

describe('lines that wait for a press of Next', () => {
  const song = (text: string): SlideContent => ({ kind: 'song', text })
  const onClick = cleanTransitions({ effect: { id: 'fade', by: 'line', onClick: true } }).effect
  const item: PresentItem = {
    ref: { kind: 'song', songId: 1 },
    title: 'Test',
    subtitle: '',
    slides: [
      { label: 'Verse 1', content: song('one\ntwo\nthree') },
      { label: 'Verse 2', content: song('only') },
      { label: 'Verse 3', content: song('a\nb') }
    ]
  }

  it('counts lines and steps', () => {
    expect(lineCount(song('a\nb\nc'))).toBe(3)
    expect(lineCount({ kind: 'bible', reference: 'x', footer: '', chunks: [{ chapter: 1, verse: 1, text: 'a' }, { chapter: 1, verse: 2, text: 'b' }] })).toBe(2)
    expect(lineCount({ kind: 'image', file: 'a.jpg' })).toBe(0)
    expect(buildSteps(song('a\nb\nc'), onClick)).toBe(3)
    expect(buildSteps(song('a'), onClick)).toBe(0)
    expect(buildSteps(song('a\nb'), DEFAULT_TRANSITIONS.effect)).toBe(0)
  })

  it('Next shows a line at a time, then the next slide; Previous goes back the same way', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-live-')), 'live.json')
    const live = new LiveController(file, (s) => buildSteps(s, onClick))
    live.show(item, 0, null)
    expect(live.state).toMatchObject({ index: 0, build: 1 })
    live.step(1)
    live.step(1)
    expect(live.state).toMatchObject({ index: 0, build: 3 })
    live.step(1)
    expect(live.state.index).toBe(1)
    expect(live.state.build).toBeUndefined()
    live.step(1)
    expect(live.state).toMatchObject({ index: 2, build: 1 })
    live.step(-1)
    expect(live.state.index).toBe(1)
    live.step(-1)
    // Coming back shows the whole slide, and Previous then hides a line at a time.
    expect(live.state).toMatchObject({ index: 0, build: 3 })
    live.step(-1)
    expect(live.state).toMatchObject({ index: 0, build: 2 })
    // A restart comes back on the same line.
    const again = new LiveController(file, (s) => buildSteps(s, onClick))
    again.restore()
    expect(again.state).toMatchObject({ index: 0, build: 2 })
  })

  it('without the setting, Next simply changes slide', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-live-')), 'live.json')
    const live = new LiveController(file)
    live.show(item, 0, null)
    expect(live.state.build).toBeUndefined()
    live.step(1)
    expect(live.state.index).toBe(1)
  })
})

describe('transitions wave 2', () => {
  it('adds the rest of the transitions and word effects', async () => {
    const { WAVE2 } = await import('../src/shared/transitions/wave2')
    const { EFFECTS2 } = await import('../src/shared/transitions/effects2')
    expect(WAVE2).toHaveLength(26)
    expect(EFFECTS2).toHaveLength(34)
    expect(TRANSITIONS).toHaveLength(49)
    expect(WAVE2.filter((t) => t.group === 'dynamic')).toHaveLength(7)
    expect(WAVE2.filter((t) => t.smart).map((t) => t.id)).toEqual(['smartMove'])
    expect(EFFECTS2.every((e) => e.kind)).toBe(true)
    expect(EFFECTS2.filter((e) => e.kind === 'entrance')).toHaveLength(13)
    expect(EFFECTS2.filter((e) => e.kind === 'emphasis')).toHaveLength(14)
    expect(EFFECTS2.filter((e) => e.kind === 'path')).toHaveLength(7)
  })

  it('draws every moment of every wave 2 transition without bad numbers', async () => {
    const { WAVE2 } = await import('../src/shared/transitions/wave2')
    for (const t of WAVE2)
      for (const dir of t.directions ?? [undefined])
        for (let p = 0; p <= 1.0001; p += 0.05) {
          const f = t.frame(Math.min(1, p), { dir, width: 1920, height: 1080 } as never)
          expect(JSON.stringify(f), `${t.id} at ${p}`).not.toMatch(/NaN|Infinity|undefined/)
        }
  })
})
