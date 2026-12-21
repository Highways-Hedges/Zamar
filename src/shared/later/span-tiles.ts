// Several projectors joined into one wide picture: the arithmetic.
// Everything here is pure, so the main process, the big-screen page, the Settings
// diagram and the tests all agree on where each screen's part of the picture is.
//
// Words used below:
//  - canvas: the whole joined picture, in the pixels of one screen (e.g. 3 × 1920 wide).
//  - tile:   the part of the canvas one screen shows.
//  - overlap: where two neighbouring projectors light the same strip of wall. Both
//             draw that strip, each fading out, so together it is as bright as the rest
//             (edge blending). 0 = screens simply sit side by side (TVs, LED panels).

export interface Size {
  width: number
  height: number
}

export interface Rect extends Size {
  x: number
  y: number
}

/** A row (left to right) or a 2 × 2 grid. */
export type SpanLayout = 'row' | 'grid'

/**
 * Where the words go on the wide picture:
 *  - middle: a normal-shaped area in the middle (the usual stage look: background
 *            right across, words where people look);
 *  - whole:  the words use the whole width (for very wide words or LED walls);
 *  - each:   every screen shows the same words (a room where people see one screen each).
 */
export type SpanWords = 'middle' | 'whole' | 'each'

export interface SpanNudge {
  x: number
  y: number
}

export interface SpanSettings {
  on: boolean
  layout: SpanLayout
  /** Display ids in order: row = left to right; grid = top left, top right, bottom left, bottom right. */
  displays: number[]
  /** Overlap in pixels: row = one per join, left to right; grid = [between the columns, between the rows]. */
  overlap: number[]
  /** The fade's curve. 2.2 suits nearly every projector. */
  gamma: number
  /** Lift the black outside the overlaps (0 to 40 out of 255), so a dark picture has no brighter band. */
  blackLift: number
  /** Per screen, in the same order as displays: move that screen's part by a few pixels to line up. */
  nudge: SpanNudge[]
  words: SpanWords
}

export const SPAN_MIN = 2
export const SPAN_MAX = 4
export const MAX_NUDGE = 200
export const MAX_BLACK_LIFT = 40
export const DEFAULT_GAMMA = 2.2

export const DEFAULT_SPAN: SpanSettings = {
  on: false,
  layout: 'row',
  displays: [],
  overlap: [],
  gamma: DEFAULT_GAMMA,
  blackLift: 0,
  nudge: [],
  words: 'middle'
}

const clamp = (n: unknown, lo: number, hi: number, fallback: number): number => {
  const v = Number(n)
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback
}

/** How many joins (overlaps) a layout has for this many screens. */
export function joinCount(layout: SpanLayout, screens: number): number {
  return layout === 'grid' ? 2 : Math.max(0, screens - 1)
}

/** Make stored or sent settings safe: numbers in range, lists the right length. */
export function cleanSpan(raw: unknown, tile: Size = { width: 1920, height: 1080 }): SpanSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SpanSettings>
  const layout: SpanLayout = r.layout === 'grid' ? 'grid' : 'row'
  const ids: number[] = []
  for (const id of Array.isArray(r.displays) ? r.displays : []) {
    const n = Number(id)
    if (Number.isFinite(n) && !ids.includes(n)) ids.push(n)
  }
  const displays = ids.slice(0, layout === 'grid' ? 4 : SPAN_MAX)
  const joins = joinCount(layout, displays.length)
  const overlap = Array.from({ length: joins }, (_, i) => {
    // An overlap can never be more than half a screen, or the middle screen would vanish.
    const across = layout === 'grid' && i === 1 ? tile.height : tile.width
    return Math.round(clamp(Array.isArray(r.overlap) ? r.overlap[i] : 0, 0, Math.floor(across / 2), 0))
  })
  const nudge = displays.map((_, i) => {
    const n = Array.isArray(r.nudge) ? r.nudge[i] : undefined
    return { x: Math.round(clamp(n?.x, -MAX_NUDGE, MAX_NUDGE, 0)), y: Math.round(clamp(n?.y, -MAX_NUDGE, MAX_NUDGE, 0)) }
  })
  const words: SpanWords = r.words === 'whole' || r.words === 'each' ? r.words : 'middle'
  return {
    // The person's wish; spanPlan decides whether there are enough screens to join.
    on: !!r.on,
    layout,
    displays,
    overlap,
    gamma: Math.round(clamp(r.gamma, 1, 3, DEFAULT_GAMMA) * 10) / 10,
    blackLift: Math.round(clamp(r.blackLift, 0, MAX_BLACK_LIFT, 0)),
    nudge,
    words
  }
}

