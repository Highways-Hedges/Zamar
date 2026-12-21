import { describe, expect, it, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  allowedAtCampus,
  campusSettingKey,
  cleanCampuses,
  currentCampus,
  decide,
  isCovered,
  isLogged,
  makeRecoveryCode,
  needFor,
  normalRecoveryCode,
  peopleProblem,
  refusedNeed,
  roleCan,
  ROLE_TABLE,
  serviceAtCampus,
  signInList,
  type Campus,
  type Person
} from '../src/shared/later/roles-rules'
import { blockedWhenLocked } from '../src/shared/safety'
import { hashPin, newRecoveryCode, pinMatches, recoveryMatches } from '../src/main/later/roles-pin'
import { migrate, registerFunctions, SCHEMA_VERSION } from '../src/main/migrations'
import { createService, listServices, setServiceScope } from '../src/main/services'
import { getSetting, setSetting, setSettingKeys, type Library } from '../src/main/library'
import { ComputerCampus, RolesData } from '../src/main/later/roles'
import { WORDS } from '../src/shared/words'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-roles-'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

const fakeLib = (d: DatabaseSync): Library => ({ root: '/x', db: d, biblesDir: '', mediaDir: '', backupsDir: '', liveStatePath: '' })

/** Every action registered anywhere in src/main, by any of the ways Zamar registers them. */
function registeredChannels(): Set<string> {
  const found = new Set<string>()
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name)
      if (f.isDirectory()) walk(p)
      else if (f.name.endsWith('.ts')) {
        const text = fs.readFileSync(p, 'utf8')
        for (const m of text.matchAll(/(?:\bh|\.handle|\bhandle|\bgatedHandle)\(\s*['`]([^'`]+)['`]/g)) found.add(m[1])
      }
    }
  }
  walk(path.join(__dirname, '../src/main'))
  // The media file protocol, not an action.
  found.delete('zamar-media')
  return found
}

