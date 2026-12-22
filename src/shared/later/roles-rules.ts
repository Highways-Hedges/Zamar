// User permissions and several campuses: the rules, with no computer access so
// they can be tested. The main process enforces them (src/main/later/roles.ts);
// the operator window uses the same table to grey out what a person can't use.

// ---------------------------------------------------------------- roles

/** Admin: everything. Planner: prepares services. Operator: runs the service. */
export type Role = 'admin' | 'planner' | 'operator'

export const ROLES: Role[] = ['admin', 'planner', 'operator']

/**
 * What an action needs. `open` actions only read (or sign in), so they work
 * even before anyone signs in: the window can draw behind the sign-in screen.
 */
export type Need = 'open' | Role

const RANK: Record<Need, number> = { open: 0, operator: 1, planner: 2, admin: 3 }

/** Each role can do what the roles below it can: an Admin can also plan and run. */
export function roleCan(role: Role | null, need: Need): boolean {
  if (need === 'open') return true
  if (!role) return false
  return RANK[role] >= RANK[need]
}

export function cleanRole(r: unknown): Role {
  return r === 'admin' || r === 'planner' ? r : 'operator'
}

/**
 * Every action Zamar has, and who may do it. tests/later-roles.test.ts fails
 * when an action is added anywhere in src/main without a deliberate answer here
 * (or under one of DEFAULT_PREFIXES below).
 */
