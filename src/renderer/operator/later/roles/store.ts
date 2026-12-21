// Who is signed in, shared by every screen of the operator window. The main
// process decides; this copy only greys out buttons and explains refusals.

import { useEffect, useState } from 'react'
import { decide, refusedNeed, ROLES_OFF, type Need, type RolesState } from '../../../../shared/later/roles-rules'
import { rolesApi } from './client'

let current: RolesState = ROLES_OFF
const listeners = new Set<(s: RolesState) => void>()
/** Told only about changes made after start-up (sign-in, switch person, campus). */
const changeListeners = new Set<(s: RolesState) => void>()
let started = false

function set(s: RolesState): void {
  current = s
  for (const cb of listeners) cb(s)
}

function start(): void {
  if (started) return
  started = true
  void rolesApi.state().then(set)
  rolesApi.onChange((s) => {
    set(s)
    for (const cb of changeListeners) cb(s)
  })
}

export function rolesNow(): RolesState {
  return current
}

export function useRoles(): RolesState {
  start()
  const [s, setS] = useState(current)
  useEffect(() => {
    setS(current)
    listeners.add(setS)
    return () => void listeners.delete(setS)
  }, [])
  return s
}

/** Run `cb` whenever someone signs in or out, or the campus changes (not on the first load). */
export function onRolesChanged(cb: (s: RolesState) => void): () => void {
  start()
  changeListeners.add(cb)
  return () => void changeListeners.delete(cb)
}

/** May the person signed in now do this action? */
export function can(channel: string, s: RolesState = current): boolean {
  return decide(s.on, s.person?.role ?? null, channel) === null
}

/** The words key explaining why an action is not allowed, or null when it is. */
export function whyNot(channel: string, s: RolesState = current): 'roles.refused.signin' | 'roles.refused.planner' | 'roles.refused.admin' | null {
  const refused = decide(s.on, s.person?.role ?? null, channel)
  return refused ? reasonKey(refusedNeed(refused)) : null
}

export function reasonKey(need: Need | 'signin' | null): 'roles.refused.signin' | 'roles.refused.planner' | 'roles.refused.admin' {
  return need === 'admin' ? 'roles.refused.admin' : need === 'planner' ? 'roles.refused.planner' : 'roles.refused.signin'
}

// ---- telling the person when something was refused

const refusedListeners = new Set<(key: ReturnType<typeof reasonKey>) => void>()

export function onRoleRefused(cb: (key: ReturnType<typeof reasonKey>) => void): () => void {
  refusedListeners.add(cb)
  return () => void refusedListeners.delete(cb)
}

function showRefused(key: ReturnType<typeof reasonKey>): void {
  for (const cb of refusedListeners) cb(key)
}

/** For buttons that open an editing screen: when not allowed, say why and return true. */
export function refuseByRole(channel: string): boolean {
  const why = whyNot(channel)
  if (why) showRefused(why)
  return !!why
}

/** Any action the main process refused, from any screen, ends up as a short note. */
export function watchRoleRefusals(): () => void {
  const onRejection = (e: PromiseRejectionEvent) => {
    const need = refusedNeed(e.reason)
    if (need) {
      e.preventDefault()
      showRefused(reasonKey(need))
    }
  }
  window.addEventListener('unhandledrejection', onRejection)
  return () => window.removeEventListener('unhandledrejection', onRejection)
}
