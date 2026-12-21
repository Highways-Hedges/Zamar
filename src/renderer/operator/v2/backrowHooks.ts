// Shared state for the back-row check and the test patterns in the main window.

import { useEffect, useState } from 'react'
import type { RoomSettings, TestPatternId } from '../../../shared/v2/backrow'

/** The room's measurements, kept up to date. Null while loading. */
export function useRoom(): RoomSettings | null {
  const [room, setRoom] = useState<RoomSettings | null>(null)
  useEffect(() => {
    const api = window.zamar.v2.backrow
    void api.room().then(setRoom).catch(() => undefined)
    return api.onRoom(setRoom)
  }, [])
  return room
}

/** The test pattern on the big screen now, or null. */
export function usePattern(): TestPatternId | null {
  const [p, setP] = useState<TestPatternId | null>(null)
  useEffect(() => {
    const api = window.zamar.v2.backrow
    void api.pattern().then(setP).catch(() => undefined)
    return api.onPattern(setP)
  }, [])
  return p
}