describe('role table', () => {
  const channels = registeredChannels()

  it('finds the actions', () => {
    expect(channels.size).toBeGreaterThan(120)
    for (const c of ['songs:save', 'live:go', 'safety:fixWords', 'remote:setOn', 'language:choose', 'outputs:setStream', 'roles:signIn'])
      expect(channels).toContain(c)
  })

  it('gives every action a deliberate answer', () => {
    const missing = [...channels].filter((c) => !isCovered(c))
    expect(missing, 'add these to ROLE_TABLE in src/shared/later/roles-rules.ts').toEqual([])
  })

  it('has no entries for actions that do not exist', () => {
    const stale = Object.keys(ROLE_TABLE).filter((c) => !channels.has(c))
    expect(stale).toEqual([])
  })

  it('lets each role do what it should', () => {
    // Operator: runs the service.
    for (const c of [
      'live:show',
      'live:go',
      'live:black',
      'live:clear',
      'live:logo',
      'bibles:query',
      'safety:overlay:countdown',
      'safety:overlay:banner',
      'safety:fixWords',
      'displays:choose'
    ])
      expect(roleCan('operator', needFor(c)), c).toBe(true)
    for (const c of ['songs:save', 'songs:remove', 'media:remove', 'services:add', 'services:removeItem', 'settings:setTheme', 'import:commit', 'remote:setOn'])
      expect(roleCan('operator', needFor(c)), c).toBe(false)
    // Planner: prepares services, but no app settings or people.
    for (const c of ['songs:save', 'media:pick', 'services:create', 'bibles:remove', 'settings:setTheme', 'settings:setLogo', 'transitions:set', 'live:go'])
      expect(roleCan('planner', needFor(c)), c).toBe(true)
    for (const c of [
      'remote:setOn',
      'outputs:setStream',
      'outputs:setStage',
      'language:choose',
      'roles:savePerson',
      'roles:setCampus',
      'finder:setKeys',
      'safety:lock:clearPin'
    ])
      expect(roleCan('planner', needFor(c)), c).toBe(false)
    // Admin: everything.
    for (const c of channels) expect(roleCan('admin', needFor(c)), c).toBe(true)
  })

  it('has safe defaults for actions it does not know', () => {
    expect(needFor('addons:remove')).toBe('admin')
    expect(needFor('span:setLayout')).toBe('admin')
    expect(needFor('listen:status')).toBe('open')
    expect(needFor('record:start')).toBe('operator')
  })

  it('decides: off allows all, signed out allows only reading', () => {
    expect(decide(false, null, 'songs:remove')).toBeNull()
    expect(decide(true, null, 'songs:search')).toBeNull()
    expect(decide(true, null, 'roles:signIn')).toBeNull()
    // Blanking the big screen in a hurry never needs a PIN.
    expect(decide(true, null, 'live:black')).toBeNull()
    expect(refusedNeed(new Error(`Error invoking remote method 'live:go': Error: ${decide(true, null, 'live:go')}`))).toBe('signin')
    expect(refusedNeed(decide(true, 'operator', 'songs:save'))).toBe('planner')
    expect(refusedNeed(decide(true, 'planner', 'remote:setOn'))).toBe('admin')
    expect(decide(true, 'operator', 'live:go')).toBeNull()
    expect(refusedNeed('something else')).toBeNull()
  })

  it('signing in works while the Sunday lock is on, set-up does not', () => {
    for (const c of ['roles:signIn', 'roles:signOut', 'roles:state', 'roles:recover']) expect(blockedWhenLocked(c), c).toBe(false)
    for (const c of ['roles:setOn', 'roles:savePerson', 'roles:removePerson', 'roles:saveCampus', 'roles:setCampus', 'roles:createRecovery'])
      expect(blockedWhenLocked(c), c).toBe(true)
  })

  it('logs changes, not running or reading', () => {
    expect(isLogged('songs:save')).toBe(true)
    expect(isLogged('safety:fixWords')).toBe(true)
    expect(isLogged('roles:savePerson')).toBe(true)
    expect(isLogged('live:go')).toBe(false)
    expect(isLogged('songs:search')).toBe(false)
    expect(isLogged('roles:people')).toBe(false)
    expect(isLogged('roles:log')).toBe(false)
  })

  it('has words for every set-up error the main process can give', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/main/later/roles.ts'), 'utf8')
    const codes = [...src.matchAll(/RolesError\('(\w+)'\)/g)].map((m) => m[1])
    expect(codes.length).toBeGreaterThan(4)
    for (const c of codes) expect(Object.keys(WORDS), c).toContain(`roles.pro.err.${c}`)
  })
})