export interface CanvasLayout {
  canvas: Size
  /** Each screen's part of the canvas, in the order of SpanSettings.displays. */
  tiles: Rect[]
}

/** The joined picture's size and where each screen's part sits in it. */
export function canvasLayout(s: Pick<SpanSettings, 'layout' | 'overlap' | 'displays'>, tile: Size): CanvasLayout {
  const w = tile.width
  const h = tile.height
  if (s.layout === 'grid') {
    const ox = s.overlap[0] ?? 0
    const oy = s.overlap[1] ?? 0
    const tiles = [0, 1, 2, 3].map((i) => ({ x: (i % 2) * (w - ox), y: Math.floor(i / 2) * (h - oy), width: w, height: h }))
    return { canvas: { width: 2 * w - ox, height: 2 * h - oy }, tiles }
  }
  const n = Math.max(1, s.displays.length)
  const tiles: Rect[] = []
  let x = 0
  for (let i = 0; i < n; i++) {
    tiles.push({ x, y: 0, width: w, height: h })
    x += w - (s.overlap[i] ?? 0)
  }
  return { canvas: { width: tiles[n - 1].x + w, height: h }, tiles }
}

export type Side = 'left' | 'right' | 'top' | 'bottom'

/** A strip along one edge of a screen that fades out, because the neighbour lights it too. */
export interface BlendEdge {
  side: Side
  /** Width of the strip, in canvas pixels. */
  size: number
}

/** The fading strips of one screen. */
export function blendEdges(s: Pick<SpanSettings, 'layout' | 'overlap' | 'displays'>, index: number): BlendEdge[] {
  const out: BlendEdge[] = []
  const add = (side: Side, size: number | undefined) => {
    if (size && size > 0) out.push({ side, size })
  }
  if (s.layout === 'grid') {
    const col = index % 2
    const row = Math.floor(index / 2)
    add(col === 0 ? 'right' : 'left', s.overlap[0])
    add(row === 0 ? 'bottom' : 'top', s.overlap[1])
    return out
  }
  if (index > 0) add('left', s.overlap[index - 1])
  if (index < s.displays.length - 1) add('right', s.overlap[index])
  return out
}

/**
 * How much light one projector gives across an overlap, as a picture level (0 to 1).
 * t = 0 at this screen's own edge (fully faded), 1 where the overlap starts (full).
 * The fade is an S-curve in light (Paul Bourke's blend, p = 2), turned into picture
 * levels with the gamma, so the two projectors' light always adds up to exactly one.
 */
export function blendLevel(t: number, gamma: number = DEFAULT_GAMMA): number {
  const x = Math.max(0, Math.min(1, t))
  const light = x < 0.5 ? 0.5 * Math.pow(2 * x, 2) : 1 - 0.5 * Math.pow(2 * (1 - x), 2)
  return Math.pow(light, 1 / Math.max(0.1, gamma))
}

/** The light a level gives on the wall (the inverse of the gamma). */
export function levelToLight(level: number, gamma: number = DEFAULT_GAMMA): number {
  return Math.pow(Math.max(0, level), gamma)
}

/**
 * A CSS gradient that darkens a strip so this screen fades out towards `side`.
 * It is drawn as black over the picture: black's opacity = 1 − level.
 */
export function blendGradient(side: Side, gamma: number = DEFAULT_GAMMA, steps = 16): string {
  const stops: string[] = []
  for (let i = 0; i <= steps; i++) {
    // Gradient runs from the inside of the strip (t = 1) to the screen's edge (t = 0).
    const t = 1 - i / steps
    const alpha = 1 - blendLevel(t, gamma)
    stops.push(`rgba(0,0,0,${alpha.toFixed(4)}) ${((i / steps) * 100).toFixed(2)}%`)
  }
  return `linear-gradient(to ${side}, ${stops.join(', ')})`
}

