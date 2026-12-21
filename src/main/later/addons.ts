// Add-ons made by other people: the main-process side.

import type { LaterParts, LaterFeature } from './parts'

export function setupAddons(_p: LaterParts): LaterFeature {
  return { stop() {} }
}
