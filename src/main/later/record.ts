// Recording and streaming from inside Zamar: the main-process side.

import type { LaterParts, LaterFeature } from './parts'

export function setupRecord(_p: LaterParts): LaterFeature {
  return { stop() {} }
}