/** The part of the canvas a screen shows, moved by its nudge (a nudge right moves the picture right). */
export function tileView(tile: Rect, nudge: SpanNudge | undefined): Rect {
  return { x: tile.x - (nudge?.x ?? 0), y: tile.y - (nudge?.y ?? 0), width: tile.width, height: tile.height }
}

/** CSS transform that places the canvas so that `view` fills a window of size `win`. */
export function viewTransform(view: Rect, win: Size): string {
  const sx = win.width / view.width
  const sy = win.height / view.height
  return `scale(${round4(sx)}, ${round4(sy)}) translate(${round4(-view.x)}px, ${round4(-view.y)}px)`
}

const round4 = (n: number) => Math.round(n * 10000) / 10000

/** A tile without the strips it shares with its neighbours: the part only this screen lights. */
export function ownArea(tile: Rect, edges: BlendEdge[]): Rect {
  const r = { ...tile }
  for (const e of edges) {
    if (e.side === 'left') {
      r.x += e.size
      r.width -= e.size
    } else if (e.side === 'right') r.width -= e.size
    else if (e.side === 'top') {
      r.y += e.size
      r.height -= e.size
    } else r.height -= e.size
  }
  return r
}

/**
 * Where the words are laid out, in canvas pixels. One rectangle, or one per screen
 * for "each". `index` picks one screen's rectangle (the big-screen windows draw only
 * their own); leave it out for all of them (the operator's wide preview).
 */
export function wordsRects(s: Pick<SpanSettings, 'layout' | 'overlap' | 'displays' | 'words'>, tile: Size, index?: number): Rect[] {
  const { canvas, tiles } = canvasLayout(s, tile)
  if (s.words === 'whole') return [{ x: 0, y: 0, width: canvas.width, height: canvas.height }]
  if (s.words === 'each') {
    // Kept out of the overlaps, so the words are lit by one projector only and stay sharp.
    const own = tiles.map((t, i) => ownArea(t, blendEdges(s, i)))
    return index === undefined ? own : own[index] ? [own[index]] : []
  }
  // middle: one screen's shape, full height, centred (across the join for two screens).
  const width = Math.min(canvas.width, Math.round((canvas.height * tile.width) / tile.height))
  return [{ x: Math.round((canvas.width - width) / 2), y: 0, width, height: canvas.height }]
}

/** Where neighbouring screens' parts overlap, in canvas pixels. */
export function overlapBands(tiles: Rect[]): Rect[] {
  const out: Rect[] = []
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const a = tiles[i]
      const b = tiles[j]
      const x = Math.max(a.x, b.x)
      const y = Math.max(a.y, b.y)
      const w = Math.min(a.x + a.width, b.x + b.width) - x
      const h = Math.min(a.y + a.height, b.y + b.height) - y
      // Only joins (a strip), not the small square where four corners of a grid meet twice.
      if (w > 0 && h > 0 && (w === a.width || h === a.height || w === b.width || h === b.height)) out.push({ x, y, width: w, height: h })
    }
  }
  return out
}

// ---------------------------------------------------------------- screens coming and going

/** Switched on, with enough screens picked: a row needs two or more, a grid all four. */
export function readyToJoin(s: SpanSettings): boolean {
  return s.on && (s.layout === 'grid' ? s.displays.length === 4 : s.displays.length >= SPAN_MIN)
}

export interface SpanPlan {
  /** Every joined screen is here: each shows its own part of the wide picture. */
  joined: boolean
  /** The windows to show: a display and which part it shows (null = the whole picture by itself). */
  screens: { displayId: number; tile: number | null }[]
  /** Joined screens that are not connected right now. */
  missing: number[]
}

/**
 * What to show, given the settings and the displays connected now.
 * null = joining is off or none of the joined screens is here: the ordinary single
 * big screen takes over (so taking the laptop to another room just works).
 *
 * When one joined screen is lost, each remaining one shows the WHOLE picture by itself
 * instead of its slice. A slice with a hole next to it can cut the words in half (with
 * the words in the middle of three screens, losing the middle one loses every word);
 * the whole picture on each remaining screen keeps every word readable. When the lost
 * screen comes back, the screens join up again by themselves.
 */
