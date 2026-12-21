// Main-process glue for the v1 leftovers, area "system". Called once from setupV1b.
import type { V1Parts } from '../v1'

export function setupSystem(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
