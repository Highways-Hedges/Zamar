// The operator window's typed way to talk to the joined-screens part of Zamar.

import type { SpanInfo } from '../../../../shared/later/span'
import type { SpanSettings } from '../../../../shared/later/span-tiles'

const call = <T,>(channel: string, ...args: unknown[]) => window.zamar.later.call<T>(channel, ...args)

export const spanApi = {
  get: () => call<SpanInfo>('span:get'),
  save: (patch: Partial<SpanSettings>) => call<SpanInfo>('span:save', patch),
  setLineup: (on: boolean) => call<SpanInfo>('span:setLineup', on),
  /** Always allowed, even under the Sunday lock. */
  hideLineup: () => call<SpanInfo>('span:hideLineup'),
  /** Tests only (pretend displays). */
  testScreens: (n: number) => call<SpanInfo>('span:testScreens', n),
  onInfo: (cb: (i: SpanInfo) => void) => window.zamar.later.on<SpanInfo>('span:info', cb)
}