export function spanPlan(s: SpanSettings, connected: number[]): SpanPlan | null {
  if (!readyToJoin(s)) return null
  const here = s.displays.filter((id) => connected.includes(id))
  if (!here.length) return null
  const missing = s.displays.filter((id) => !connected.includes(id))
  if (!missing.length) return { joined: true, screens: s.displays.map((displayId, tile) => ({ displayId, tile })), missing }
  return { joined: false, screens: here.map((displayId) => ({ displayId, tile: null })), missing }
}

// ---------------------------------------------------------------- videos in step

/**
 * One clock for the video on screen, kept by the main process and sent with every
 * frame. Each window plays its own copy of the video, so each one nudges its copy to
 * this clock and all the screens stay in step.
 */
export interface MediaClock {
  /** The video file this clock is for. */
  file: string
  /** When it started (ms since 1970), moved on by the time spent paused. */
  startedAt: number
  /** When it was paused, or null while playing. */
  pausedAt: number | null
}

/** The clock after something changed: a new video (or Restart) starts it again; pausing stops it. */
export function nextClock(prev: MediaClock | null, file: string | null, key: string, paused: boolean, now: number, prevKey: string | null): MediaClock | null {
  if (!file) return null
  if (!prev || prev.file !== file || key !== prevKey) return { file, startedAt: now, pausedAt: paused ? now : null }
  if (paused && prev.pausedAt === null) return { ...prev, pausedAt: now }
  if (!paused && prev.pausedAt !== null) return { file, startedAt: prev.startedAt + (now - prev.pausedAt), pausedAt: null }
  return prev
}

/** Where (in seconds) a video should be now by the clock. */
export function clockPosition(c: MediaClock, now: number, duration: number, loop: boolean): number {
  const t = Math.max(0, ((c.pausedAt ?? now) - c.startedAt) / 1000)
  if (!Number.isFinite(duration) || duration <= 0) return t
  return loop ? t % duration : Math.min(t, duration)
}

/** Seek only when a copy is clearly off, so small differences never cause a visible jump. */
export function needsSeek(current: number, target: number, duration: number, loop: boolean, tolerance = 0.12): boolean {
  let d = Math.abs(current - target)
  // Near the loop point, 0.05 and 9.98 of a 10-second loop are close, not far apart.
  if (loop && Number.isFinite(duration) && duration > 0) d = Math.min(d, duration - d)
  return d > tolerance
}

// ---------------------------------------------------------------- what the big-screen page is sent

/** One window's share of the wide picture, sent with every frame. */
export interface SpanTileView {
  canvas: Size
  tiles: Rect[]
  index: number
  /** The canvas part this window shows (its tile, moved by its nudge). */
  view: Rect
  /** Where the words go, in canvas pixels. */
  words: Rect[]
  edges: BlendEdge[]
  gamma: number
  blackLift: number
  /** Show the line-up picture instead of the slide. */
  lineup: boolean
}

/** Added to a big-screen frame while screens are joined (also while one is missing). */
export interface SpanFrame {
  /** This window plays the sound: only one does, so it is not heard twice. */
  lead: boolean
  clock: MediaClock | null
  /** Null when this window shows the whole picture by itself (a joined screen is missing). */
  tile: SpanTileView | null
}

/** What the operator window is told while screens are joined. */
export interface SpanStatus {
  screens: number
  joined: boolean
  missing: number
  canvas: Size
  /** Where words go in the wide preview. */
  words: Rect[]
  lineup: boolean
}

/** Build one window's tile view. */
export function makeTileView(s: SpanSettings, tile: Size, index: number, lineup: boolean): SpanTileView {
  const { canvas, tiles } = canvasLayout(s, tile)
  return {
    canvas,
    tiles,
    index,
    view: tileView(tiles[index], s.nudge[index]),
    words: wordsRects(s, tile, index),
    edges: blendEdges(s, index),
    gamma: s.gamma,
    blackLift: s.blackLift,
    lineup
  }
}

/** A plain size for people: "5,760 × 1,080". */
export function sizeText(s: Size): string {
  return `${Math.round(s.width).toLocaleString('en')} × ${Math.round(s.height).toLocaleString('en')}`
}