export const ROLE_TABLE: Record<string, Need> = {
  // ---- shortcuts, moving the folder, backups and the new-version note (src/main/v1b/system.ts)
  'system:shortcuts:get': 'open',
  'system:shortcuts:set': 'admin',
  'system:library:info': 'open',
  'system:library:forgetNote': 'operator',
  'system:library:setFolder': 'admin',
  'system:library:removeOld': 'admin',
  'system:backups:list': 'open',
  'system:backups:restore': 'admin',
  'system:updates:get': 'open',
  'system:updates:setOn': 'admin',
  'system:updates:dismiss': 'operator',
  'system:updates:open': 'operator',
  // ---- old videos, extra backups, one song back, the check on a timer (src/main/next/keep.ts)
  'keep2:convert:tool': 'open',
  'keep2:convert:getTool': 'planner',
  'keep2:convert:list': 'open',
  'keep2:convert:state': 'open',
  'keep2:convert:run': 'planner',
  'keep2:convert:add': 'planner',
  'keep2:convert:cancel': 'planner',
  'keep2:backup:now': 'operator',
  'keep2:backup:sizes': 'open',
  'keep2:usb:drives': 'open',
  'keep2:usb:copy': 'operator',
  'keep2:usb:use': 'admin',
  'keep2:song:list': 'open',
  'keep2:song:restore': 'planner',
  'keep2:check:schedule': 'open',
  'keep2:check:setSchedule': 'admin',
  // The check runs by itself even when nobody is signed in, and must be able to say it ran.
  'keep2:check:due': 'open',
  'keep2:check:done': 'open',
  // ---- songs: reading is for everyone, changing is preparing
  'songs:search': 'open',
  'songs:get': 'open',
  'songs:history': 'open',
  'songs:save': 'planner',
  'songs:remove': 'planner',
  'songs:restore': 'planner',
  // ---- Bibles
  'bibles:list': 'open',
  'bibles:query': 'open',
  'bibles:remove': 'planner',
  'items:build': 'open',
  // ---- slide shows
  'presentations:search': 'open',
  'presentations:rename': 'planner',
  'presentations:remove': 'planner',
  // ---- service lists
  'services:list': 'open',
  'services:items': 'open',
  'services:create': 'planner',
  'services:rename': 'planner',
  'services:remove': 'planner',
  'services:add': 'planner',
  'services:move': 'planner',
  'services:removeItem': 'planner',
  // ---- running the service
  'live:get': 'open',
  'live:show': 'operator',
  'live:go': 'operator',
  'live:step': 'operator',
  // The one thing anyone at the computer may do without signing in: blank the big screen in a hurry.
  'live:black': 'open',
  'live:clear': 'operator',
  'live:logo': 'operator',
  'live:paused': 'operator',
  'live:restart': 'operator',
  // Which screen is the big screen, and turning it on: a volunteer must be able
  // to fix a wrong screen on Sunday morning without finding an Admin.
  'displays:status': 'open',
  'displays:choose': 'operator',
  'displays:projector': 'operator',
  // ---- the look and the logo belong to preparing
  'settings:theme': 'open',
  'settings:setTheme': 'planner',
  'settings:pickBackground': 'planner',
  'settings:clearBackground': 'planner',
  'settings:logo': 'open',
  'settings:setLogo': 'planner',
  'settings:pickLogo': 'planner',
  'settings:removeLogo': 'planner',
  // Simple or Pro words, and the window's dark or high-contrast look: how a person likes to see Zamar.
  'settings:mode': 'open',
  'settings:setMode': 'operator',
  'look:get': 'open',
  'look:set': 'operator',
  // ---- pictures, videos and sound
  'media:list': 'open',
  'media:get': 'open',
  'media:pick': 'planner',
  'media:update': 'planner',
  'media:remove': 'planner',
  'media:crop': 'planner',
  'media:background': 'planner',
  // ---- picture finder: looking is fine, keeping a picture is preparing
  'finder:keys': 'operator',
  'finder:setKeys': 'admin',
  'finder:search': 'operator',
  'finder:link': 'operator',
  'finder:save': 'planner',
  'finder:saveAi': 'planner',
  'finder:ai': 'planner',
  // The built-in web browser saves pictures through its own toolbar, so opening it is preparing.
  'finder:browser': 'planner',
  // ---- bringing in songs, Bibles and slides
  'import:pick': 'planner',
  'import:openPaths': 'planner',
  'import:paste': 'planner',
  'import:commit': 'planner',
  'import:undo': 'planner',
  'import:batches': 'open',
  // ---- the app itself
  'app:version': 'open',
  'app:libraryPath': 'open',
  'app:recovered': 'open',
  'app:openLibrary': 'admin',
  // ---- transitions are part of the look; the other screens are app settings
  'transitions:get': 'open',
  'transitions:slow': 'open',
  'transitions:set': 'planner',
  'transitions:retry': 'operator',
  'outputs:stage': 'open',
  'outputs:stream': 'open',
  'outputs:contrast': 'open',
  'outputs:setStage': 'admin',
  'outputs:setStream': 'admin',
  'outputs:copyStreamLink': 'operator',
  // ---- the phone remote has its own PIN; turning it on is an app setting
  'remote:status': 'open',
  'remote:setOn': 'admin',
  'remote:newCode': 'admin',
  // ---- languages
  'language:list': 'open',
  'language:online': 'operator',
  'language:choose': 'admin',
  'language:add': 'admin',
  'language:download': 'admin',
  'language:saveBlank': 'admin',
  'language:remove': 'admin',
  // ---- help and getting started (src/main/next/guide.ts): reading What's new is for everyone,
  // changing a translation is the same kind of thing as adding a language.
  'guide2:whatsNew:get': 'open',
  'guide2:whatsNew:seen': 'open',
  'guide2:lang:get': 'open',
  'guide2:lang:saveText': 'admin',
  'guide2:lang:create': 'admin',
  'guide2:lang:saveChangesFile': 'admin',
  'guide2:lang:openSendPage': 'operator',
  // ---- Sunday safety
  'safety:lock:get': 'open',
  'safety:lock:lock': 'operator',
  'safety:lock:unlock': 'operator',
  'safety:lock:auto': 'admin',
  'safety:lock:clearPin': 'admin',
  'safety:check': 'operator',
  'safety:overlay:get': 'open',
  'safety:overlay:countdown': 'operator',
  'safety:overlay:banner': 'operator',
  'safety:overlay:timer': 'operator',
  // Fixing a typo on the big screen is allowed while running: it is small and deliberate (and logged).
  'safety:fixWords': 'operator',
  'safety:file:save': 'planner',
  'safety:file:open': 'planner',
  'safety:file:useLook': 'planner',
  'safety:file:pending': 'open',
  'safety:lost:list': 'open',
  'safety:lost:search': 'planner',
  'safety:lost:replace': 'planner',
  // ---- version 1 leftovers for running the service (src/main/v1a.ts)
  'v1a:songTags': 'open',
  'looks:list': 'open',
  // Switching to a saved look on Sunday is running the service; making or changing looks is preparing.
  'looks:apply': 'operator',
  'looks:saveCurrent': 'planner',
  'looks:saveOver': 'planner',
  'looks:rename': 'planner',
  'looks:remove': 'planner',
  'live:rehearse': 'operator',
  'live:noBackground': 'operator',
  // "Fix for today only" is the same kind of small, deliberate fix as safety:fixWords.
  'live:fixToday': 'operator',
  'live:unfixToday': 'operator',
  'services:addText': 'planner',
  'services:editText': 'planner',
  'services:useLook': 'planner',
  // ---- undo and redo for the service list, and an item's own word effect (src/main/next/edit.ts)
  'edit2:list:steps': 'open',
  'edit2:list:step': 'planner',
  'edit2:fx:get': 'open',
  'edit2:fx:putLibrary': 'planner',
  'edit2:fx:putList': 'planner',
  'edit2:chart:print': 'open',
  'edit2:chart:pdf': 'open',
  // ---- version 2 songs (src/main/song-usage.ts): the band's key changes during the service
  'songs:moveKey': 'operator',
  'songUse:report': 'open',
  'songUse:forSong': 'open',
  'songUse:settings': 'open',
  'songUse:exportCsv': 'planner',
  'songUse:copy': 'planner',
  'songUse:openCcli': 'planner',
  'songUse:add': 'planner',
  'songUse:remove': 'planner',
  'songUse:setSettings': 'admin',
  // ---- version 2 (src/main/v2): looking is open, running the service is for operators,
  // preparing is for planners, and set-up that reaches other machines or accounts is for Admins
  'v2:backrow:room': 'open',
  'v2:backrow:setRoom': 'admin',
  'v2:backrow:pattern': 'open',
  'v2:backrow:setPattern': 'operator',
  'v2:backrow:patternOff': 'operator',
  'v2:control:status': 'open',
  'v2:control:set': 'admin',
  'v2:control:setNewKey': 'admin',
  'v2:control:setLearn': 'admin',
  // A MIDI button press runs the service, like a key on the keyboard.
  'v2:control:midi': 'operator',
  'v2:control:copy': 'operator',
  'v2:ndi:status': 'open',
  'v2:ndi:setOut': 'admin',
  'v2:ndi:recheck': 'operator',
  'v2:ndi:setCamera': 'operator',
  'v2:ndi:download': 'admin',
  'v2:pco:status': 'open',
  'v2:pco:connect': 'admin',
  'v2:pco:disconnect': 'admin',
  'v2:pco:serviceTypes': 'planner',
  'v2:pco:plans': 'planner',
  'v2:pco:preview': 'planner',
  'v2:pco:commit': 'planner',
  'v2:preacher:status': 'open',
  'v2:preacher:setOn': 'admin',
  'v2:preacher:newCode': 'admin',
  'v2:preacher:setAllowSlides': 'admin',
  'v2:preacher:verses': 'open',
  // The preacher's verses arrive during the service: the operator puts them in the list.
  'v2:preacher:addText': 'operator',
  'v2:preacher:remove': 'operator',
  'v2:preacher:clear': 'operator',
  'v2:preacher:dismissAsk': 'operator',
  'v2:starter:status': 'open',
  'v2:starter:files': 'open',
  'v2:starter:add': 'planner',
  'v2:starter:addOne': 'planner',
  'v2:starter:countdown': 'operator',
  'v2:sync:status': 'open',
  'v2:sync:now': 'planner',
  'v2:sync:choose': 'admin',
  'v2:sync:turnOff': 'admin',
  // ---- permissions and campuses themselves
  'roles:state': 'open',
  'roles:signIn': 'open',
  'roles:signOut': 'open',
  'roles:recover': 'open',
  'roles:people': 'admin',
  'roles:setOn': 'admin',
  'roles:savePerson': 'admin',
  'roles:removePerson': 'admin',
  'roles:createRecovery': 'admin',
  'roles:saveCampus': 'admin',
  'roles:removeCampus': 'admin',
  'roles:setCampus': 'admin',
  'roles:log': 'admin',
  // The 15 new features, piece C: which alphabets the computer's fonts have (only looks).
  'stage2:fonts': 'open'
}

