import { describe, expect, it } from 'vitest'
import { DEFAULT_TRANSITIONS, TRANSITIONS, WORD_EFFECTS, canRepeat, cleanTransitions, effectDef, fallbackTransitions, type FrameContext, type PathPoint } from '../src/shared/transitions'
import { EFFECTS3, EFFECT_ACCENT, cleanColor, cleanRepeat, repeatAt, withAlpha } from '../src/shared/transitions/effects3'
import { DEFAULT_CUSTOM_PATH, PRESET_PATHS, catmullRom, cleanPath, pathOffset, pathPoint, splineAt } from '../src/shared/transitions/paths'
import { letters } from '../src/shared/transitions/units'
import { creditLine, parseUnsplash, searchFree, searchUrl, trackUnsplashDownload, NeedsKeyError, type Fetch } from '../src/main/finder'
import { EMPTY_KEYS } from '../src/shared/types'
import { WORDS } from '../src/shared/words'
import fs from 'node:fs'
import path from 'node:path'

const ctx: FrameContext = { dir: 'up', width: 1920, height: 1080 }
const close = (a: PathPoint, b: PathPoint, eps = 1e-9) => {
  expect(a[0]).toBeCloseTo(b[0], -Math.log10(eps))
  expect(a[1]).toBeCloseTo(b[1], -Math.log10(eps))
}

