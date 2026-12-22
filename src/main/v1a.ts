// Version 1 leftovers for running the service live, wired up in one place so
// index.ts only needs a few lines: typed announcement and blank slides, saved
// looks, rehearse mode, clearing only the background, finding songs by tag,
// and fixing a typo for today only. Pure logic is in src/shared/v1a.ts.

import { randomUUID } from 'node:crypto'
import type { IpcMainInvokeEvent } from 'electron'
import type { ItemRef, ServiceItem, Theme } from '../shared/types'
import { DEFAULT_THEME } from '../shared/types'
import type { Translate } from '../shared/words'
import { addFix, cleanFixes, cleanLooks, cleanOutline, cleanTextRef, localDay, MAX_LOOKS, textTitle, uniqueLookName, type SavedLook, type TextItemRef, type TodayFix } from '../shared/v1a'
import type { BibleStore } from './bibles'
import { buildItem, itemHooks } from './items'
import { getSetting, setSetting, type Library } from './library'
import type { LiveController } from './live'
import { addServiceItem, moveServiceItem, serviceItems } from './services'
import { songTags } from './songs'

type Handler = (e: IpcMainInvokeEvent, ...args: never[]) => unknown

export interface V1aParts {
  lib: Library
  bibles: BibleStore
  live: LiveController
  /** The usual look. */
  theme(): Theme
  /** Save the usual look and redraw everything. */
  setTheme(t: Theme): void
  /** Rebuild what is on screen from the library. */
  refreshLive(): void
  broadcast(channel: string, payload: unknown): void
  /** Registers through the Sunday lock (changing actions are refused while it is on). */
  handle(channel: string, fn: Handler): void
  t: Translate
}

export interface V1a {
  /** The look the big screen uses now: the live item's own look, or the usual one. */
  shownTheme(): Theme
}

const LOOKS = 'looks'
const FIXES = 'v1a.todayFixes'

