// The last version 1 leftovers, each area in its own file so they stay apart.
import type { V1Parts } from '../v1'
import { setupImport } from './import'
import { setupEditor } from './editor'
import { setupSystem } from './system'
import { setupEffects } from './effects'
import { setupSafety } from './safety'

export function setupV1b(p: V1Parts): { stop(): void } {
  const parts = [setupImport(p), setupEditor(p), setupSystem(p), setupEffects(p), setupSafety(p)]
  return { stop: () => parts.forEach((x) => x.stop()) }
}
