// Where an item's own word effects are kept (src/shared/next/edit-fx.ts).
// A song's or slide show's choices live in the library beside it; typed words
// and Bible passages keep theirs with their place in the service list.

import type { DatabaseSync } from 'node:sqlite'
import type { ItemRef } from '../../shared/types'
import { cleanItemFx, fxHome, type ItemFx } from '../../shared/next/edit-fx'

type LibraryKind = 'song' | 'presentation'

export function libraryFx(db: DatabaseSync, kind: LibraryKind, id: number): ItemFx | null {
  const row = db.prepare('SELECT fx_json FROM own_effects WHERE kind = ? AND ref_id = ?').get(kind, id) as { fx_json: string } | undefined
  if (!row) return null
  try {
    return cleanItemFx(JSON.parse(row.fx_json))
  } catch {
    return null
  }
}

export function setLibraryFx(db: DatabaseSync, kind: LibraryKind, id: number, raw: unknown): ItemFx | null {
  const fx = cleanItemFx(raw)
  if (fx) db.prepare('INSERT OR REPLACE INTO own_effects(kind, ref_id, fx_json) VALUES (?, ?, ?)').run(kind, id, JSON.stringify(fx))
  else db.prepare('DELETE FROM own_effects WHERE kind = ? AND ref_id = ?').run(kind, id)
  return fx
}

/** The own effects of whatever is being built into slides. Used by buildItem (src/main/items.ts). */
export function fxOf(db: DatabaseSync, ref: ItemRef): ItemFx | null {
  const home = fxHome(ref, true)
  if (!home) return null
  if (home.where === 'library') {
    try {
      return libraryFx(db, home.kind, home.id)
    } catch {
      // A library from before this feature, opened read-only (e.g. inside a backup): no own effects.
      return null
    }
  }
  return cleanItemFx(ref.fx)
}

/** Save the choices of one place in a service list. Returns the item's new saved form, or null when it is gone. */
export function setListFx(db: DatabaseSync, itemId: number, raw: unknown): ItemRef | null {
  const row = db.prepare('SELECT ref_json FROM service_items WHERE id = ?').get(itemId) as { ref_json: string } | undefined
  if (!row) return null
  const ref = JSON.parse(row.ref_json) as ItemRef
  const fx = cleanItemFx(raw)
  if (fx) ref.fx = fx
  else delete ref.fx
  db.prepare('UPDATE service_items SET ref_json = ? WHERE id = ?').run(JSON.stringify(ref), itemId)
  return ref
}
