// The 15 new features, built as five pieces side by side. Each piece owns one
// file here; this is the only place that knows about all five.
import type { V1Parts } from '../v1'
import { setupBring } from './bring'
import { setupEdit } from './edit'
import { setupStage } from './stage'
import { setupKeep } from './keep'
import { setupGuide } from './guide'

export function setupNext(p: V1Parts): { stop(): void } {
  const parts = [setupBring(p), setupEdit(p), setupStage(p), setupKeep(p), setupGuide(p)]
  return { stop: () => parts.forEach((x) => x.stop()) }
}