describe('wave 3 word effects', () => {
  it('adds 13 effects, so 49 transitions and 72 word effects in all, each with words', () => {
    expect(EFFECTS3).toHaveLength(13)
    expect(TRANSITIONS).toHaveLength(49)
    expect(WORD_EFFECTS).toHaveLength(72)
    expect(new Set(WORD_EFFECTS.map((e) => e.id)).size).toBe(72)
    for (const e of EFFECTS3) expect(Object.keys(WORDS), e.id).toContain(`fx.${e.id}`)
    expect(EFFECTS3.filter((e) => e.by === 'letter').map((e) => e.id)).toEqual(['typewriter', 'letterFade', 'letterDrop'])
    expect(EFFECTS3.filter((e) => e.keeps).map((e) => e.id)).toEqual(['underline', 'boldReveal', 'fontColor', 'fillColor', 'lineColor', 'colorWave'])
    expect(EFFECTS3.filter((e) => e.kind === 'path').map((e) => e.id)).toEqual(['pathLoop', 'pathZigzag', 'pathBounceIn', 'pathCustom'])
  })

  it('says the right totals in the help and README', () => {
    const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8')
    expect(readme).toContain('49 ways')
    expect(readme).toContain('72 word effects')
    expect(WORDS['trs.moreInPro'].pro).toContain('72 word effects')
  })

  it('draws every moment without bad numbers, and paths end exactly in place', () => {
    for (const e of EFFECTS3)
      for (let p = 0; p <= 1.0001; p += 0.05) {
        const s = e.frame(Math.min(1, p), { ...ctx, color: '#3366FF', path: [[0.1, 0.1], [0.9, 0.2], [0.5, 0.5]] })
        expect(JSON.stringify(s), `${e.id}@${p}`).not.toMatch(/NaN|Infinity|undefined/)
      }
    for (const e of EFFECTS3.filter((x) => !x.keeps)) expect(e.frame(1, ctx), e.id).toEqual({})
  })

  it('typewriter letters simply appear; letter drop falls from above', () => {
    const tw = effectDef('typewriter')!
    expect(tw.frame(0, ctx).opacity).toBe(0)
    expect(tw.frame(0.5, ctx).opacity).toBe(1)
    expect(effectDef('letterDrop')!.frame(0, ctx).transform).toMatch(/translate3d\(0, -1\.1000em/)
  })

  it('restyling effects use the chosen colour, or gold, and keep their look at the end', () => {
    expect(effectDef('fontColor')!.frame(1, ctx).color).toContain(EFFECT_ACCENT)
    expect(effectDef('fontColor')!.frame(1, { ...ctx, color: '#00ff00' }).color).toContain('#00FF00')
    // A colour that is not a plain hex colour can never reach the CSS.
    expect(effectDef('fontColor')!.frame(1, { ...ctx, color: 'red; background: url(x)' }).color).toContain(EFFECT_ACCENT)
    expect(effectDef('underline')!.frame(1, ctx).background).toMatch(/100\.0000% 0\.08em/)
    expect(effectDef('underline')!.frame(0.12, ctx).background).toMatch(/ 0\.0000% 0\.08em/)
    expect(effectDef('boldReveal')!.frame(1, ctx).fontWeight).toBe(800)
    expect(effectDef('boldReveal')!.frame(0, ctx).fontWeight).toBe(300)
    expect(effectDef('fillColor')!.frame(1, ctx).background).toContain('rgba(242, 163, 58, 0.5000)')
    expect(effectDef('lineColor')!.frame(1, ctx).textStroke).toBe(`0.0450em ${EFFECT_ACCENT}`)
    expect(effectDef('colorWave')!.frame(0.5, ctx).transform).toMatch(/translate3d/)
    expect(effectDef('colorWave')!.frame(1, ctx).transform).toBeUndefined()
    // They fade in first, unless it is a repeat.
    expect(effectDef('underline')!.frame(0, ctx).opacity).toBe(0)
    expect(effectDef('underline')!.frame(0, { ...ctx, again: true }).opacity).toBeUndefined()
  })

  it('reads colours safely', () => {
    expect(cleanColor('#abc')).toBe('#ABC')
    expect(cleanColor(' #12ab34 ')).toBe('#12AB34')
    expect(cleanColor('blue')).toBeUndefined()
    expect(cleanColor(5)).toBeUndefined()
    expect(withAlpha('#fff', 0.25)).toBe('rgba(255, 255, 255, 0.2500)')
  })
})

describe('letter by letter', () => {
  it('splits words into letters, keeping accents and emoji whole', () => {
    expect(letters('Grace')).toEqual(['G', 'r', 'a', 'c', 'e'])
    expect(letters('')).toEqual([])
    // e + combining acute accent is one letter.
    expect(letters('cafe\u0301')).toEqual(['c', 'a', 'f', 'e\u0301'])
    expect(letters('🙏🏽ok')).toEqual(['🙏🏽', 'o', 'k'])
  })

  it('keeps words in joined-up scripts whole', () => {
    expect(letters('سلام')).toEqual(['سلام'])
    expect(letters('नमस्ते')).toEqual(['नमस्ते'])
    expect(letters('ஆண்டவர்')).toEqual(['ஆண்டவர்'])
  })

  it('saves letter as a way to reveal', () => {
    expect(cleanTransitions({ effect: { id: 'typewriter', by: 'letter' } }).effect).toMatchObject({ id: 'typewriter', by: 'letter', onClick: false })
    // Waiting for Next stays a line-by-line thing.
    expect(cleanTransitions({ effect: { id: 'typewriter', by: 'letter', onClick: true } }).effect.onClick).toBe(false)
  })
})

describe('repeat', () => {
  it('is offered for emphasis effects that do not keep a new look', () => {
    expect(canRepeat(effectDef('pulse'))).toBe(true)
    expect(canRepeat(effectDef('teeter'))).toBe(true)
    expect(canRepeat(effectDef('fontColor'))).toBe(false)
    expect(canRepeat(effectDef('fade'))).toBe(false)
    expect(canRepeat(null)).toBe(false)
  })

  it('cleans saved repeats', () => {
    expect(cleanRepeat(undefined)).toBe(1)
    expect(cleanRepeat(3)).toBe(3)
    expect(cleanRepeat(99)).toBe(10)
    expect(cleanRepeat(-2)).toBe(1)
    expect(cleanRepeat('next')).toBe('next')
    expect(cleanRepeat('lots')).toBe(1)
    expect(cleanTransitions(null)).toEqual(DEFAULT_TRANSITIONS)
    expect(cleanTransitions({ effect: { id: 'pulse', repeat: 'next' } }).effect.repeat).toBe('next')
  })

  it('works out which play it is', () => {
    expect(repeatAt(0, 3)).toEqual({ p: 0, cycle: 0, done: false })
    expect(repeatAt(0.5, 1)).toEqual({ p: 0.5, cycle: 0, done: false })
    expect(repeatAt(1, 1)).toEqual({ p: 1, cycle: 0, done: true })
    expect(repeatAt(1.25, 3)).toEqual({ p: 0.25, cycle: 1, done: false })
    expect(repeatAt(3.5, 3)).toEqual({ p: 1, cycle: 2, done: true })
    // Until the next slide never finishes by itself.
    expect(repeatAt(1000.5, 'next')).toEqual({ p: 0.5, cycle: 1000, done: false })
  })

  it('repeats of Pulse skip the fade-in, so the words never flicker', () => {
    const pulse = effectDef('pulse')!
    expect(pulse.frame(0, ctx).opacity).toBe(0)
    expect(pulse.frame(0, { ...ctx, again: true }).opacity).toBeUndefined()
  })

  it('a slow computer still falls back to a plain fade', () => {
    expect(fallbackTransitions(cleanTransitions({ effect: { id: 'underline', color: '#123456' } })).effect.id).toBe('fade')
  })
})

describe('motion paths', () => {
  it('the Catmull-Rom curve passes through every point', () => {
    const pts: PathPoint[] = [[0, 0], [0.3, 0.8], [0.6, 0.1], [1, 1]]
    for (const alpha of [0, 0.5]) {
      close(catmullRom(pts[0], pts[1], pts[2], pts[3], 0, alpha), pts[1])
      close(catmullRom(pts[0], pts[1], pts[2], pts[3], 1, alpha), pts[2])
    }
    // alpha 0 is the classic uniform curve: its middle is the textbook formula.
    const mid = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (-p0 + p2) * 0.5 + (2 * p0 - 5 * p1 + 4 * p2 - p3) * 0.25 + (-p0 + 3 * p1 - 3 * p2 + p3) * 0.125)
    close(catmullRom(pts[0], pts[1], pts[2], pts[3], 0.5, 0), [mid(0, 0.3, 0.6, 1), mid(0, 0.8, 0.1, 1)])
    for (let i = 0; i < pts.length; i++) close(splineAt(pts, i / (pts.length - 1)), pts[i])
  })

  it('stays on a straight line when the points are on one, at an even speed', () => {
    const line: PathPoint[] = [[0, 0], [0.1, 0], [1, 0]]
    for (const p of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const [x, y] = pathPoint(line, p, false, 1)
      expect(Math.abs(y)).toBeLessThan(1e-9)
      // Evenly spaced along the length, even though the middle point is near the start.
      expect(x).toBeCloseTo(p, 2)
    }
  })

  it('starts on the first point and ends exactly on the last', () => {
    for (const preset of Object.values(PRESET_PATHS)) {
      expect(pathPoint(preset.points, 0, preset.sharp)).toEqual(preset.points[0])
      expect(pathOffset(preset.points, 1, preset.sharp)).toEqual([0, 0])
      expect(preset.points[preset.points.length - 1]).toEqual([0, 0])
    }
    expect(pathOffset(DEFAULT_CUSTOM_PATH, 1)).toEqual([0, 0])
  })

  it('zig-zags in straight lines', () => {
    const z: PathPoint[] = [[0, 0], [1, 1], [2, 0]]
    close(splineAt(z, 0.25, true), [0.5, 0.5])
    close(splineAt(z, 0.75, true), [1.5, 0.5])
  })

  it('moves forward steadily without jumps', () => {
    const pts = PRESET_PATHS.loop.points
    let last = pathPoint(pts, 0)
    for (let p = 0.01; p <= 1.0001; p += 0.01) {
      const at = pathPoint(pts, Math.min(1, p))
      expect(Math.hypot(at[0] - last[0], at[1] - last[1])).toBeLessThan(0.05)
      last = at
    }
  })

  it('a custom path moves the words relative to where they rest', () => {
    const custom = effectDef('pathCustom')!
    const path: PathPoint[] = [[0, 1], [0.5, 0.5]]
    // At the start the words are half a slide left and half a slide down.
    expect(custom.frame(0, { ...ctx, path }).transform).toBe('translate3d(-960.0000px, 540.0000px, 0)')
    expect(custom.frame(1, { ...ctx, path })).toEqual({})
    // Without a drawn path it uses the default one.
    expect(custom.frame(0, ctx).transform).toBe(custom.frame(0, { ...ctx, path: DEFAULT_CUSTOM_PATH }).transform)
  })

  it('keeps only 2 to 5 points inside the slide', () => {
    expect(cleanPath([[0.2, 0.3], [2, -1]])).toEqual([[0.2, 0.3], [1, 0]])
    expect(cleanPath([[0.2, 0.3]])).toBeUndefined()
    expect(cleanPath(Array.from({ length: 6 }, () => [0.5, 0.5]))).toBeUndefined()
    expect(cleanPath([[0.2, 'x'], [0.1, 0.1]])).toBeUndefined()
    expect(cleanPath('nope')).toBeUndefined()
    expect(cleanTransitions({ effect: { id: 'pathCustom', path: [[0.1, 0.9], [0.5, 0.5]] } }).effect.path).toEqual([[0.1, 0.9], [0.5, 0.5]])
    expect(cleanTransitions({ effect: { id: 'pathCustom', path: [[0.1, 0.9]] } }).effect.path).toBeUndefined()
  })
})

