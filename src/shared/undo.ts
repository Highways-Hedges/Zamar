// Undo and redo for editors: a plain list of earlier and later states.
// Pure functions, so the rules are easy to test and the editor stays simple.

export interface History<T> {
  /** Older states, oldest first. */
  past: T[]
  present: T
  /** States that were undone, the next one to redo first. */
  future: T[]
  /** What the last change was (e.g. 'lyrics'), so typing in one place becomes one step. */
  group: string | null
  /** When the last change was made, in milliseconds. */
  at: number
  /** When the current burst of typing began, so a long burst is still undone in pieces. */
  since: number
}

/** Typing that pauses for longer than this starts a new undo step. */
export const COALESCE_MS = 1000
/** A burst of typing longer than this is split into more than one step. */
export const BURST_MS = 5000
/** How many steps are kept. */
export const HISTORY_LIMIT = 200

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], group: null, at: 0, since: 0 }
}

/** Start again from this state with nothing to undo (e.g. after a song is loaded). */
export function resetHistory<T>(present: T): History<T> {
  return createHistory(present)
}

export interface RecordOptions {
  /**
   * Changes in the same group, close together in time, become one undo step:
   * a burst of typing in the words is undone all at once. Leave out for a change
   * that is always its own step (a button press).
   */
  group?: string
  /** Time of the change in milliseconds (Date.now()). */
  at?: number
  /** Same-group changes closer together than this are merged. */
  coalesceMs?: number
  /** Decide whether two states are the same; default compares as JSON. */
  equal?: (a: unknown, b: unknown) => boolean
}

const jsonEqual = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Add a change. A change that leaves the state as it was is ignored. */
export function record<T>(h: History<T>, next: T, opts: RecordOptions = {}): History<T> {
  const equal = opts.equal ?? jsonEqual
  if (equal(h.present, next)) return h
  const at = opts.at ?? Date.now()
  const group = opts.group ?? null
  const merge = group !== null && h.group === group && h.past.length > 0 && at - h.at < (opts.coalesceMs ?? COALESCE_MS) && at - h.since < BURST_MS
  if (merge) return { past: h.past, present: next, future: [], group, at, since: h.since }
  const past = [...h.past, h.present]
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT)
  return { past, present: next, future: [], group, at, since: at }
}

export const canUndo = <T>(h: History<T>): boolean => h.past.length > 0
export const canRedo = <T>(h: History<T>): boolean => h.future.length > 0

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h
  const past = h.past.slice(0, -1)
  return { past, present: h.past[h.past.length - 1], future: [h.present, ...h.future], group: null, at: 0, since: 0 }
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h
  const [next, ...future] = h.future
  return { past: [...h.past, h.present], present: next, future, group: null, at: 0, since: 0 }
}

/** The next change starts its own step, even if it is more typing in the same place. */
export function breakGroup<T>(h: History<T>): History<T> {
  return h.group === null ? h : { ...h, group: null }
}

/** Where two texts first differ, so the cursor can go back to the place that changed. */
export function firstDifference(a: string, b: string): number {
  const n = Math.min(a.length, b.length)
  let i = 0
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++
  return i
}

/** The key press that means undo or redo, or null. Ctrl on Windows and Linux, Cmd on a Mac. */
export function undoKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): 'undo' | 'redo' | null {
  if (e.altKey || !(e.ctrlKey || e.metaKey)) return null
  const k = e.key.toLowerCase()
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (k === 'y' && !e.shiftKey) return 'redo'
  return null
}

/**
 * The part of `after` that differs from `before`, as [start, end) in `after`.
 * After an undo the cursor goes to `end`, so the person sees where the change was.
 */
export function changedRange(before: string, after: string): { start: number; end: number } {
  const start = firstDifference(before, after)
  let a = before.length
  let b = after.length
  while (a > start && b > start && before.charCodeAt(a - 1) === after.charCodeAt(b - 1)) {
    a--
    b--
  }
  return { start, end: b }
}
