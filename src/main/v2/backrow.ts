// Version 2 "backrow" feature: main-process side. Wired up from src/main/v2.ts.
// The room's measurements (for the back-row check) and test patterns on the big screen.

import { gatedHandle } from '../later/gate'
import { app } from 'electron'
import type { V2Feature, V2Parts } from '../v2'
import { getSetting, setSetting } from '../library'
import { cleanRoom, defaultUnit, isTestPattern, nextPattern, NO_PATTERN, PATTERN_TIMEOUT, type PatternEvent, type PatternState, type RoomSettings } from '../../shared/v2/backrow'

const ROOM_KEY = 'v2.backrow.room'

export function setupBackrow(p: V2Parts): V2Feature {
  let country = ''
  try {
    country = app.getLocaleCountryCode()
  } catch {
    // unknown: metres
  }
  const room = (): RoomSettings => cleanRoom(getSetting<unknown>(p.lib, ROOM_KEY, null), defaultUnit(country))

  // The test pattern lives only in memory: it never comes back after a restart.
  let state: PatternState = NO_PATTERN
  let timer: NodeJS.Timeout | null = null
  const apply = (e: PatternEvent) => {
    const next = nextPattern(state, e)
    if (next === state) return
    state = next
    if (timer) clearTimeout(timer)
    timer = null
    if (state.pattern) {
      const since = state.since
      timer = setTimeout(() => apply({ type: 'tick', now: since + PATTERN_TIMEOUT }), PATTERN_TIMEOUT + 50)
    }
    try {
      p.projector.send()
    } catch {
      // the big screen is closing
    }
    p.broadcast('v2:backrow:pattern', state.pattern)
  }

  gatedHandle('v2:backrow:room', () => room())
  p.safety.handle('v2:backrow:setRoom', (_e, patch: Partial<RoomSettings>) => {
    const next = cleanRoom({ ...room(), ...(patch && typeof patch === 'object' ? patch : {}) }, room().unit)
    setSetting(p.lib, ROOM_KEY, next)
    p.broadcast('v2:backrow:room', next)
    return next
  })
  gatedHandle('v2:backrow:pattern', () => state.pattern)
  // Under the Sunday lock this is refused (its name starts with "set"): no test pattern mid-service.
  p.safety.handle('v2:backrow:setPattern', (_e, id: string) => {
    apply({ type: 'show', pattern: isTestPattern(id) ? id : 'grid', now: Date.now(), projectorOn: p.projector.status().projectorOn })
    return state.pattern
  })
  gatedHandle('v2:backrow:patternOff', () => apply({ type: 'off' }))

  // Anything that means the service is going on takes the pattern off at once.
  const offs = [p.live.onChange(() => apply({ type: 'live' })), p.safety.overlay.onChange(() => apply({ type: 'overlay' }))]

  return {
    frame: () => (state.pattern ? { testPattern: state.pattern } : {}),
    stop: () => {
      if (timer) clearTimeout(timer)
      offs.forEach((o) => o())
    }
  }
}
