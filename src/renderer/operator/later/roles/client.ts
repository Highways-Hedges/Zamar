// Typed calls to the permissions part of the main process (src/main/later/roles.ts).

import type { Campus, LogEntry, Person, RolesState } from '../../../../shared/later/roles-rules'

const call = <T>(ch: string, ...args: unknown[]) => window.zamar.later.call<T>(ch, ...args)

export type SignInResult = { ok: true; state: RolesState } | { ok: false; wait: number }
export type RecoverResult = { ok: true; code: string; state: RolesState } | { ok: false; wait: number }

export interface PersonInput {
  id?: string
  name: string
  role: string
  campuses: string[]
  pin?: string
}

export const rolesApi = {
  state: () => call<RolesState>('roles:state'),
  signIn: (id: string, pin: string) => call<SignInResult>('roles:signIn', id, pin),
  signOut: () => call<RolesState>('roles:signOut'),
  recover: (code: string, id: string, newPin: string) => call<RecoverResult>('roles:recover', code, id, newPin),
  people: () => call<Person[]>('roles:people'),
  setOn: (on: boolean, first?: { name: string; pin: string }) => call<{ state: RolesState; code: string | null }>('roles:setOn', on, first),
  savePerson: (p: PersonInput) => call<Person[]>('roles:savePerson', p),
  removePerson: (id: string) => call<Person[]>('roles:removePerson', id),
  createRecovery: () => call<string>('roles:createRecovery'),
  saveCampus: (c: Partial<Campus> & { name: string }) => call<RolesState>('roles:saveCampus', c),
  removeCampus: (id: string) => call<RolesState>('roles:removeCampus', id),
  setCampus: (id: string) => call<RolesState>('roles:setCampus', id),
  log: () => call<LogEntry[]>('roles:log'),
  onChange: (cb: (s: RolesState) => void) => window.zamar.later.on<RolesState>('roles:changed', cb)
}

/** The error code from a refused set-up change (roles.pro.err.<code>), or null. */
export function rolesErrorCode(e: unknown): string | null {
  const m = String(e instanceof Error ? e.message : e).match(/roles-error:(\w+)/)
  return m ? m[1] : null
}