describe('Unsplash in the picture finder', () => {
  const unsplash = {
    total: 1,
    results: [
      {
        id: 'Ab12',
        width: 6000,
        height: 4000,
        alt_description: 'sunrise over a lake',
        urls: { raw: 'https://images.unsplash.com/photo-1?ixid=abc', small: 'https://images.unsplash.com/photo-1?w=400' },
        links: { html: 'https://unsplash.com/photos/Ab12', download_location: 'https://api.unsplash.com/photos/Ab12/download?ixid=abc' },
        user: { name: 'Jane Doe', username: 'jane', links: { html: 'https://unsplash.com/@jane' } }
      },
      { id: 'broken' }
    ]
  }

  it('needs the church’s own Access Key and sends it the way Unsplash asks', () => {
    expect(() => searchUrl('unsplash', 'x', 1, EMPTY_KEYS)).toThrow(NeedsKeyError)
    const u = searchUrl('unsplash', 'calm lake', 2, { ...EMPTY_KEYS, unsplash: 'KEY' })
    expect(u.url).toBe('https://api.unsplash.com/search/photos?query=calm%20lake&per_page=20&page=2&content_filter=high&orientation=landscape')
    expect(u.headers).toEqual({ Authorization: 'Client-ID KEY', 'Accept-Version': 'v1' })
  })

  it('reads results with the photographer and the download address', () => {
    const r = parseUnsplash(unsplash)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({
      provider: 'unsplash',
      id: 'Ab12',
      title: 'sunrise over a lake',
      thumbUrl: 'https://images.unsplash.com/photo-1?w=400',
      url: 'https://images.unsplash.com/photo-1?ixid=abc&w=1920&q=85&fm=jpg&fit=max',
      pageUrl: 'https://unsplash.com/photos/Ab12?utm_source=zamar&utm_medium=referral',
      creator: 'Jane Doe',
      creatorUrl: 'https://unsplash.com/@jane?utm_source=zamar&utm_medium=referral',
      downloadLocation: 'https://api.unsplash.com/photos/Ab12/download?ixid=abc'
    })
    expect(creditLine(r[0])).toBe('Photo by Jane Doe on Unsplash')
    expect(creditLine({ ...r[0], creator: '' })).toBe('Photo from Unsplash')
  })

  it('searches with a mocked fetch', async () => {
    const seen: { url: string; init?: RequestInit }[] = []
    const fetch: Fetch = async (url, init) => {
      seen.push({ url, init })
      return new Response(JSON.stringify(unsplash), { status: 200 })
    }
    const found = await searchFree(fetch, 'unsplash', 'lake', 1, { ...EMPTY_KEYS, unsplash: 'KEY' })
    expect(found).toHaveLength(1)
    expect((seen[0].init?.headers as Record<string, string>).Authorization).toBe('Client-ID KEY')
  })

  it('tells Unsplash when a picture is chosen, and only Unsplash gets the key', async () => {
    const pic = parseUnsplash(unsplash)[0]
    const calls: { url: string; auth?: string }[] = []
    const fetch: Fetch = async (url, init) => {
      calls.push({ url, auth: (init?.headers as Record<string, string>)?.Authorization })
      return new Response('{}', { status: 200 })
    }
    const keys = { ...EMPTY_KEYS, unsplash: 'KEY' }
    expect(await trackUnsplashDownload(fetch, pic, keys)).toBe(true)
    expect(calls).toEqual([{ url: 'https://api.unsplash.com/photos/Ab12/download?ixid=abc', auth: 'Client-ID KEY' }])
    // A made-up address never gets the key.
    expect(await trackUnsplashDownload(fetch, { ...pic, downloadLocation: 'https://evil.example/steal' }, keys)).toBe(false)
    expect(await trackUnsplashDownload(fetch, { ...pic, downloadLocation: 'http://api.unsplash.com/x' }, keys)).toBe(false)
    expect(await trackUnsplashDownload(fetch, { ...pic, provider: 'pexels' }, keys)).toBe(false)
    expect(await trackUnsplashDownload(fetch, pic, EMPTY_KEYS)).toBe(false)
    expect(calls).toHaveLength(1)
    // Being offline never stops the picture being used.
    const down: Fetch = async () => {
      throw new Error('offline')
    }
    expect(await trackUnsplashDownload(down, pic, keys)).toBe(false)
  })
})
