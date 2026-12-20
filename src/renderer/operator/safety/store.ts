// What the Sunday safety screens share: the lock, the countdown and message,
// and the note shown when the lock refuses a change.

import { useEffect, useState } from 'react'
import { EMPTY_OVERLAY, isLockedError, type LockState, type OverlayState } from '../../../shared/safety'

const UNLOCKED: LockState = { locked: false, hasPin: false, autoSunday: false }

export function useLock(): LockState {
  const [s, set] = useState<LockState>(UNLOCKED)
  useEffect(() => {
    void window.zamar.safety.lock.get().then(set)
    return window.zamar.safety.lock.onChange(set)
  }, [])
  return s
}

export function useOverlay(): OverlayState {
  const [o, set] = useState<OverlayState>(EMPTY_OVERLAY)
  useEffect(() => {
    void window.zamar.safety.overlay.get().then(set)
    return window.zamar.safety.overlay.onChange(set)
  }, [])
  return o
}

/** The time now, refreshed while `active`, for clocks on screen. */
export function useNow(active: boolean, every = 500): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(id)
  }, [active, every])
  return now
}

const refusedListeners = new Set<() => void>()

/** Tell the person the lock stopped something. */
export function showRefused(): void {
  for (const cb of refusedListeners) cb()
}

export function onRefused(cb: () => void): () => void {
  refusedListeners.add(cb)
  return () => refusedListeners.delete(cb)
}

/** For buttons that open an editing screen: when locked, say so and return true. */
export function refuseIfLocked(lock: LockState): boolean {
  if (lock.locked) showRefused()
  return lock.locked
}

/** Any change the lock refuses, from any screen, ends up here. */
export function watchRefusals(): () => void {
  const onRejection = (e: PromiseRejectionEvent) => {
    if (isLockedError(e.reason)) {
      e.preventDefault()
      showRefused()
    }
  }
  window.addEventListener('unhandledrejection', onRejection)
  return () => window.removeEventListener('unhandledrejection', onRejection)
}

/** The message of an error from the main process, without Electron's prefix. */
export function errorText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