/**
 * Features added later decide their actions by name with the default rules
 * below, so they work without editing this table. Add an entry above to
 * override one.
 */
export const DEFAULT_PREFIXES = ['listen:', 'record:', 'addons:', 'span:']

/** Names that change things (the Sunday lock's idea, src/shared/safety.ts), plus a few more. */
const CHANGES =
  /:(remove\w*|delete\w*|save\w*|update\w*|set\w*|commit|undo|restore|crop|pick\w*|clear\w*|rename|background|create\w*|import\w*|choose\w*|add\w*|install\w*|edit\w*|move\w*|reset\w*)$/
/** Names that only look. */
const READS = /:(get\w*|list\w*|search\w*|status|state|query|find\w*|items|version|keys|current|info|check\w*)$/

/** Who may do an action. Unknown changing actions are for Admins; unknown reads for everyone. */
export function needFor(channel: string): Need {
  const known = ROLE_TABLE[channel]
  if (known) return known
  if (CHANGES.test(channel)) return 'admin'
  if (READS.test(channel)) return 'open'
  // Anything else (e.g. "listen:start") is running the service: signed-in people only.
  return 'operator'
}

/** Does the table or a default rule cover this action on purpose? */
export function isCovered(channel: string): boolean {
  return channel in ROLE_TABLE || DEFAULT_PREFIXES.some((p) => channel.startsWith(p))
}

