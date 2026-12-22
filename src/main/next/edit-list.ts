// Undo and redo for the service list: reading a list as it is now, and putting
// an earlier one back. The rules are in src/shared/next/edit-list.ts.

import type { DatabaseSync } from 'node:sqlite'
import { listSteps, seeList, startList, stepList, type ListHistory, type ListState, type ListSteps } from '../../shared/next/edit-list'

export function readList(db: DatabaseSync, serviceId: number): ListState {
  const rows = db.prepare('SELECT id, ref_json, title FROM service_items WHERE service_id = ? ORDER BY position, id').all(serviceId) as { id: number; ref_json: string; title: string }[]
  return rows.map((r) => ({ id: r.id, ref: r.ref_json, title: r.title }))
}

/** Make the saved list equal to `want`. Items keep their numbers where they can, so the screen keeps its place. */
export function writeList(db: DatabaseSync, serviceId: number, want: ListState): void {
  db.exec('BEGIN')
  try {
    const keep = new Set(want.map((r) => r.id))
    for (const r of readList(db, serviceId)) if (!keep.has(r.id)) db.prepare('DELETE FROM service_items WHERE id = ?').run(r.id)
    const where = db.prepare('SELECT service_id FROM service_items WHERE id = ?')
    want.forEach((r, i) => {
      const at = where.get(r.id) as { service_id: number } | undefined
      if (at && at.service_id === serviceId) db.prepare('UPDATE service_items SET position = ?, ref_json = ?, title = ? WHERE id = ?').run(i, r.ref, r.title, r.id)
      // Its number was given to an item of another list meanwhile: it comes back under a new one.
      else if (at) db.prepare('INSERT INTO service_items(service_id, position, ref_json, title) VALUES (?, ?, ?, ?)').run(serviceId, i, r.ref, r.title)
      else db.prepare('INSERT INTO service_items(id, service_id, position, ref_json, title) VALUES (?, ?, ?, ?, ?)').run(r.id, serviceId, i, r.ref, r.title)
    })
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** How many lists are remembered at once; the least recently opened is forgotten first. */
const MAX_LISTS = 20

/**
 * The undo histories of the lists opened since Zamar started. Kept in memory
 * only: closing Zamar keeps the lists as they are and forgets the steps.
 */
export class ListUndo {
  private lists = new Map<number, ListHistory>()

  constructor(private db: DatabaseSync) {}

  private exists(serviceId: number): boolean {
    return !!this.db.prepare('SELECT 1 FROM services WHERE id = ?').get(serviceId)
  }

  /**
   * Look at a list again. The first look is where its history starts; a later
   * look that finds it changed makes one step, whoever changed it. Returns true
   * when a step was added.
   */
  see(serviceId: number): boolean {
    if (!this.exists(serviceId)) {
      this.lists.delete(serviceId)
      return false
    }
    const now = readList(this.db, serviceId)
    const h = this.lists.get(serviceId)
    const next = h ? seeList(h, now) : startList(now)
    // Opened again: now the most recent.
    this.lists.delete(serviceId)
    this.lists.set(serviceId, next)
    if (this.lists.size > MAX_LISTS) this.lists.delete(this.lists.keys().next().value as number)
    return !!h && next !== h
  }

  steps(serviceId: number): ListSteps {
    this.see(serviceId)
    const h = this.lists.get(serviceId)
    return h ? listSteps(h) : { undo: null, redo: null }
  }

  /** Undo or redo one step. Returns the list before and after, or null when there was nothing to do. */
  step(serviceId: number, which: 'undo' | 'redo'): { before: ListState; after: ListState } | null {
    // A change nobody told us about yet becomes its own step first, so it is the one undone.
    this.see(serviceId)
    const h = this.lists.get(serviceId)
    if (!h) return null
    const next = stepList(h, which)
    if (next === h) return null
    writeList(this.db, serviceId, next.present)
    // Read back what was really saved (an item may have come back under a new number).
    const saved = readList(this.db, serviceId)
    this.lists.set(serviceId, { ...next, present: saved })
    return { before: h.present, after: saved }
  }

  forget(serviceId: number): void {
    this.lists.delete(serviceId)
  }
}
