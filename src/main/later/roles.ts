// User permissions and several campuses: the main-process side.
//
// Off by default. When an Admin turns it on, Zamar asks "Who is running today?"
// and every action from the window is checked here (setGate), not only hidden
// in the window. Signing in or out never touches the big screen.
//
// People, campuses and "What changed" live in the library, so a library folder
// shared between computers shares them. Which campus THIS computer is for is
// kept per computer, outside the library (see ComputerCampus).

import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { LaterParts, LaterFeature } from './parts'
import { setGate } from './gate'
import { getSetting, setSetting, setSettingKeys, type Library } from '../library'
import { setServiceScope } from '../services'
import { hashPin, newRecoveryCode, pinMatches, recoveryMatches, type Hashed } from './roles-pin'
import {
  allowedAtCampus,
  campusSettingKey,
  cleanCampuses,
  cleanName,
  cleanRole,
  currentCampus,
  decide,
  isLogged,
  LOG_KEEP,
  peopleProblem,
  serviceAtCampus,
  signInList,
  type Campus,
  type LogEntry,
  type Person,
  type RolesState,
  type SavedPerson
} from '../../shared/later/roles-rules'
import { validPin } from '../../shared/safety'

/** Which campus this computer is for, kept next to Zamar's own config (one entry per library folder). */
export class ComputerCampus {
  constructor(
    private file: string,
    private libraryRoot: string
  ) {}

  private read(): Record<string, string> {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as { campus?: Record<string, string> }
      return raw.campus && typeof raw.campus === 'object' ? raw.campus : {}
    } catch {
      return {}
    }
  }

  get(): string {
    return String(this.read()[this.libraryRoot] ?? '')
  }

  set(id: string): void {
    const all = { ...this.read(), [this.libraryRoot]: id }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      const tmp = this.file + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify({ campus: all }, null, 2))
      fs.renameSync(tmp, this.file)
    } catch (e) {
      console.error('Could not save which campus this computer is for', e)
    }
  }
}

/** Errors the window turns into words (roles.pro.err.<code>). */
class RolesError extends Error {
  constructor(code: string) {
    super('roles-error:' + code)
  }
}

const strip = (p: SavedPerson): Person => ({ id: p.id, name: p.name, role: p.role, campuses: [...p.campuses] })

/** The saved data, read from the library each time so computers sharing it agree. */
export class RolesData {
  constructor(private lib: Library) {}

  on(): boolean {
    return getSetting<boolean>(this.lib, 'roles.on', false) === true
  }

  setOn(on: boolean): void {
    setSetting(this.lib, 'roles.on', on)
  }

  people(): SavedPerson[] {
    const raw = getSetting<unknown>(this.lib, 'roles.people', [])
    if (!Array.isArray(raw)) return []
    return raw
      .filter((p): p is SavedPerson => !!p && typeof p === 'object' && typeof (p as SavedPerson).id === 'string')
      .map((p) => ({
        id: p.id,
        name: cleanName(p.name),
        role: cleanRole(p.role),
        campuses: Array.isArray(p.campuses) ? p.campuses.map(String) : [],
        salt: String(p.salt ?? ''),
        hash: String(p.hash ?? '')
      }))
  }

  savePeople(list: SavedPerson[]): void {
    setSetting(this.lib, 'roles.people', list)
  }

  recovery(): Hashed {
    const r = getSetting<Partial<Hashed>>(this.lib, 'roles.recovery', {})
    return { salt: String(r.salt ?? ''), hash: String(r.hash ?? '') }
  }

  setRecovery(h: Hashed): void {
    setSetting(this.lib, 'roles.recovery', h)
  }

  campuses(): Campus[] {
    return cleanCampuses(getSetting<unknown>(this.lib, 'roles.campuses', []))
  }

  saveCampuses(list: Campus[]): void {
    setSetting(this.lib, 'roles.campuses', list)
  }

  log(person: string, action: string): void {
    try {
      this.lib.db.prepare('INSERT INTO change_log(person, action) VALUES (?, ?)').run(person, action)
      this.lib.db.prepare('DELETE FROM change_log WHERE id <= (SELECT MAX(id) FROM change_log) - ?').run(LOG_KEEP)
    } catch (e) {
      // "What changed" must never stop the action itself.
      console.error('Could not write to "What changed"', e)
    }
  }

