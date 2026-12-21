// Several projectors joined into one wide picture: the main-process side.

import type { LaterParts, LaterFeature } from './parts'

export function setupSpan(_p: LaterParts): LaterFeature {
  return { stop() {} }
}
