import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  actionFor,
  assignKey,
  checkKey,
  conflictFor,
  findConflicts,
  keyLabel,
  keyOf,
  normalKey,
  removeKey,
  resolveShortcuts,
  shortcutChanges,
  SHORTCUTS,
  STANDARD_SHORTCUTS,
  type KeyPress
} from '../src/shared/shortcuts'
import { availableUpdate, compareVersions, DEFAULT_UPDATE_SETTINGS, newerRelease, RELEASES_PAGE, shouldCheckNow } from '../src/shared/system'
import { nextVisibleStep, TOUR_STEPS } from '../src/shared/tour'
import { blockedWhenLocked } from '../src/shared/safety'
import { WORDS } from '../src/shared/words'
import { migrate } from '../src/main/migrations'
import { saveSong } from '../src/main/songs'
import { backupPath, copyLibrary, databaseCounts, isInside, libraryFiles, listBackups, planMove, swapInDatabase, verifyCopy } from '../src/main/v1b/folder'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-sys-'))
const press = (key: string, mods: Partial<KeyPress> = {}): KeyPress => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods })

describe('keyboard shortcuts', () => {
  it('turns key presses into key names', () => {
    expect(keyOf(press('b'))).toBe('B')
    expect(keyOf(press('B', { shiftKey: true }))).toBe('B')
    expect(keyOf(press(' '))).toBe('Space')
    expect(keyOf(press('f', { ctrlKey: true }))).toBe('Ctrl+F')
    expect(keyOf(press('f', { metaKey: true }))).toBe('Ctrl+F')
    expect(keyOf(press('K', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+K')
    expect(keyOf(press('F5', { shiftKey: true }))).toBe('Shift+F5')
    expect(keyOf(press('Shift', { shiftKey: true }))).toBe('')
    expect(keyOf(press('Control', { ctrlKey: true }))).toBe('')
  })

  it('reads saved keys written any way', () => {
    expect(normalKey('ctrl+f')).toBe('Ctrl+F')
    expect(normalKey('Cmd+Shift+k')).toBe('Ctrl+Shift+K')
    expect(normalKey('space')).toBe('Space')
    expect(normalKey('Ctrl++')).toBe('Ctrl++')
  })

  it('matches the standard keys the window always had', () => {
    const map = STANDARD_SHORTCUTS
    const act = (k: string, m?: Partial<KeyPress>) => actionFor(map, keyOf(press(k, m)))
    expect(act(' ')).toBe('next')
    expect(act('ArrowRight')).toBe('next')
    expect(act('PageDown')).toBe('next')
    expect(act('ArrowLeft')).toBe('prev')
    expect(act('PageUp')).toBe('prev')
    expect(act('b')).toBe('black')
    expect(act('.')).toBe('black')
    expect(act('c')).toBe('clear')
    expect(act('Escape')).toBe('hideWords')
    expect(act('l')).toBe('logo')
    expect(act('f', { ctrlKey: true })).toBe('findSong')
    expect(act('b', { ctrlKey: true })).toBe('findBible')
    expect(act('F1')).toBe('help')
    expect(act('x')).toBeNull()
    expect(act('3')).toBeNull()
  })

  it('has no clashes or bad keys in the standard table, and words for every action', () => {
    expect(findConflicts(STANDARD_SHORTCUTS)).toEqual([])
    for (const s of SHORTCUTS) {
      for (const k of s.keys) expect(checkKey(s.id, k), `${s.id} ${k}`).toBeNull()
      expect(WORDS[s.label]).toBeTruthy()
    }
  })

  it('refuses keys that would cause trouble', () => {
    expect(checkKey('findSong', 'S')).toBe('needsModifier')
    expect(checkKey('help', 'H')).toBe('needsModifier')
    expect(checkKey('help', 'F2')).toBeNull()
    expect(checkKey('findSong', 'Alt+S')).toBeNull()
    expect(checkKey('black', 'X')).toBeNull()
    expect(checkKey('black', 'Ctrl+C')).toBe('reserved')
    expect(checkKey('black', 'Ctrl+Q')).toBe('reserved')
    expect(checkKey('black', '5')).toBe('slideNumber')
    expect(checkKey('black', 'Tab')).toBe('never')
    expect(checkKey('black', 'Enter')).toBe('never')
    expect(checkKey('black', '')).toBe('empty')
  })

  it('keeps saved changes and drops bad ones', () => {
    const map = resolveShortcuts({ black: ['x', 'Ctrl+C'], findSong: ['S'], logo: [] })
    expect(map.black).toEqual(['X'])
    expect(map.findSong).toEqual(['Ctrl+F'])
    expect(map.logo).toEqual(['L'])
    expect(resolveShortcuts(null)).toEqual(STANDARD_SHORTCUTS)
    expect(resolveShortcuts('nonsense' as never)).toEqual(STANDARD_SHORTCUTS)
    expect(shortcutChanges(map)).toEqual({ black: ['X'] })
    expect(shortcutChanges(STANDARD_SHORTCUTS)).toEqual({})
  })

  it('moves a key from one action to another, but never leaves an action with no key', () => {
    // "." belongs to black, which also has B: it can be taken.
    const r = assignKey(STANDARD_SHORTCUTS, 'logo', '.')
    expect(r.problem).toBeNull()
    expect(r.tookFrom).toBe('black')
    expect(r.map.logo).toEqual(['L', '.'])
    expect(r.map.black).toEqual(['B'])
    // C is clear's only key.
    const only = assignKey(STANDARD_SHORTCUTS, 'logo', 'C')
    expect(only.problem).toBe('onlyKey')
    expect(only.map).toBe(STANDARD_SHORTCUTS)
    // Replace one key in place.
    expect(assignKey(STANDARD_SHORTCUTS, 'logo', 'K', 'L').map.logo).toEqual(['K'])
    expect(assignKey(STANDARD_SHORTCUTS, 'findSong', 'S').problem).toBe('needsModifier')
    expect(conflictFor(STANDARD_SHORTCUTS, 'logo', 'B')).toBe('black')
    expect(conflictFor(STANDARD_SHORTCUTS, 'black', 'B')).toBeNull()
  })

  it('removes keys but keeps the last one, and finds clashes', () => {
    expect(removeKey(STANDARD_SHORTCUTS, 'black', '.').black).toEqual(['B'])
    expect(removeKey(STANDARD_SHORTCUTS, 'clear', 'C').clear).toEqual(['C'])
    expect(findConflicts({ ...STANDARD_SHORTCUTS, logo: ['B'] })).toEqual([{ key: 'B', actions: ['black', 'logo'] }])
  })

  it('writes keys the way people read them', () => {
    expect(keyLabel('ArrowRight')).toBe('→')
    expect(keyLabel('Ctrl+F')).toBe('Ctrl+F')
    expect(keyLabel('Ctrl+F', true)).toBe('⌘F')
    expect(keyLabel('Ctrl++')).toBe('Ctrl++')
  })
})

describe('new version note', () => {
  it('compares versions', () => {
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0)
    expect(compareVersions('v1.2.0', '1.10.0')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '1.99.99')).toBeGreaterThan(0)
    expect(compareVersions('1.2', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.0-beta.1', '1.2.0')).toBeLessThan(0)
    expect(compareVersions('1.2.0-beta.2', '1.2.0-beta.10')).toBeLessThan(0)
    expect(compareVersions('1.2.0-alpha', '1.2.0-beta')).toBeLessThan(0)
    expect(compareVersions('1.2.0', '1.2.0-rc.1')).toBeGreaterThan(0)
  })

  it('asks GitHub at most once a day, only online and with nothing on the big screen', () => {
    const now = Date.UTC(2026, 11, 20, 10)
    const day = 86400000
    const s = { on: true, lastCheck: now - day - 1 }
    expect(shouldCheckNow(s, now, true, false)).toBe(true)
    expect(shouldCheckNow({ on: true, lastCheck: 0 }, now, true, false)).toBe(true)
    expect(shouldCheckNow({ on: true, lastCheck: now - day / 2 }, now, true, false)).toBe(false)
    expect(shouldCheckNow(s, now, false, false)).toBe(false)
    expect(shouldCheckNow(s, now, true, true)).toBe(false)
    expect(shouldCheckNow({ ...s, on: false }, now, true, false)).toBe(false)
    expect(shouldCheckNow({ on: true, lastCheck: now + 5 * day }, now, true, false)).toBe(true)
  })

  it('reads GitHub’s answer: newer full releases only', () => {
    const url = `${RELEASES_PAGE}/tag/v1.1.0`
    expect(newerRelease({ tag_name: 'v1.1.0', html_url: url }, '1.0.0')).toEqual({ version: '1.1.0', url })
    expect(newerRelease({ tag_name: 'v1.0.0', html_url: url }, '1.0.0')).toBeNull()
    expect(newerRelease({ tag_name: 'v0.9.0', html_url: url }, '1.0.0')).toBeNull()
    expect(newerRelease({ tag_name: 'v1.1.0', prerelease: true }, '1.0.0')).toBeNull()
    expect(newerRelease({ tag_name: 'v1.1.0', draft: true }, '1.0.0')).toBeNull()
    expect(newerRelease({ tag_name: 'v1.1.0-beta.1' }, '1.0.0')).toBeNull()
    expect(newerRelease({ tag_name: 'nightly' }, '1.0.0')).toBeNull()
    expect(newerRelease({ message: 'API rate limit exceeded' }, '1.0.0')).toBeNull()
    expect(newerRelease(null, '1.0.0')).toBeNull()
    // Never a link to anywhere but Zamar's own releases.
    expect(newerRelease({ tag_name: '1.1.0', html_url: 'https://evil.example/zamar' }, '1.0.0')?.url).toBe(RELEASES_PAGE)
  })

  it('shows the note until it is closed or Zamar is updated', () => {
    const latest = { version: '1.1.0', url: RELEASES_PAGE }
    const s = { ...DEFAULT_UPDATE_SETTINGS, latest }
    expect(availableUpdate(s, '1.0.0')).toEqual(latest)
    expect(availableUpdate({ ...s, dismissed: '1.1.0' }, '1.0.0')).toBeNull()
    expect(availableUpdate({ ...s, dismissed: '1.0.5' }, '1.0.0')).toEqual(latest)
    expect(availableUpdate(s, '1.1.0')).toBeNull()
    expect(availableUpdate({ ...s, on: false }, '1.0.0')).toBeNull()
  })
})

function makeLibrary(songs: string[]): { root: string; db: DatabaseSync } {
  const root = tmp()
  for (const d of ['bibles', 'media', 'backups', 'languages']) fs.mkdirSync(path.join(root, d), { recursive: true })
  const db = new DatabaseSync(path.join(root, 'zamar.db'))
  db.exec('PRAGMA journal_mode = WAL')
  migrate(db)
  for (const title of songs) saveSong(db, { title, lyrics: `[Verse 1]\n${title} line`, author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 })
  fs.writeFileSync(path.join(root, 'media', 'cross.jpg'), Buffer.alloc(5000, 7))
  fs.writeFileSync(path.join(root, 'bibles', 'kjv.zbible'), 'bible bytes')
  fs.writeFileSync(path.join(root, 'live-state.json'), '{}')
  fs.writeFileSync(path.join(root, '.zamar-running'), '123')
  return { root, db }
}

describe('moving the Zamar folder', () => {
  it('lists the files to copy, leaving out the open database and the running marker', () => {
    const { root, db } = makeLibrary(['A'])
    const rels = libraryFiles(root).map((f) => f.rel)
    expect(rels).toContain('media/cross.jpg')
    expect(rels).toContain('bibles/kjv.zbible')
    expect(rels).not.toContain('zamar.db')
    expect(rels).not.toContain('zamar.db-wal')
    expect(rels).not.toContain('.zamar-running')
    db.close()
  })

  it('picks a safe place for the copy', () => {
    const { root, db } = makeLibrary([])
    const empty = tmp()
    expect(planMove(root, empty)).toEqual({ to: empty })
    expect(planMove(root, path.join(empty, 'new'))).toEqual({ to: path.join(empty, 'new') })
    const full = tmp()
    fs.writeFileSync(path.join(full, 'notes.txt'), 'x')
    expect(planMove(root, full)).toEqual({ to: path.join(full, 'Zamar') })
    fs.mkdirSync(path.join(full, 'Zamar'))
    fs.writeFileSync(path.join(full, 'Zamar', 'other.txt'), 'x')
    expect(planMove(root, full)).toEqual({ problem: 'notEmpty' })
    const other = tmp()
    fs.writeFileSync(path.join(other, 'zamar.db'), '')
    expect(planMove(root, other)).toEqual({ problem: 'notEmpty' })
    expect(planMove(root, path.join(root, 'media'))).toEqual({ problem: 'inside' })
    expect(planMove(root, root)).toEqual({ problem: 'inside' })
    expect(planMove(root, path.dirname(root))).toEqual({ problem: 'inside' })
    expect(isInside('/a/b/c', '/a/b')).toBe(true)
    expect(isInside('/a/bc', '/a/b')).toBe(false)
    db.close()
  })

  it('copies everything, including songs from the open database, and checks the copy', async () => {
    const { root, db } = makeLibrary(['Amazing Grace', 'It Is Well'])
    const to = path.join(tmp(), 'moved')
    const steps: string[] = []
    const problems = await copyLibrary(db, root, to, (p) => steps.push(p.step))
    expect(problems).toEqual([])
    expect(steps).toContain('copy')
    expect(steps).toContain('verify')
    expect(fs.readFileSync(path.join(to, 'media', 'cross.jpg'))).toEqual(fs.readFileSync(path.join(root, 'media', 'cross.jpg')))
    expect(fs.existsSync(path.join(to, '.zamar-running'))).toBe(false)
    expect(fs.statSync(path.join(to, 'languages')).isDirectory()).toBe(true)
    expect(databaseCounts(path.join(to, 'zamar.db'))).toEqual({ songs: 2, services: 0 })
    // The old folder is untouched.
    expect(fs.existsSync(path.join(root, 'media', 'cross.jpg'))).toBe(true)

    // A damaged copy is caught.
    fs.writeFileSync(path.join(to, 'media', 'cross.jpg'), Buffer.alloc(5000, 8))
    fs.rmSync(path.join(to, 'bibles', 'kjv.zbible'))
    expect((await verifyCopy(db, root, to)).sort()).toEqual(['bibles/kjv.zbible', 'media/cross.jpg'])
    // So is a database with songs missing.
    saveSong(db, { title: 'New one', lyrics: 'x', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 })
    expect(await verifyCopy(db, root, to)).toContain('zamar.db')
    db.close()
  })

  it('never copies over files already there', async () => {
    const { root, db } = makeLibrary(['A'])
    const to = tmp()
    fs.mkdirSync(path.join(to, 'media'))
    fs.writeFileSync(path.join(to, 'media', 'cross.jpg'), 'keep me')
    await expect(copyLibrary(db, root, to)).rejects.toThrow()
    expect(fs.readFileSync(path.join(to, 'media', 'cross.jpg'), 'utf8')).toBe('keep me')
    db.close()
  })
})

describe('restoring a backup', () => {
  it('lists backups newest first with song counts, skipping broken files', () => {
    const { root, db } = makeLibrary(['A', 'B', 'C'])
    const dir = path.join(root, 'backups')
    db.exec(`VACUUM INTO '${path.join(dir, 'zamar-2026-12-13.db')}'`)
    saveSong(db, { title: 'D', lyrics: 'x', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 })
    db.exec(`VACUUM INTO '${path.join(dir, 'zamar-2026-12-20.db')}'`)
    db.exec(`VACUUM INTO '${path.join(dir, 'zamar-before-update-5.db')}'`)
    fs.writeFileSync(path.join(dir, 'zamar-2026-12-19.db'), 'not a database')
    const old = new Date(2026, 11, 13, 9).getTime() / 1000
    fs.utimesSync(path.join(dir, 'zamar-2026-12-13.db'), old, old)
    const day = new Date(2026, 11, 20, 9).getTime() / 1000
    fs.utimesSync(path.join(dir, 'zamar-2026-12-20.db'), day, day)
    const list = listBackups(dir)
    expect(list.map((b) => b.file)).toEqual(['zamar-before-update-5.db', 'zamar-2026-12-20.db', 'zamar-2026-12-13.db'])
    expect(list.map((b) => b.songs)).toEqual([4, 4, 3])
    expect(list[0].kind).toBe('update')
    expect(list[1].kind).toBe('daily')
    expect(listBackups(path.join(root, 'nowhere'))).toEqual([])
    db.close()
  })

  it('only accepts plain backup names from the window', () => {
    const { root, db } = makeLibrary([])
    const dir = path.join(root, 'backups')
    db.exec(`VACUUM INTO '${path.join(dir, 'zamar-2026-12-20.db')}'`)
    expect(backupPath(dir, 'zamar-2026-12-20.db')).toBe(path.join(dir, 'zamar-2026-12-20.db'))
    expect(backupPath(dir, '../zamar.db')).toBeNull()
    expect(backupPath(dir, 'zamar-../../x.db')).toBeNull()
    expect(backupPath(dir, 'zamar-2026-01-01.db')).toBeNull()
    expect(backupPath(dir, 42 as never)).toBeNull()
    db.close()
  })

  it('puts the backup in place of the closed database, dropping the old journal files', () => {
    const { root, db } = makeLibrary(['A', 'B'])
    const backup = path.join(root, 'backups', 'zamar-2026-12-20.db')
    db.exec(`VACUUM INTO '${backup}'`)
    saveSong(db, { title: 'C', lyrics: 'x', author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 })
    db.close()
    fs.writeFileSync(path.join(root, 'zamar.db-wal'), 'stale')
    swapInDatabase(root, backup)
    expect(fs.existsSync(path.join(root, 'zamar.db-wal'))).toBe(false)
    expect(databaseCounts(path.join(root, 'zamar.db'))).toEqual({ songs: 2, services: 0 })
  })

  it('refuses a broken backup and leaves the database alone', () => {
    const { root, db } = makeLibrary(['A'])
    db.close()
    const bad = path.join(root, 'backups', 'zamar-2026-12-20.db')
    fs.writeFileSync(bad, 'garbage')
    expect(() => swapInDatabase(root, bad)).toThrow()
    expect(databaseCounts(path.join(root, 'zamar.db'))).toEqual({ songs: 1, services: 0 })
    expect(fs.existsSync(path.join(root, 'zamar.db.restoring'))).toBe(false)
  })
})

describe('Sunday lock covers the risky new actions', () => {
  it('blocks moving, restoring and changing keys, but not looking', () => {
    for (const ch of ['system:shortcuts:set', 'system:library:setFolder', 'system:library:removeOld', 'system:backups:restore', 'system:updates:setOn']) {
      expect(blockedWhenLocked(ch), ch).toBe(true)
    }
    for (const ch of ['system:shortcuts:get', 'system:library:info', 'system:backups:list', 'system:updates:get', 'system:updates:dismiss']) {
      expect(blockedWhenLocked(ch), ch).toBe(false)
    }
  })
})

describe('guided tour', () => {
  it('skips steps whose part of the window is missing', () => {
    expect(nextVisibleStep([true, false, true], 1, 1)).toBe(2)
    expect(nextVisibleStep([true, false, true], 1, -1)).toBe(0)
    expect(nextVisibleStep([false, false], 0, 1)).toBe(-1)
    expect(nextVisibleStep([true, true], 2, 1)).toBe(-1)
    expect(nextVisibleStep([true, true], -1, -1)).toBe(-1)
  })

  it('has 5 to 7 steps, each with words and a part of the window to point at', () => {
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(5)
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(7)
    const src = path.join(__dirname, '../src/renderer/operator')
    const all: string[] = []
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name)
        if (f.isDirectory()) walk(p)
        else if (f.name.endsWith('.tsx')) all.push(fs.readFileSync(p, 'utf8'))
      }
    }
    walk(src)
    const code = all.join('\n')
    for (const s of TOUR_STEPS) {
      expect(WORDS[s.title]).toBeTruthy()
      expect(WORDS[s.body]).toBeTruthy()
      expect(code, s.targets[0]).toContain(`data-tour="${s.targets[0]}"`)
    }
  })
})
