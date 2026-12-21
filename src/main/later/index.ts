// The "later" features, wired up in one place so index.ts only needs a line.

import type { LaterFeature, LaterParts } from './parts'
import { setupListen } from './listen'
import { setupRecord } from './record'
import { setupRoles } from './roles'
import { setupAddons } from './addons'
import { setupSpan } from './span'

export type { LaterParts } from './parts'

export function setupLater(p: LaterParts): LaterFeature {
  const parts: LaterFeature[] = [setupListen(p), setupRecord(p), setupRoles(p), setupAddons(p), setupSpan(p)]
  return {
    stop() {
      for (const f of parts) {
        try {
          f.stop()
        } catch {
          // quitting anyway
        }
      }
    }
  }
}