/** Actions worth keeping in "What changed": preparing, set-up, and fixing words on screen. */
export function isLogged(channel: string): boolean {
  if (channel === 'safety:fixWords') return true
  if (READS.test(channel) || channel === 'roles:people' || channel === 'roles:log') return false
  const need = needFor(channel)
  return need === 'planner' || need === 'admin'
}

/** The error text a refused action is thrown with; the window turns it into words. */
export const REFUSED_PREFIX = 'zamar-role:'

export function refusedError(need: Need | 'signin'): string {
  return REFUSED_PREFIX + need
}

/** What a refused action needed, or null when the error is something else. */
export function refusedNeed(e: unknown): Need | 'signin' | null {
  const m = String(e instanceof Error ? e.message : e).match(/zamar-role:(\w+)/)
  if (!m) return null
  const n = m[1]
  return n === 'signin' || n === 'open' || n === 'operator' || n === 'planner' || n === 'admin' ? n : null
}

/** The permission check itself. `on` false means permissions are off: everything is allowed. */
export function decide(on: boolean, role: Role | null, channel: string): string | null {
  if (!on) return null
  const need = needFor(channel)
  if (need === 'open') return null
  if (!role) return refusedError('signin')
  return roleCan(role, need) ? null : refusedError(need)
}

// ---------------------------------------------------------------- people

export interface Person {
  id: string
  name: string
  role: Role
  /** Campuses this person may sign in at; empty means all. Admins are never limited. */
  campuses: string[]
}

/** A person as saved, with their PIN hashed. */
export interface SavedPerson extends Person {
  salt: string
  hash: string
}