export function setupV1a(p: V1aParts): V1a {
  const looks = (): SavedLook[] => cleanLooks(getSetting<unknown>(p.lib, LOOKS, []))
  const today = () => localDay(new Date())
  const fixes = (): TodayFix[] => cleanFixes(getSetting<unknown>(p.lib, FIXES, []), today())

  itemHooks.fixes = fixes
  itemHooks.look = (id) => {
    const l = looks().find((x) => x.id === id)
    return l ? { ...DEFAULT_THEME, ...l.theme } : null
  }
  itemHooks.blankName = p.t('text.blankName')
  itemHooks.textName = p.t('text.defaultName')
  itemHooks.slideLabel = (n) => p.t('text.slideLabel', { n })

  const saveLooks = (next: SavedLook[]): SavedLook[] => {
    setSetting(p.lib, LOOKS, next.slice(0, MAX_LOOKS))
    const out = looks()
    p.broadcast('looks:changed', out)
    // An item on screen may use the look that changed.
    p.refreshLive()
    return out
  }

  const { handle: h, lib, live } = p

  // ---- songs by tag
  h('v1a:songTags', () => songTags(lib.db))

  // ---- saved looks
  h('looks:list', () => looks())
  h('looks:saveCurrent', (_e, name: string) => {
    const all = looks()
    if (all.length >= MAX_LOOKS) return all
    return saveLooks([...all, { id: randomUUID(), name: uniqueLookName(all, String(name ?? '')), theme: p.theme() }])
  })
  h('looks:saveOver', (_e, id: string) => saveLooks(looks().map((l) => (l.id === id ? { ...l, theme: p.theme() } : l))))
  h('looks:apply', (_e, id: string) => {
    const l = looks().find((x) => x.id === id)
    if (l) p.setTheme({ ...DEFAULT_THEME, ...l.theme, outline: cleanOutline(l.theme.outline) })
    return p.theme()
  })
  h('looks:rename', (_e, id: string, name: string) => {
    const others = looks().filter((l) => l.id !== id)
    return saveLooks(looks().map((l) => (l.id === id ? { ...l, name: uniqueLookName(others, String(name ?? '')) } : l)))
  })
  h('looks:remove', (_e, id: string) => saveLooks(looks().filter((l) => l.id !== id)))

  // ---- rehearse and clear only the background (allowed while locked: they run the service)
  h('live:rehearse', (_e, on: boolean) => live.setRehearse(!!on))
  h('live:noBackground', (_e, on: boolean) => live.setNoBackground(!!on))

  // ---- fix a typo for today only
  h('live:fixToday', (_e, newText: string) => {
    const s = live.state
    const slide = s.item?.slides[s.index]
    if (!s.item || s.item.ref.kind !== 'song' || !slide || slide.content.kind !== 'song') return false
    const to = String(newText ?? '').replace(/\r\n?/g, '\n').trim()
    if (!to) return false
    setSetting(lib, FIXES, addFix(fixes(), { songId: s.item.ref.songId, from: slide.content.text, to, day: today() }))
    p.refreshLive()
    return true
  })
  h('live:unfixToday', () => {
    const s = live.state
    const slide = s.item?.slides[s.index]
    if (!s.item || s.item.ref.kind !== 'song' || !slide || slide.content.kind !== 'song') return false
    const songId = s.item.ref.songId
    const text = slide.content.text.trim()
    const all = fixes()
    const left = all.filter((f) => !(f.songId === songId && f.to.trim() === text))
    if (left.length === all.length) return false
    setSetting(lib, FIXES, left)
    p.refreshLive()
    return true
  })

  // ---- typed slides in the service list
  const itemRow = (itemId: number) => lib.db.prepare('SELECT service_id, ref_json FROM service_items WHERE id = ?').get(itemId) as { service_id: number; ref_json: string } | undefined
  const titleOf = (ref: TextItemRef) => textTitle(ref, p.t('text.blankName'), p.t('text.defaultName'))
  /** An item in the list changed: if it is the one on screen, show the new version on the same slide. */
  const changedOnScreen = (itemId: number, ref: ItemRef) => {
    if (live.state.serviceItemId !== itemId || !live.state.item) return
    const rebuilt = buildItem(lib.db, p.bibles, ref, p.theme())
    if (rebuilt) live.refreshItem(rebuilt)
  }
  h('services:addText', (_e, serviceId: number, raw: unknown, after: number | null) => {
    const ref = cleanTextRef(raw)
    const list = addServiceItem(lib.db, Number(serviceId), ref, titleOf(ref))
    const added = list[list.length - 1]
    if (after == null || !added) return list
    const at = list.findIndex((x) => x.id === after)
    if (at < 0) return list
    return moveServiceItem(lib.db, added.id, at + 1 - (list.length - 1))
  })
  h('services:editText', (_e, itemId: number, raw: unknown): ServiceItem[] => {
    const row = itemRow(Number(itemId))
    if (!row) return []
    const old = JSON.parse(row.ref_json) as ItemRef
    if (old.kind !== 'text') return serviceItems(lib.db, row.service_id)
    const ref: ItemRef = { ...cleanTextRef(raw), ...(old.look ? { look: old.look } : {}), ...(old.fx ? { fx: old.fx } : {}) }
    lib.db.prepare('UPDATE service_items SET ref_json = ?, title = ? WHERE id = ?').run(JSON.stringify(ref), titleOf(ref as TextItemRef), Number(itemId))
    changedOnScreen(Number(itemId), ref)
    return serviceItems(lib.db, row.service_id)
  })
  h('services:useLook', (_e, itemId: number, lookId: string): ServiceItem[] => {
    const row = itemRow(Number(itemId))
    if (!row) return []
    const old = JSON.parse(row.ref_json) as ItemRef
    const ref = { ...old } as ItemRef
    if (lookId && looks().some((l) => l.id === lookId)) ref.look = String(lookId)
    else delete ref.look
    lib.db.prepare('UPDATE service_items SET ref_json = ? WHERE id = ?').run(JSON.stringify(ref), Number(itemId))
    changedOnScreen(Number(itemId), ref)
    return serviceItems(lib.db, row.service_id)
  })

  return {
    shownTheme: () => live.onAir().item?.theme ?? p.theme()
  }
}
