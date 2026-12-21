import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  blendEdges,
  blendGradient,
  blendLevel,
  canvasLayout,
  cleanSpan,
  clockPosition,
  DEFAULT_SPAN,
  levelToLight,
  makeTileView,
  needsSeek,
  nextClock,
  overlapBands,
  ownArea,
  readyToJoin,
  sizeText,
  spanPlan,
  tileView,
  viewTransform,
  wordsRects,
  type SpanSettings
} from '../src/shared/later/span-tiles'
import { SPAN_HELP, SPAN_WORDS } from '../src/shared/later/span'
import { blockedWhenLocked } from '../src/shared/safety'
import { HELP_TOPICS } from '../src/shared/help'

const HD = { width: 1920, height: 1080 }
const row = (n: number, overlap: number[] = [], extra: Partial<SpanSettings> = {}): SpanSettings =>
  cleanSpan({ on: true, layout: 'row', displays: Array.from({ length: n }, (_, i) => 10 + i), overlap, ...extra }, HD)
const grid = (ox = 0, oy = 0, extra: Partial<SpanSettings> = {}): SpanSettings => cleanSpan({ on: true, layout: 'grid', displays: [1, 2, 3, 4], overlap: [ox, oy], ...extra }, HD)

describe('joined screens: settings', () => {
  it('is off by default and cleans rubbish', () => {
    expect(cleanSpan(null)).toEqual(DEFAULT_SPAN)
    const c = cleanSpan({ on: 1, layout: 'diagonal', displays: [5, 5, '6', 'x', 7, 8, 9], overlap: [99999, -4, 'a'], gamma: 9, blackLift: -3, nudge: [{ x: 999, y: -999 }], words: 'sideways' }, HD)
    expect(c.on).toBe(true)
    expect(c.layout).toBe('row')
    // Duplicates and nonsense dropped, at most four.
    expect(c.displays).toEqual([5, 6, 7, 8])
    // One overlap per join, never more than half a screen.
    expect(c.overlap).toEqual([960, 0, 0])
    expect(c.gamma).toBe(3)
    expect(c.blackLift).toBe(0)
    expect(c.nudge).toEqual([{ x: 200, y: -200 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }])
    expect(c.words).toBe('middle')
  })

  it('a grid keeps two overlaps: across and down, each limited by its own direction', () => {
    const g = cleanSpan({ layout: 'grid', displays: [1, 2, 3, 4], overlap: [1000, 1000] }, HD)
    expect(g.overlap).toEqual([960, 540])
  })

  it('needs two screens in a row, four in a grid', () => {
    expect(readyToJoin(row(1))).toBe(false)
    expect(readyToJoin(row(2))).toBe(true)
    expect(readyToJoin({ ...grid(), displays: [1, 2, 3] })).toBe(false)
    expect(readyToJoin(grid())).toBe(true)
    expect(readyToJoin({ ...row(3), on: false })).toBe(false)
  })
})

