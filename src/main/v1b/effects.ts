// Main-process glue for the v1 leftovers, area "effects". Called once from setupV1b.
import type { V1Parts } from '../v1'

export function setupEffects(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
