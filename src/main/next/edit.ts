// Piece B, "Editing and looks": undo and redo for the service list, find and replace in the song editor, an effect for one song or slide, an accent colour in the look.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named edit-*.ts. Its channels start with "edit2:".
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { V1Parts } from '../v1'
import type { ItemRef } from '../../shared/types'
import { blockedWhenLocked, LOCKED_ERROR } from '../../shared/safety'
import { fxHome, type ItemFx } from '../../shared/next/edit-fx'
import type { ListChange, ListState, ListSteps } from '../../shared/next/edit-list'
import { checkGate } from '../later/gate'
import { buildItem, itemHooks } from '../items'
import { fxOf, setLibraryFx, setListFx } from './edit-fx'
import { ListUndo } from './edit-list'
import { printChart, saveChartPdf } from './edit-chart'

/** What the window is told about an item's own effects. */
export interface FxAnswer {
  /** Kept with the song or slide show ('library'), with this place in the list ('list'), or not possible here (null). */
  where: 'library' | 'list' | null
  fx: ItemFx | null
}

export function setupEdit(p: V1Parts): { stop(): void } {
  const db = p.lib.db
  const undo = new ListUndo(db)
  /** The service list the window has open. */
  let open: number | null = null

  /** The Sunday lock lives in sunday-lock.json; read it fresh so this never disagrees with the lock itself. */
  const locked = (): boolean => {
    try {
      return !!JSON.parse(fs.readFileSync(path.join(p.lib.root, 'sunday-lock.json'), 'utf8')).locked
    } catch {
      return false
    }
  }
  /**
   * An action of this piece. Who may do it is in the permission table under its
   * own name; the Sunday lock treats it like the older action `like`.
   */
  const handle = (channel: string, like: string | null, fn: (e: IpcMainInvokeEvent, ...a: never[]) => unknown) => {
    ipcMain.handle(channel, (e, ...args) => {
      if (like && blockedWhenLocked(like) && locked()) throw new Error(LOCKED_ERROR)
      const refused = checkGate(channel)
      if (refused) throw new Error(refused)
      return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(e, ...args)
    })
  }

  const steps = (): ListSteps => (open === null ? { undo: null, redo: null } : undo.steps(open))
  const tell = () => p.broadcast('edit2:list:changed', steps())
  /** The window reloads its lists and rebuilds what is picked (the same call a change from another computer makes). */
  const reload = () => p.broadcast('v2:sync:changed', 0)

  /** The item on the big screen changed underneath it: show the new version on the same slide. */
  const refreshLive = (same: (ref: ItemRef, serviceItemId: number | null) => ItemRef | null) => {
    const s = p.live.state
    if (!s.item) return
    const ref = same(s.item.ref, s.serviceItemId)
    if (!ref) return
    const rebuilt = buildItem(db, p.bibles, ref, p.theme())
    if (rebuilt) p.live.refreshItem(rebuilt)
  }

  // ---- undo and redo for the service list
  // The window says which list is open each time the list on screen changes
  // (the phone remote listens to the same message). That is when to look for a new step.
  const onService = (_e: unknown, id: unknown) => {
    open = typeof id === 'number' ? id : null
    if (open !== null) undo.see(open)
    tell()
  }
  ipcMain.on('remote:service', onService)

  handle('edit2:list:steps', null, () => steps())
  handle('edit2:list:step', 'services:move', (_e, which: 'undo' | 'redo'): ListChange | null => {
    if (open === null) return null
    const dir = which === 'redo' ? 'redo' : 'undo'
    const plan = undo.steps(open)[dir]
    if (!plan) return null
    // Taking things out of the list is refused while the Sunday lock is on, as the ✕ button is.
    if (plan.removes && locked() && blockedWhenLocked('services:removeItem')) throw new Error(LOCKED_ERROR)
    const done = undo.step(open, dir)
    if (!done) return null
    showChanged(done.before, done.after)
    reload()
    tell()
    return plan
  })
  /** After a step: if the item on screen is still in the list but changed (its words, look or effect), show it as it is now. */
  const showChanged = (before: ListState, after: ListState) => {
    refreshLive((_ref, itemId) => {
      if (itemId === null) return null
      const was = before.find((r) => r.id === itemId)
      const is = after.find((r) => r.id === itemId)
      return was && is && was.ref !== is.ref ? (JSON.parse(is.ref) as ItemRef) : null
    })
  }

  // ---- an effect for one song or one slide
  itemHooks.fx = fxOf
  const inList = (itemId: unknown): itemId is number => typeof itemId === 'number' && !!db.prepare('SELECT 1 FROM service_items WHERE id = ?').get(itemId)

  handle('edit2:fx:get', null, (_e, ref: ItemRef, itemId: number | null): FxAnswer => {
    const home = ref && typeof ref === 'object' ? fxHome(ref, inList(itemId)) : null
    if (!home) return { where: null, fx: null }
    if (home.where === 'list') {
      const row = db.prepare('SELECT ref_json FROM service_items WHERE id = ?').get(itemId) as { ref_json: string }
      return { where: 'list', fx: fxOf(db, JSON.parse(row.ref_json) as ItemRef) }
    }
    return { where: 'library', fx: fxOf(db, ref) }
  })
  const put = (ref: ItemRef, itemId: number | null, raw: unknown): FxAnswer => {
    const home = ref && typeof ref === 'object' ? fxHome(ref, inList(itemId)) : null
    if (!home) return { where: null, fx: null }
    if (home.where === 'library') {
      const fx = setLibraryFx(db, home.kind, home.id, raw)
      // On screen right now (from the list or not): play the new choice from the next slide change on.
      refreshLive((live) => (fxHome(live, true)?.where === 'library' && JSON.stringify(fxHome(live, true)) === JSON.stringify(home) ? live : null))
      reload()
      return { where: 'library', fx }
    }
    const saved = setListFx(db, itemId as number, raw)
    refreshLive((_live, liveId) => (liveId === itemId ? saved : null))
    reload()
    return { where: 'list', fx: saved ? fxOf(db, saved) : null }
  }
  // Two names, so each follows the right older rule: changing a song is refused
  // while the Sunday lock is on; changing a typed slide in today's list is not.
  handle('edit2:fx:putLibrary', 'songs:save', (_e, ref: ItemRef, raw: unknown) => (fxHome(ref, false)?.where === 'library' ? put(ref, null, raw) : { where: null, fx: null }))
  handle('edit2:fx:putList', 'services:editText', (_e, ref: ItemRef, itemId: number, raw: unknown) => (fxHome(ref, inList(itemId))?.where === 'list' ? put(ref, itemId, raw) : { where: null, fx: null }))

  // ---- printed chord charts (the song editor's "Chord chart")
  handle('edit2:chart:print', null, (_e, song: unknown, options: unknown) => printChart(p, song, options))
  handle('edit2:chart:pdf', null, (_e, song: unknown, options: unknown) => saveChartPdf(p, song, options))

  return {
    stop() {
      ipcMain.removeListener('remote:service', onService)
      for (const ch of ['edit2:list:steps', 'edit2:list:step', 'edit2:fx:get', 'edit2:fx:putLibrary', 'edit2:fx:putList', 'edit2:chart:print', 'edit2:chart:pdf']) ipcMain.removeHandler(ch)
      itemHooks.fx = () => null
    }
  }
}