describe('joined screens: the picture', () => {
  it('three butted screens make 5760 × 1080', () => {
    const { canvas, tiles } = canvasLayout(row(3), HD)
    expect(canvas).toEqual({ width: 5760, height: 1080 })
    expect(tiles.map((t) => t.x)).toEqual([0, 1920, 3840])
    expect(sizeText(canvas)).toBe('5,760 × 1,080')
  })

  it('overlaps make the picture narrower by their total', () => {
    const { canvas, tiles } = canvasLayout(row(3, [200, 100]), HD)
    expect(canvas.width).toBe(5760 - 300)
    expect(tiles.map((t) => t.x)).toEqual([0, 1720, 3540])
    expect(tiles.every((t) => t.width === 1920 && t.height === 1080)).toBe(true)
  })

  it('a 2 × 2 grid with overlaps', () => {
    const { canvas, tiles } = canvasLayout(grid(100, 60), HD)
    expect(canvas).toEqual({ width: 3740, height: 2100 })
    expect(tiles.map((t) => [t.x, t.y])).toEqual([
      [0, 0],
      [1820, 0],
      [0, 1020],
      [1820, 1020]
    ])
  })

  it('each screen fades only on the sides it shares', () => {
    const s = row(3, [200, 100])
    expect(blendEdges(s, 0)).toEqual([{ side: 'right', size: 200 }])
    expect(blendEdges(s, 1)).toEqual([
      { side: 'left', size: 200 },
      { side: 'right', size: 100 }
    ])
    expect(blendEdges(s, 2)).toEqual([{ side: 'left', size: 100 }])
    expect(blendEdges(row(2), 0)).toEqual([])
    const g = grid(100, 60)
    expect(blendEdges(g, 0)).toEqual([
      { side: 'right', size: 100 },
      { side: 'bottom', size: 60 }
    ])
    expect(blendEdges(g, 3)).toEqual([
      { side: 'left', size: 100 },
      { side: 'top', size: 60 }
    ])
  })

  it('marks the overlap strips (not the grid corner twice)', () => {
    expect(overlapBands(canvasLayout(row(3, [200, 100]), HD).tiles)).toEqual([
      { x: 1720, y: 0, width: 200, height: 1080 },
      { x: 3540, y: 0, width: 100, height: 1080 }
    ])
    expect(overlapBands(canvasLayout(grid(100, 60), HD).tiles)).toHaveLength(4)
    expect(overlapBands(canvasLayout(row(2), HD).tiles)).toEqual([])
  })
})

describe('joined screens: edge blending', () => {
  it('fades from nothing at the edge to full where the overlap starts', () => {
    expect(blendLevel(0)).toBe(0)
    expect(blendLevel(1)).toBe(1)
    for (let t = 0; t < 1; t += 0.1) expect(blendLevel(t + 0.1)).toBeGreaterThanOrEqual(blendLevel(t))
  })

  it("the two projectors' light always adds up to one, whatever the gamma", () => {
    for (const gamma of [1, 1.8, 2.2, 2.6, 3]) {
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const sum = levelToLight(blendLevel(t, gamma), gamma) + levelToLight(blendLevel(1 - t, gamma), gamma)
        expect(sum).toBeCloseTo(1, 9)
      }
    }
  })

  it('a higher gamma lifts the middle of the fade (each side gives half the light)', () => {
    expect(blendLevel(0.5, 1)).toBeCloseTo(0.5, 9)
    expect(blendLevel(0.5, 2.2)).toBeCloseTo(Math.pow(0.5, 1 / 2.2), 9)
    expect(blendLevel(0.5, 2.2)).toBeGreaterThan(blendLevel(0.5, 1.8))
  })

  it('makes a CSS gradient: clear inside, black at the edge', () => {
    const g = blendGradient('right', 2.2, 4)
    expect(g.startsWith('linear-gradient(to right, ')).toBe(true)
    expect(g).toContain('rgba(0,0,0,0.0000) 0.00%')
    expect(g).toContain('rgba(0,0,0,1.0000) 100.00%')
    expect(g.match(/rgba/g)).toHaveLength(5)
  })

  it("a screen's own area leaves out the strips it shares", () => {
    const t = { x: 1720, y: 0, width: 1920, height: 1080 }
    expect(ownArea(t, blendEdges(row(3, [200, 100]), 1))).toEqual({ x: 1920, y: 0, width: 1620, height: 1080 })
  })
})

