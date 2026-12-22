// Undo and redo for the service list. The list is remembered as a whole each
// time it changes (it is short), so every kind of change can be undone the same
// way: adding, removing, moving, changing typed words, a look or an effect.
// Pure logic, so the rules are easy to test (tests/next-edit.test.ts).

import { canRedo, canUndo, createHistory, record, redo, undo, type History } from '../undo'

/** One item of the list as it is saved. */
export interface ListRow {
  id: number
  /** The item itself (which song, which verses, typed words...), as saved text. */
  ref: string
  title: string
}

/** A service list at one moment, top to bottom. */
export type ListState = ListRow[]

export type ListChangeKind = 'add' | 'remove' | 'move' | 'change' | 'many'

/** What one change did, in a form the screen can put into words. */
export interface ListChange {
  kind: ListChangeKind
  /** The item it was about ('' when several things changed at once). */
  title: string
  /** Some items leave the list when going from `before` to `after`. */
  removes: boolean
}

const sameRow = (a: ListRow, b: ListRow): boolean => a.ref === b.ref && a.title === b.title

export function sameList(a: ListState, b: ListState): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id && sameRow(x, b[i]))
}

/** Say what happened between two lists. */
export function describeChange(before: ListState, after: ListState): ListChange {
  const was = new Map(before.map((r) => [r.id, r]))
  const is = new Map(after.map((r) => [r.id, r]))
  const added = after.filter((r) => !was.has(r.id))
  const removed = before.filter((r) => !is.has(r.id))
  const changed = after.filter((r) => was.has(r.id) && !sameRow(was.get(r.id)!, r))
  const removes = removed.length > 0
  const kinds = (added.length ? 1 : 0) + (removed.length ? 1 : 0) + (changed.length ? 1 : 0)
  if (kinds > 1 || added.length > 1 || removed.length > 1 || changed.length > 1) return { kind: 'many', title: '', removes }
  if (added.length) return { kind: 'add', title: added[0].title, removes }
  if (removed.length) return { kind: 'remove', title: removed[0].title, removes }
  if (changed.length) return { kind: 'change', title: changed[0].title, removes }
  // Same items, another order: name the one that was picked up. Taking it out
  // of both lists leaves the rest in the same order.
  const order = (l: ListState) => l.map((r) => r.id)
  const a = order(before)
  const b = order(after)
  if (a.join() === b.join()) return { kind: 'many', title: '', removes }
  const rest = (l: number[], id: number) => l.filter((x) => x !== id).join()
  const moved = a.filter((id) => rest(a, id) === rest(b, id))
  if (!moved.length) return { kind: 'many', title: '', removes }
  // Two neighbours swapping places fits both: name the one that went up.
  const id = moved.find((x) => b.indexOf(x) < a.indexOf(x)) ?? moved[0]
  return { kind: 'move', title: is.get(id)!.title, removes }
}

/** The undo history of one service list. */
export type ListHistory = History<ListState>

export function startList(now: ListState): ListHistory {
  return createHistory(now)
}

/** The list was read again: if it changed, that is a new step. */
export function seeList(h: ListHistory, now: ListState): ListHistory {
  if (sameList(h.present, now)) return h
  return record(h, now, { equal: (a, b) => sameList(a as ListState, b as ListState) })
}

/** What Undo and Redo would do now, or null when there is nothing to undo or redo. */
export interface ListSteps {
  undo: ListChange | null
  redo: ListChange | null
}

export function listSteps(h: ListHistory): ListSteps {
  return {
    // Undo's words describe the change it takes back; whether items leave the list is about going back.
    undo: canUndo(h) ? { ...describeChange(h.past[h.past.length - 1], h.present), removes: describeChange(h.present, h.past[h.past.length - 1]).removes } : null,
    redo: canRedo(h) ? describeChange(h.present, h.future[0]) : null
  }
}

export function stepList(h: ListHistory, which: 'undo' | 'redo'): ListHistory {
  return which === 'undo' ? undo(h) : redo(h)
}
