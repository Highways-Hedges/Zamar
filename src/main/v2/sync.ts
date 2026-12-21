// Version 2 "sync" feature: share songs and lists with other church computers
// through a shared folder. Wired up from src/main/v2.ts; the rules are in
// ./sync-engine.ts. Rounds run on start, every 2 minutes, and a few seconds
// after a change here. A missing folder quietly pauses sharing.
//
// Not done: direct computer-to-computer sharing over the network. A network
// share or a cloud folder already covers it without opening ports, pairing
// computers or both having to be on at once.

import { dialog } from 'electron'
import os from 'node:os'
import path from 'node:path'
import type { V2Feature, V2Parts } from '../v2'
import { getSetting, setSetting } from '../library'
import { SHARE_DIR, type ShareStatus } from '../../shared/v2/sync'
import { localFingerprint, newComputerId, ShareEngine } from './sync-engine'

const FOLDER_KEY = 'v2.sync.folder'
const ID_KEY = 'v2.sync.computerId'
const EVERY_MS = 2 * 60 * 1000
const AFTER_CHANGE_MS = 4000
const WATCH_MS = 5000

export function setupSync(p: V2Parts): V2Feature {
  const { lib } = p
  let computerId = getSetting<string>(lib, ID_KEY, '')
  if (!computerId) {
    computerId = newComputerId()
    setSetting(lib, ID_KEY, computerId)
  }
  const computerName = os.hostname() || 'This computer'

  let engine: ShareEngine | null = null
  let running = false
  let again = false
  let lastPrint = ''
  let soon: ReturnType<typeof setTimeout> | null = null
  const timers: ReturnType<typeof setInterval>[] = []

  const folder = () => getSetting<string | null>(lib, FOLDER_KEY, null)

  let status: ShareStatus = {
    on: !!folder(),
    folder: folder(),
    state: folder() ? 'working' : 'off',
    note: '',
    lastShared: getSetting<number>(lib, 'v2.sync.lastShared', 0),
    counts: { songs: 0, services: 0, media: 0 },
    received: 0,
    problems: [],
    computerName
  }

  const publish = (patch: Partial<ShareStatus>) => {
    status = { ...status, ...patch }
    p.broadcast('v2:sync:status', status)
  }

  const makeEngine = () => {
    const f = folder()
    engine = f
      ? new ShareEngine({
          lib,
          folder: f,
          computerId,
          computerName,
          live: () => {
            const s = p.live.state
            const ref = s.item?.ref
            return {
              songId: ref?.kind === 'song' ? ref.songId : undefined,
              mediaId: ref?.kind === 'media' ? ref.mediaId : undefined,
              presentationId: ref?.kind === 'presentation' ? ref.presentationId : undefined,
              serviceItemId: s.serviceItemId
            }
          },
          bibles: {
            has: (id) => !!p.bibles.get(id),
            fallback: () => {
              const list = p.bibles.list()
              return (list.find((b) => b.bundled) ?? list[0])?.id ?? null
            }
          }
        })
      : null
  }

  async function round(): Promise<ShareStatus> {
    if (!engine) {
      publish({ on: false, folder: null, state: 'off', note: '' })
      return status
    }
    if (running) {
      again = true
      return status
    }
    running = true
    publish({ state: 'working' })
    try {
      const r = await engine.round()
      lastPrint = localFingerprint(lib.db)
      if (r.ok) {
        const now = Date.now()
        setSetting(lib, 'v2.sync.lastShared', now)
        publish({
          state: 'ok',
          note: r.waiting ? 'waitingLive' : '',
          lastShared: now,
          counts: r.counts,
          received: r.received || status.received,
          problems: r.problems.slice(0, 20)
        })
        if (r.received) p.broadcast('v2:sync:changed', r.received)
      } else {
        publish({ state: r.note === 'missing' ? 'paused' : 'error', note: r.note })
      }
    } catch (e) {
      console.error('Zamar: sharing round failed', e)
      publish({ state: 'error', note: 'readonly', problems: [e instanceof Error ? e.message : String(e)] })
    } finally {
      running = false
    }
    if (again) {
      again = false
      schedule(AFTER_CHANGE_MS)
    }
    return status
  }

  function schedule(ms: number) {
    if (soon) clearTimeout(soon)
    soon = setTimeout(() => {
      soon = null
      void round()
    }, ms)
  }

  makeEngine()
  if (engine) schedule(3000)
  timers.push(setInterval(() => engine && void round(), EVERY_MS))
  // Notice changes made here (songs saved, lists changed) and share them a few seconds later.
  timers.push(
    setInterval(() => {
      if (!engine || running) return
      try {
        const now = localFingerprint(lib.db)
        if (lastPrint && now !== lastPrint) {
          lastPrint = now
          schedule(AFTER_CHANGE_MS)
        }
      } catch {
        // the database is busy: next time
      }
    }, WATCH_MS)
  )

  ipcHandlers()

  function ipcHandlers() {
    const h = p.safety.handle
    h('v2:sync:status', () => status)
    h('v2:sync:choose', async () => {
      const win = p.window()
      const opts: Electron.OpenDialogOptions = { title: p.t('share.pickTitle'), properties: ['openDirectory', 'createDirectory'] }
      const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      if (res.canceled || !res.filePaths[0]) return status
      let chosen = res.filePaths[0]
      // Picking the "Zamar Shared" folder itself means its parent.
      if (path.basename(chosen) === SHARE_DIR) chosen = path.dirname(chosen)
      setSetting(lib, FOLDER_KEY, chosen)
      makeEngine()
      publish({ on: true, folder: chosen, state: 'working', note: '', problems: [], received: 0 })
      return round()
    })
    h('v2:sync:turnOff', () => {
      setSetting(lib, FOLDER_KEY, null)
      engine = null
      publish({ on: false, folder: null, state: 'off', note: '', problems: [] })
      return status
    })
    h('v2:sync:now', () => round())
  }

  return {
    stop: () => {
      for (const t of timers) clearInterval(t)
      if (soon) clearTimeout(soon)
    }
  }
}