describe('joined screens: each window', () => {
  it('a nudge moves that screen’s picture', () => {
    const t = { x: 1920, y: 0, width: 1920, height: 1080 }
    expect(tileView(t, { x: 5, y: -3 })).toEqual({ x: 1915, y: 3, width: 1920, height: 1080 })
    expect(tileView(t, undefined)).toEqual(t)
  })

  it('scales the wide picture so its own part fills the window', () => {
    expect(viewTransform({ x: 1920, y: 0, width: 1920, height: 1080 }, { width: 960, height: 540 })).toBe('scale(0.5, 0.5) translate(-1920px, 0px)')
  })

  it('builds the view a window is sent', () => {
    const s = row(3, [200, 100], { nudge: [{ x: 0, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 0 }] })
    const v = makeTileView(s, HD, 1, true)
    expect(v.canvas).toEqual({ width: 5460, height: 1080 })
    expect(v.view).toEqual({ x: 1716, y: -2, width: 1920, height: 1080 })
    expect(v.edges).toHaveLength(2)
    expect(v.lineup).toBe(true)
    expect(v.words).toEqual([{ x: 1770, y: 0, width: 1920, height: 1080 }])
  })
})

describe('joined screens: where the words go', () => {
  it('middle of three: exactly the middle screen', () => {
    expect(wordsRects(row(3), HD)).toEqual([{ x: 1920, y: 0, width: 1920, height: 1080 }])
  })

  it('middle of two: centred across the join', () => {
    expect(wordsRects(row(2), HD)).toEqual([{ x: 960, y: 0, width: 1920, height: 1080 }])
  })

  it('whole: the full width', () => {
    expect(wordsRects(row(3, [], { words: 'whole' }), HD)).toEqual([{ x: 0, y: 0, width: 5760, height: 1080 }])
  })

  it('each: one area per screen, clear of the overlaps; a window gets only its own', () => {
    const s = row(3, [200, 100], { words: 'each' })
    const all = wordsRects(s, HD)
    expect(all).toEqual([
      { x: 0, y: 0, width: 1720, height: 1080 },
      { x: 1920, y: 0, width: 1620, height: 1080 },
      { x: 3640, y: 0, width: 1820, height: 1080 }
    ])
    expect(wordsRects(s, HD, 2)).toEqual([all[2]])
  })

  it('a grid is already screen-shaped: middle fills it', () => {
    expect(wordsRects(grid(), HD)).toEqual([{ x: 0, y: 0, width: 3840, height: 2160 }])
  })
})

describe('joined screens: screens coming and going', () => {
  const s = row(3)
  it('off, or none of the joined screens here: the ordinary big screen carries on', () => {
    expect(spanPlan({ ...s, on: false }, [10, 11, 12])).toBeNull()
    expect(spanPlan(s, [99])).toBeNull()
    expect(spanPlan(s, [])).toBeNull()
  })

  it('all here: each shows its own part, in order', () => {
    expect(spanPlan(s, [12, 11, 10, 99])).toEqual({
      joined: true,
      screens: [
        { displayId: 10, tile: 0 },
        { displayId: 11, tile: 1 },
        { displayId: 12, tile: 2 }
      ],
      missing: []
    })
  })

  it('one lost: the others each show the whole picture, and say which is missing', () => {
    expect(spanPlan(s, [10, 12])).toEqual({
      joined: false,
      screens: [
        { displayId: 10, tile: null },
        { displayId: 12, tile: null }
      ],
      missing: [11]
    })
  })

  it('it comes back: joined again by itself', () => {
    const before = spanPlan(s, [10, 12])!
    const after = spanPlan(s, [10, 11, 12])!
    expect(before.joined).toBe(false)
    expect(after.joined).toBe(true)
  })
})

