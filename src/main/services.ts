import type { DatabaseSync } from 'node:sqlite'
import type { ItemRef, Service, ServiceItem } from '../shared/types'

/** With several campuses, each computer sees only its own campus's lists (src/main/later/roles.ts). */
export interface ServiceScope {
  /** The campus new lists belong to. */
  campusId: string
  /** Does a list with this campus belong here? */
  keep(campusId: string | null): boolean
}

let scope: ServiceScope | null = null

export function setServiceScope(s: ServiceScope | null): void {
  scope = s
}

export function listServices(db: DatabaseSync): Service[] {
  const s = scope
  if (!s) return db.prepare('SELECT id, name, date FROM services ORDER BY date DESC, id DESC').all() as unknown as Service[]
  const rows = db
    .prepare('SELECT s.id, s.name, s.date, c.campus_id FROM services s LEFT JOIN service_campus c ON c.service_id = s.id ORDER BY s.date DESC, s.id DESC')
    .all() as unknown as (Service & { campus_id: string | null })[]
  return rows.filter((r) => s.keep(r.campus_id)).map(({ campus_id: _c, ...rest }) => rest)
}

export function createService(db: DatabaseSync, name: string): Service {
  const res = db.prepare('INSERT INTO services(name) VALUES (?)').run(name.trim() || 'Service')
  if (scope) db.prepare('INSERT OR REPLACE INTO service_campus(service_id, campus_id) VALUES (?, ?)').run(Number(res.lastInsertRowid), scope.campusId)
  return db.prepare('SELECT id, name, date FROM services WHERE id = ?').get(Number(res.lastInsertRowid)) as unknown as Service
}

export function renameService(db: DatabaseSync, id: number, name: string): void {
  db.prepare('UPDATE services SET name = ? WHERE id = ?').run(name.trim() || 'Service', id)
}

export function deleteService(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM services WHERE id = ?').run(id)
}

export function serviceItems(db: DatabaseSync, serviceId: number): ServiceItem[] {
  const rows = db
    .prepare('SELECT id, service_id, position, ref_json, title FROM service_items WHERE service_id = ? ORDER BY position, id')
    .all(serviceId) as { id: number; service_id: number; position: number; ref_json: string; title: string }[]
  return rows.map((r) => ({ id: r.id, serviceId: r.service_id, position: r.position, ref: JSON.parse(r.ref_json) as ItemRef, title: r.title }))
}

function renumber(db: DatabaseSync, serviceId: number, ids: number[]): void {
  const upd = db.prepare('UPDATE service_items SET position = ? WHERE id = ?')
  ids.forEach((id, i) => upd.run(i, id))
  void serviceId
}

export function addServiceItem(db: DatabaseSync, serviceId: number, ref: ItemRef, title: string): ServiceItem[] {
  const max = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM service_items WHERE service_id = ?').get(serviceId) as { m: number }
  db.prepare('INSERT INTO service_items(service_id, position, ref_json, title) VALUES (?, ?, ?, ?)').run(serviceId, max.m + 1, JSON.stringify(ref), title)
  return serviceItems(db, serviceId)
}

export function moveServiceItem(db: DatabaseSync, itemId: number, delta: number): ServiceItem[] {
  const row = db.prepare('SELECT service_id FROM service_items WHERE id = ?').get(itemId) as { service_id: number } | undefined
  if (!row) return []
  const items = serviceItems(db, row.service_id)
  const i = items.findIndex((x) => x.id === itemId)
  const j = Math.max(0, Math.min(items.length - 1, i + delta))
  const ids = items.map((x) => x.id)
  ids.splice(j, 0, ...ids.splice(i, 1))
  renumber(db, row.service_id, ids)
  return serviceItems(db, row.service_id)
}

export function removeServiceItem(db: DatabaseSync, itemId: number): ServiceItem[] {
  const row = db.prepare('SELECT service_id FROM service_items WHERE id = ?').get(itemId) as { service_id: number } | undefined
  if (!row) return []
  db.prepare('DELETE FROM service_items WHERE id = ?').run(itemId)
  return serviceItems(db, row.service_id)
}
