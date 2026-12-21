// Bible verses found by listening to the preacher: the main-process side.

import type { LaterParts, LaterFeature } from './parts'

export function setupListen(_p: LaterParts): LaterFeature {
  return { stop() {} }
}