describe('PINs and the recovery code', () => {
  it('hashes and checks a PIN', () => {
    const h = hashPin('4821')
    expect(h.hash).not.toContain('4821')
    expect(pinMatches('4821', h)).toBe(true)
    expect(pinMatches('4822', h)).toBe(false)
    expect(pinMatches('', h)).toBe(false)
    expect(pinMatches('4821', { salt: '', hash: '' })).toBe(false)
    // Same PIN, different salt.
    expect(hashPin('4821').hash).not.toBe(h.hash)
  })

  it('refuses PINs that are not 4 to 8 digits', () => {
    expect(() => hashPin('123')).toThrow()
    expect(() => hashPin('123456789')).toThrow()
    expect(() => hashPin('12a4')).toThrow()
    expect(() => hashPin('12345678')).not.toThrow()
  })

  it('makes a code easy to write down and checks it however it is typed', () => {
    const { code, saved } = newRecoveryCode()
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(code).not.toMatch(/[01OIL]/)
    expect(recoveryMatches(code, saved)).toBe(true)
    expect(recoveryMatches(code.toLowerCase().replace(/-/g, ' '), saved)).toBe(true)
    expect(recoveryMatches(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'), saved)).toBe(false)
    expect(recoveryMatches('', saved)).toBe(false)
    expect(makeRecoveryCode(new Uint8Array(12))).toBe('AAAA-AAAA-AAAA')
    expect(normalRecoveryCode(' ab-cd ')).toBe('ABCD')
  })
})

describe('people', () => {
  const ana: Person = { id: 'a', name: 'Ana', role: 'admin', campuses: ['north'] }
  const ben: Person = { id: 'b', name: 'Ben', role: 'operator', campuses: ['south'] }
  const cy: Person = { id: 'c', name: 'Cy', role: 'planner', campuses: [] }

  it('limits sign-in to the campus, but never for Admins', () => {
    expect(allowedAtCampus(ana, 'south')).toBe(true)
    expect(allowedAtCampus(ben, 'north')).toBe(false)
    expect(allowedAtCampus(ben, 'south')).toBe(true)
    expect(allowedAtCampus(cy, 'north')).toBe(true)
    expect(allowedAtCampus(ben, '')).toBe(true)
    expect(signInList([cy, ben, ana], 'north').map((p) => p.name)).toEqual(['Ana', 'Cy'])
  })

  it('always keeps an Admin', () => {
    expect(peopleProblem([ana, ben])).toBeNull()
    expect(peopleProblem([ben, cy])).toBe('needAdmin')
  })
})

describe('campuses', () => {
  const campuses: Campus[] = [
    { id: 'main', name: 'Main', bibleId: '' },
    { id: 'north', name: 'North', bibleId: 'kjv' }
  ]

  it('cleans what was saved', () => {
    expect(cleanCampuses([{ id: 'a', name: ' A ' }, { id: 'a', name: 'again' }, { name: 'no id' }, null, 'x'])).toEqual([{ id: 'a', name: 'A', bibleId: '' }])
    expect(cleanCampuses('nonsense')).toEqual([])
  })

  it('uses the first campus when the chosen one is gone', () => {
    expect(currentCampus(campuses, 'north')?.id).toBe('north')
    expect(currentCampus(campuses, 'gone')?.id).toBe('main')
    expect(currentCampus([], 'north')).toBeNull()
  })

  it('keeps the look and logo per campus; the first uses the usual place', () => {
    expect(campusSettingKey('theme', campuses, 'north')).toBe('campus.north.theme')
    expect(campusSettingKey('logo', campuses, 'north')).toBe('campus.north.logo')
    expect(campusSettingKey('theme', campuses, 'main')).toBe('theme')
    expect(campusSettingKey('transitions', campuses, 'north')).toBe('transitions')
    expect(campusSettingKey('theme', [], '')).toBe('theme')
  })

  it('gives older service lists to the first campus', () => {
    expect(serviceAtCampus(null, campuses, 'main')).toBe(true)
    expect(serviceAtCampus(null, campuses, 'north')).toBe(false)
    expect(serviceAtCampus('north', campuses, 'north')).toBe(true)
    expect(serviceAtCampus('removed', campuses, 'main')).toBe(true)
    expect(serviceAtCampus('north', [], '')).toBe(true)
  })
})

describe('campus settings and service lists in the library', () => {
  afterEach(() => {
    setSettingKeys((k) => k)
    setServiceScope(null)
  })

  it('reads the usual look until a campus has its own', () => {
    const lib = fakeLib(db())
    const campuses: Campus[] = [
      { id: 'main', name: 'Main', bibleId: '' },
      { id: 'north', name: 'North', bibleId: '' }
    ]
    setSetting(lib, 'theme', { color: 'white' })
    setSettingKeys((k) => campusSettingKey(k, campuses, 'north'))
    expect(getSetting(lib, 'theme', {})).toEqual({ color: 'white' })
    setSetting(lib, 'theme', { color: 'yellow' })
    expect(getSetting(lib, 'theme', {})).toEqual({ color: 'yellow' })
    setSettingKeys((k) => campusSettingKey(k, campuses, 'main'))
    expect(getSetting(lib, 'theme', {})).toEqual({ color: 'white' })
  })

  it('shows each campus its own lists', () => {
    const d = db()
    const campuses: Campus[] = [
      { id: 'main', name: 'Main', bibleId: '' },
      { id: 'north', name: 'North', bibleId: '' }
    ]
    createService(d, 'Before campuses')
    setServiceScope({ campusId: 'north', keep: (c) => serviceAtCampus(c, campuses, 'north') })
    createService(d, 'North Sunday')
    expect(listServices(d).map((s) => s.name)).toEqual(['North Sunday'])
    expect(Object.keys(listServices(d)[0]).sort()).toEqual(['date', 'id', 'name'])
    setServiceScope({ campusId: 'main', keep: (c) => serviceAtCampus(c, campuses, 'main') })
    expect(listServices(d).map((s) => s.name)).toEqual(['Before campuses'])
    setServiceScope(null)
    expect(listServices(d)).toHaveLength(2)
  })
})

describe('migration', () => {
  it('adds the campus table and the change log', () => {
    const d = db()
    const tables = (d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)
    expect(tables).toContain('change_log')
    expect(tables).toContain('service_campus')
    expect(migrate(d)).toBe(SCHEMA_VERSION)
  })

  it('upgrades a library that already has service lists', () => {
    const file = path.join(tmp(), 'old.db')
    const d = new DatabaseSync(file)
    // Run every migration but this feature's, as an older Zamar would have.
    migrateUpTo(d, SCHEMA_VERSION - 1)
    d.prepare('INSERT INTO services(name) VALUES (?)').run('Old Sunday')
    migrate(d)
    const row = d.prepare('SELECT s.name, c.campus_id FROM services s LEFT JOIN service_campus c ON c.service_id = s.id').get() as {
      name: string
      campus_id: string | null
    }
    expect(row).toEqual({ name: 'Old Sunday', campus_id: null })
    // A service list removed takes its campus with it.
    d.exec('PRAGMA foreign_keys = ON')
    d.prepare('INSERT INTO service_campus(service_id, campus_id) SELECT id, ? FROM services').run('north')
    d.exec('DELETE FROM services')
    expect(d.prepare('SELECT COUNT(*) AS n FROM service_campus').get()).toEqual({ n: 0 })
    d.close()
  })
})

/** Migrate a database to an older version, by stopping the migrations early. */
function migrateUpTo(d: DatabaseSync, version: number): void {
  registerFunctions(d)
  // Re-run the migrations one by one into `d`, using the same statements the app uses.
  const src = fs.readFileSync(path.join(__dirname, '../src/main/migrations.ts'), 'utf8')
  const body = src.slice(src.indexOf('const MIGRATIONS'), src.indexOf('export const SCHEMA_VERSION'))
  const steps = [...body.matchAll(/`([\s\S]*?)`/g)].map((m) => m[1])
  expect(steps.length).toBe(SCHEMA_VERSION)
  for (let v = 0; v < version; v++) d.exec(steps[v])
  d.exec(`PRAGMA user_version = ${version}`)
}

describe('saved people, log and this computer', () => {
  it('keeps the newest 1,000 changes', () => {
    const data = new RolesData(fakeLib(db()))
    for (let i = 0; i < 1005; i++) data.log('Ana', `songs:save#${i}`)
    const log = data.readLog()
    expect(log).toHaveLength(1000)
    expect(log[0]).toMatchObject({ person: 'Ana', action: 'songs:save#1004' })
    expect(log[999].action).toBe('songs:save#5')
    expect(log[0].at).toMatch(/^\d{4}-\d\d-\d\dT/)
  })

  it('reads saved people safely', () => {
    const lib = fakeLib(db())
    const data = new RolesData(lib)
    expect(data.on()).toBe(false)
    setSetting(lib, 'roles.people', [{ id: 'a', name: '  Ana  ', role: 'boss', salt: 's', hash: 'h' }, { name: 'no id' }, null])
    expect(data.people()).toEqual([{ id: 'a', name: 'Ana', role: 'operator', campuses: [], salt: 's', hash: 'h' }])
  })

  it('remembers the campus per computer and per library folder', () => {
    const file = path.join(tmp(), 'sub', 'zamar-computer.json')
    const a = new ComputerCampus(file, '/libA')
    const b = new ComputerCampus(file, '/libB')
    expect(a.get()).toBe('')
    a.set('north')
    b.set('main')
    expect(new ComputerCampus(file, '/libA').get()).toBe('north')
    expect(new ComputerCampus(file, '/libB').get()).toBe('main')
  })
})
