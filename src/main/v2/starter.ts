// Version 2 "starter" feature: main-process side. Wired up from src/main/v2.ts.
// The free starter pack (resources/starter) and ready-made countdowns.

import { gatedHandle } from '../later/gate'
import { app } from 'electron'
import path from 'node:path'
import type { V2Feature, V2Parts } from '../v2'
import { countdownEnd, STARTER_COUNTDOWNS } from '../../shared/v2/starter'
import { addPack, packStatus, storePack } from './starter-pack'

/** Where the pack is: next to the app when installed, in the project while developing. */
export function starterDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'starter') : path.join(app.getAppPath(), 'resources', 'starter')
}

export function setupStarter(p: V2Parts): V2Feature {
  const dir = starterDir()
  const mediaDir = p.lib.mediaDir
  gatedHandle('v2:starter:status', () => packStatus(p.lib.db, dir, mediaDir))
  gatedHandle('v2:starter:add', () => addPack(p.lib.db, dir, mediaDir))
  gatedHandle('v2:starter:addOne', (_e, file: string) => addPack(p.lib.db, dir, mediaDir, [String(file)]).items[0] ?? null)
  gatedHandle('v2:starter:files', () => storePack(dir, mediaDir))
  gatedHandle('v2:starter:countdown', (_e, lookId: string, minutes: number, label: string) => {
    const look = STARTER_COUNTDOWNS.find((l) => l.id === lookId) ?? STARTER_COUNTDOWNS[STARTER_COUNTDOWNS.length - 1]
    let background: string | undefined
    try {
      if (look.asset) background = storePack(dir, mediaDir, [look.asset])[look.asset]
    } catch {
      // No background file: the plain countdown still works.
    }
    p.safety.overlay.setCountdown({ endsAt: countdownEnd(Date.now(), minutes), label: String(label ?? '').slice(0, 80), place: 'full', background })
  })
  return {}
}