  readLog(): LogEntry[] {
    return this.lib.db.prepare('SELECT at, person, action FROM change_log ORDER BY id DESC LIMIT ?').all(LOG_KEEP) as unknown as LogEntry[]
  }
}

/** Too many wrong PINs in a row: wait a little before trying again. */
const TRIES = 5
const WAIT_MS = 30_000

export function setupRoles(p: LaterParts): LaterFeature {
  const data = new RolesData(p.lib)
  const computer = new ComputerCampus(path.join(app.getPath('userData'), 'zamar-computer.json'), p.lib.root)
  let signedIn: Person | null = null
  let on = data.on()
  let wrong = 0
  let waitUntil = 0

  // ---- campuses: the look, the logo and the service lists follow this computer's campus
  function applyCampus(): void {
    const campuses = data.campuses()
    const chosen = computer.get()
    setSettingKeys((key) => campusSettingKey(key, campuses, chosen))
    const here = currentCampus(campuses, chosen)
    setServiceScope(here ? { campusId: here.id, keep: (c) => serviceAtCampus(c, campuses, chosen) } : null)
  }
  applyCampus()

  function state(): RolesState {
    const campuses = data.campuses()
    const here = currentCampus(campuses, computer.get())
    return {
      on,
      person: on ? signedIn : null,
      people: on ? signInList(data.people().map(strip), here?.id ?? '') : [],
      campuses,
      campusId: here?.id ?? ''
    }
  }

  function changed(): RolesState {
    const s = state()
    p.broadcast('roles:changed', s)
    return s
  }

  // ---- the check every action passes through
  setGate((channel) => {
    const refused = decide(on, signedIn?.role ?? null, channel)
    if (!refused && on && signedIn && isLogged(channel)) data.log(signedIn.name, channel)
    return refused
  })

  function tooMany(): number {
    const left = waitUntil - Date.now()
    return left > 0 ? Math.ceil(left / 1000) : 0
  }

  function failed(): { ok: false; wait: number } {
    wrong++
    if (wrong >= TRIES) {
      wrong = 0
      waitUntil = Date.now() + WAIT_MS
    }
    return { ok: false, wait: tooMany() }
  }

  /** Keep the signed-in person's name and role current after an Admin changed them. */
  function refreshSignedIn(): void {
    if (!signedIn) return
    const me = data.people().find((x) => x.id === signedIn!.id)
    signedIn = me ? strip(me) : null
  }

  // ---- signing in: works before anyone is signed in, and while the Sunday lock is on
  p.handle('roles:state', () => state())
  p.handle('roles:signIn', (_e, id: string, pin: string) => {
    const wait = tooMany()
    if (wait) return { ok: false, wait }
    const here = currentCampus(data.campuses(), computer.get())
    const person = data.people().find((x) => x.id === String(id))
    if (!person || !allowedAtCampus(person, here?.id ?? '') || !pinMatches(String(pin ?? ''), person)) return failed()
    wrong = 0
    signedIn = strip(person)
    data.log(person.name, 'roles:signIn')
    return { ok: true, state: changed() }
  })
  p.handle('roles:signOut', () => {
    signedIn = null
    return changed()
  })
  // Forgot the Admin PIN: the recovery code written down when permissions were turned on sets a new one.
  p.handle('roles:recover', (_e, code: string, id: string, newPin: string) => {
    const wait = tooMany()
    if (wait) return { ok: false, wait }
    if (!validPin(String(newPin ?? ''))) throw new RolesError('badPin')
    const people = data.people()
    const person = people.find((x) => x.id === String(id) && x.role === 'admin')
    if (!person || !recoveryMatches(String(code ?? ''), data.recovery())) return failed()
    wrong = 0
    Object.assign(person, hashPin(String(newPin)))
    data.savePeople(people)
    // A used code is spent: show a new one to write down.
    const fresh = newRecoveryCode()
    data.setRecovery(fresh.saved)
    signedIn = strip(person)
    data.log(person.name, 'roles:recover')
    return { ok: true, code: fresh.code, state: changed() }
  })

  // ---- set-up (Admins; anyone while permissions are still off)
  p.handle('roles:people', () => data.people().map(strip))
  p.handle('roles:setOn', (_e, turnOn: boolean, first?: { name: string; pin: string }) => {
    if (!turnOn) {
      on = false
      signedIn = null
      data.setOn(false)
      return { state: changed(), code: null }
    }
    let people = data.people()
    let code: string | null = null
    if (!people.some((x) => x.role === 'admin')) {
      // The first person must be an Admin, so nobody can be locked out of the set-up.
      const name = cleanName(first?.name)
      if (!name) throw new RolesError('needName')
      if (!validPin(String(first?.pin ?? ''))) throw new RolesError('badPin')
      const admin: SavedPerson = { id: randomUUID(), name, role: 'admin', campuses: [], ...hashPin(String(first!.pin)) }
      people = [...people, admin]
      data.savePeople(people)
      const r = newRecoveryCode()
      data.setRecovery(r.saved)
      code = r.code
      signedIn = strip(admin)
    } else signedIn = null
    on = true
    data.setOn(true)
    data.log(signedIn?.name ?? '', 'roles:setOn:on')
    return { state: changed(), code }
  })
  p.handle('roles:savePerson', (_e, input: { id?: string; name: string; role: string; campuses?: string[]; pin?: string }) => {
    const people = data.people()
    const name = cleanName(input?.name)
    if (!name) throw new RolesError('needName')
    const id = String(input?.id ?? '')
    if (people.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) throw new RolesError('sameName')
    const pin = String(input?.pin ?? '')
    if (pin && !validPin(pin)) throw new RolesError('badPin')
    const known = new Set(data.campuses().map((c) => c.id))
    const campuses = Array.isArray(input?.campuses) ? input.campuses.map(String).filter((c) => known.has(c)) : []
    const role = cleanRole(input?.role)
    const existing = people.find((x) => x.id === id)
    let next: SavedPerson[]
    if (existing) {
      next = people.map((x) => (x.id === id ? { ...x, name, role, campuses, ...(pin ? hashPin(pin) : {}) } : x))
    } else {
      if (!pin) throw new RolesError('badPin')
      next = [...people, { id: randomUUID(), name, role, campuses, ...hashPin(pin) }]
    }
    if (peopleProblem(next)) throw new RolesError('needAdmin')
    data.savePeople(next)
    refreshSignedIn()
    changed()
    return next.map(strip)
  })
  p.handle('roles:removePerson', (_e, id: string) => {
    if (signedIn?.id === String(id)) throw new RolesError('notYourself')
    const next = data.people().filter((x) => x.id !== String(id))
    if (peopleProblem(next)) throw new RolesError('needAdmin')
    data.savePeople(next)
    changed()
    return next.map(strip)
  })
  p.handle('roles:createRecovery', () => {
    const r = newRecoveryCode()
    data.setRecovery(r.saved)
    return r.code
  })

  // ---- campuses
  function campusesChanged(): RolesState {
    applyCampus()
    p.lookChanged()
    return changed()
  }
  p.handle('roles:saveCampus', (_e, input: { id?: string; name: string; bibleId?: string }) => {
    const list = data.campuses()
    const name = cleanName(input?.name)
    if (!name) throw new RolesError('needName')
    const id = String(input?.id ?? '')
    const bibleId = String(input?.bibleId ?? '')
    if (list.some((c) => c.id === id)) data.saveCampuses(list.map((c) => (c.id === id ? { ...c, name, bibleId } : c)))
    else {
      const c: Campus = { id: randomUUID().slice(0, 8), name, bibleId }
      data.saveCampuses([...list, c])
      // The first campus is this computer's.
      if (!list.length) computer.set(c.id)
    }
    return campusesChanged()
  })
  p.handle('roles:removeCampus', (_e, id: string) => {
    const list = data.campuses()
    // The first campus owns the older service lists and the usual look: it goes last.
    if (list.length > 1 && list[0].id === String(id)) throw new RolesError('firstCampus')
    data.saveCampuses(list.filter((c) => c.id !== String(id)))
    const people = data.people()
    data.savePeople(people.map((x) => ({ ...x, campuses: x.campuses.filter((c) => c !== String(id)) })))
    refreshSignedIn()
    return campusesChanged()
  })
  p.handle('roles:setCampus', (_e, id: string) => {
    if (!data.campuses().some((c) => c.id === String(id))) throw new RolesError('noCampus')
    computer.set(String(id))
    return campusesChanged()
  })
  p.handle('roles:log', () => data.readLog())

  return {
    stop() {
      setGate(() => null)
    }
  }
}