describe('joined screens: videos in step', () => {
  it('starts a clock for a new video and keeps it while it plays', () => {
    const a = nextClock(null, 'v.mp4', 'k1', false, 1000, null)!
    expect(a).toEqual({ file: 'v.mp4', startedAt: 1000, pausedAt: null })
    expect(nextClock(a, 'v.mp4', 'k1', false, 5000, 'k1')).toBe(a)
    expect(clockPosition(a, 3500, 10, true)).toBeCloseTo(2.5)
  })

  it('restart or a different video starts again', () => {
    const a = nextClock(null, 'v.mp4', 'k1', false, 1000, null)!
    expect(nextClock(a, 'v.mp4', 'k2', false, 4000, 'k1')!.startedAt).toBe(4000)
    expect(nextClock(a, 'w.mp4', 'k3', false, 4000, 'k1')!.file).toBe('w.mp4')
    expect(nextClock(a, null, '', false, 4000, 'k1')).toBeNull()
  })

  it('pausing stops the clock; playing again carries on from there', () => {
    const a = nextClock(null, 'v.mp4', 'k', false, 0, null)!
    const p = nextClock(a, 'v.mp4', 'k', true, 2000, 'k')!
    expect(clockPosition(p, 9000, 60, false)).toBeCloseTo(2)
    const r = nextClock(p, 'v.mp4', 'k', false, 9000, 'k')!
    expect(clockPosition(r, 10000, 60, false)).toBeCloseTo(3)
  })

  it('loops and stops at the end', () => {
    const c = { file: 'v', startedAt: 0, pausedAt: null }
    expect(clockPosition(c, 25000, 10, true)).toBeCloseTo(5)
    expect(clockPosition(c, 25000, 10, false)).toBe(10)
  })

  it('seeks only when clearly off, and knows the loop point is close to the start', () => {
    expect(needsSeek(1.0, 1.05, 10, true)).toBe(false)
    expect(needsSeek(1.0, 1.5, 10, true)).toBe(true)
    expect(needsSeek(9.98, 0.03, 10, true)).toBe(false)
    expect(needsSeek(9.98, 0.03, 10, false)).toBe(true)
  })
})

describe('joined screens: words, help and the Sunday lock', () => {
  it('has a help page', () => {
    expect(SPAN_HELP).toHaveLength(1)
    expect(HELP_TOPICS.map((h) => h.id)).toContain('span')
    expect(SPAN_WORDS['help.span.body'].simple.length).toBeGreaterThan(50)
  })

  it('changing the set-up is refused while locked; reading and hiding the line-up picture are not', () => {
    expect(blockedWhenLocked('span:save')).toBe(true)
    expect(blockedWhenLocked('span:setLineup')).toBe(true)
    expect(blockedWhenLocked('span:get')).toBe(false)
    expect(blockedWhenLocked('span:hideLineup')).toBe(false)
  })
})

// ---------------------------------------------------------------- the hand-over in ProjectorManager

const fake = vi.hoisted(() => {
  const windows: any[] = []
  let nextId = 1
  class FakeWindow {
    id = nextId++
    destroyed = false
    bounds: any
    sent: any[] = []
    handlers: Record<string, () => void> = {}
    webContents = { id: this.id, send: (_c: string, f: unknown) => this.sent.push(f), on: () => undefined }
    constructor(o: any) {
      this.bounds = { x: o.x, y: o.y, width: o.width, height: o.height }
      windows.push(this)
    }
    setMenu() {}
    on(ev: string, fn: () => void) {
      this.handlers[ev] = fn
    }
    once(ev: string, fn: () => void) {
      this.handlers[ev] = fn
    }
    isDestroyed() {
      return this.destroyed
    }
    close() {
      this.destroyed = true
      this.handlers.closed?.()
    }
    getBounds() {
      return this.bounds
    }
    setBounds(b: any) {
      this.bounds = b
    }
    setFullScreen() {}
    setSimpleFullScreen() {}
    setAlwaysOnTop() {}
    showInactive() {}
    reload() {}
  }
  const displays = [
    { id: 1, label: 'Laptop', size: { width: 1440, height: 900 }, scaleFactor: 1, bounds: { x: 0, y: 0, width: 1440, height: 900 } },
    { id: 2, label: 'Projector', size: { width: 1920, height: 1080 }, scaleFactor: 1, bounds: { x: 1440, y: 0, width: 1920, height: 1080 } }
  ]
  return { windows, FakeWindow, displays }
})