/** What the sign-in screen and the header need. */
export interface RolesState {
  on: boolean
  /** Who is signed in on this computer, or null. */
  person: Person | null
  /** Names to tap on the sign-in screen: only people allowed at this computer's campus. */
  people: Person[]
  campuses: Campus[]
  /** The campus this computer is for ('' when there are no campuses). */
  campusId: string
}

export const ROLES_OFF: RolesState = { on: false, person: null, people: [], campuses: [], campusId: '' }

export function cleanName(name: unknown): string {
  return String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

/** May this person sign in at this campus? */
export function allowedAtCampus(p: Person, campusId: string): boolean {
  if (p.role === 'admin' || !campusId || !p.campuses.length) return true
  return p.campuses.includes(campusId)
}

/** Keeps the rule "there is always at least one Admin". Returns an error key or null. */
export function peopleProblem(people: Person[]): 'needAdmin' | null {
  return people.some((p) => p.role === 'admin') ? null : 'needAdmin'
}

/** Names on the sign-in screen, A to Z. */
export function signInList(people: Person[], campusId: string): Person[] {
  return people.filter((p) => allowedAtCampus(p, campusId)).sort((a, b) => a.name.localeCompare(b.name))
}

// ---------------------------------------------------------------- recovery code

/** Letters and digits that can't be mixed up when written down by hand (no 0/O, 1/I/L). */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** A recovery code like "K7QM-3RXA-9PDE" from random bytes. */
export function makeRecoveryCode(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < 12; i++) s += CODE_LETTERS[bytes[i % bytes.length] % CODE_LETTERS.length]
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

/** What the person typed, tidied: spaces, dashes and small or capital letters don't matter. */
export function normalRecoveryCode(typed: string): string {
  return String(typed ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

// ---------------------------------------------------------------- campuses

export interface Campus {
  id: string
  name: string
  /** The Bible version picked first at this campus ('' = keep the computer's own choice). */
  bibleId: string
}

export function cleanCampuses(raw: unknown): Campus[] {
  if (!Array.isArray(raw)) return []
  const out: Campus[] = []
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue
    const o = c as Partial<Campus>
    const id = String(o.id ?? '')
    const name = cleanName(o.name)
    if (!id || !name || out.some((x) => x.id === id)) continue
    out.push({ id, name, bibleId: String(o.bibleId ?? '') })
  }
  return out
}

/** The campus this computer is for: the one chosen, or the first when that one is gone. */
export function currentCampus(campuses: Campus[], chosen: string): Campus | null {
  return campuses.find((c) => c.id === chosen) ?? campuses[0] ?? null
}

/** Settings each campus keeps for itself. Everything else (songs, media, Bibles) is shared. */
export const CAMPUS_SETTINGS = ['theme', 'logo']

/**
 * Where a setting is kept for a campus. The first campus uses the usual place,
 * so a church that adds campuses keeps its look and logo for the first one,
 * and a new campus starts from them until it is changed.
 */
export function campusSettingKey(key: string, campuses: Campus[], chosen: string): string {
  if (!CAMPUS_SETTINGS.includes(key)) return key
  const c = currentCampus(campuses, chosen)
  if (!c || c.id === campuses[0].id) return key
  return `campus.${c.id}.${key}`
}

/**
 * Does a service list belong at this campus? Lists made before campuses
 * existed (no campus) and lists of a removed campus belong to the first.
 */
export function serviceAtCampus(serviceCampus: string | null, campuses: Campus[], chosen: string): boolean {
  const c = currentCampus(campuses, chosen)
  if (!c) return true
  const owner = serviceCampus && campuses.some((x) => x.id === serviceCampus) ? serviceCampus : campuses[0].id
  return owner === c.id
}

// ---------------------------------------------------------------- what changed

export interface LogEntry {
  at: string
  person: string
  action: string
}

/** How many entries "What changed" keeps. */
export const LOG_KEEP = 1000