vi.mock('electron', () => ({
  BrowserWindow: fake.FakeWindow,
  screen: {
    on: () => undefined,
    getAllDisplays: () => fake.displays,
    getPrimaryDisplay: () => fake.displays[0]
  }
}))

describe('ProjectorManager: one screen, and handing over to joined screens', async () => {
  const { ProjectorManager } = await import('../src/main/projector')
  type Takeover = import('../src/main/projector').ProjectorTakeover

  const frame = { slide: null, black: false, clear: false } as any
  const make = () => {
    const statuses: any[] = []
    let on = true
    const pm = new ProjectorManager({
      loadPage: () => undefined,
      getChosen: () => 2,
      setChosen: () => undefined,
      wantOn: () => on,
      setWantOn: (v) => {
        on = v
      },
      frame: () => frame,
      onStatus: (s) => statuses.push(s)
    })
    return { pm, statuses }
  }
  const takeover = (activeNow: () => boolean) => {
    const log: string[] = []
    const t: Takeover = {
      active: activeNow,
      reconcile: (want) => log.push(`reconcile:${want}`),
      send: () => log.push('send'),
      owns: (id) => id === 999,
      ready: (id) => log.push(`ready:${id}`),
      status: (base) => ({ ...base, projectorOn: true, span: { screens: 3, joined: true, missing: 0, canvas: { width: 5760, height: 1080 }, words: [], lineup: false } }),
      close: () => log.push('close')
    }
    return { t, log }
  }

  beforeEach(() => {
    fake.windows.length = 0
  })

  it('with no takeover, opens one window on the chosen screen and sends it frames once ready', () => {
    const { pm, statuses } = make()
    pm.reconcile()
    expect(fake.windows).toHaveLength(1)
    expect(fake.windows[0].bounds.x).toBe(1440)
    expect(statuses.at(-1).projectorOn).toBe(true)
    expect(statuses.at(-1).span).toBeUndefined()
    pm.send()
    expect(fake.windows[0].sent).toHaveLength(0)
    pm.markReady(fake.windows[0].webContents.id)
    expect(fake.windows[0].sent).toEqual([frame])
    expect(pm.isProjectorContents(fake.windows[0].webContents.id)).toBe(true)
  })

  it('an inactive takeover changes nothing', () => {
    const { pm } = make()
    const { t, log } = takeover(() => false)
    pm.setTakeover(t)
    pm.reconcile()
    expect(fake.windows).toHaveLength(1)
    expect(log).toEqual(['close'])
    expect(pm.status().span).toBeUndefined()
  })

  it('an active takeover gets the big screen: the one window closes and frames go to it', () => {
    const { pm, statuses } = make()
    let active = false
    const { t, log } = takeover(() => active)
    pm.setTakeover(t)
    pm.reconcile()
    expect(fake.windows[0].destroyed).toBe(false)
    active = true
    pm.reconcile()
    expect(fake.windows[0].destroyed).toBe(true)
    expect(log).toContain('reconcile:true')
    expect(statuses.at(-1).span.screens).toBe(3)
    pm.send()
    expect(log.at(-1)).toBe('send')
    expect(pm.isProjectorContents(999)).toBe(true)
    pm.markReady(999)
    expect(log.at(-1)).toBe('ready:999')
    // Turned off: the takeover hears it.
    pm.setOn(false)
    expect(log.at(-1)).toBe('reconcile:false')
    // Back to one screen when the takeover steps aside.
    pm.setOn(true)
    active = false
    pm.reconcile()
    expect(log.at(-1)).toBe('close')
    expect(fake.windows.filter((w) => !w.destroyed)).toHaveLength(1)
  })

  it('a takeover that throws never stops the big screen', () => {
    const { pm } = make()
    const { t } = takeover(() => {
      throw new Error('broken')
    })
    pm.setTakeover(t)
    pm.reconcile()
    expect(fake.windows.filter((w) => !w.destroyed)).toHaveLength(1)
    expect(pm.status().projectorOn).toBe(true)
  })
})
