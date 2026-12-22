// Piece E, "Help and getting started": What's new, the clicker test, the Pro
// tours and editing a translation inside Zamar.
import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { decideAtStart, latestNotes, notesSince, WHATS_NEW, type WhatsNewNote } from '../src/shared/next/guide-whatsnew'
import { giveButtonTo, jobsSeen, readPress } from '../src/shared/next/guide-clicker'
import { chapterTargets, PRO_CHAPTERS } from '../src/shared/next/guide-tour'
import {
  changesFile,
  countChanges,
  editText,
  emptyLanguageFile,
  mergeChanges,
  newLanguageProblem,
  noChanges,
  progress,
  putBack,
  readChangesFile,
  reapply,
  rows,
  textProblem
} from '../src/shared/next/guide-translate'
import { GUIDE_HELP, GUIDE_WORDS } from '../src/shared/next/guide'
import { keyOf, resolveShortcuts, STANDARD_SHORTCUTS, type KeyPress } from '../src/shared/shortcuts'
import { nextVisibleStep } from '../src/shared/tour'
import { checkLanguageFile } from '../src/shared/languages'
import { blockedWhenLocked } from '../src/shared/safety'
import { needFor } from '../src/shared/later/roles-rules'
import { WORDS, type Word } from '../src/shared/words'
import { LanguageStore } from '../src/main/languages'
import { applyFixes } from '../scripts/languages-apply'

const dirs: string[] = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-guide-'))
  dirs.push(d)
  return d
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true })
})

// ---------------------------------------------------------------- what's new

describe("what's new", () => {
  const item = { title: 'guide.new.clicker.title', body: 'guide.new.clicker.body' } as const
  const notes: WhatsNewNote[] = [
    { version: '1.2.0', items: [item] },
    { version: '1.1.0', items: [item] },
    { version: '1.0.5', items: [item] }
  ]

  it('shows nothing on a brand-new copy, and remembers the version', () => {
    expect(decideAtStart(notes, { seen: null, current: '1.2.0', firstStart: true })).toEqual({ show: [], remember: '1.2.0' })
  })

  it('shows what arrived since the version last seen, newest first', () => {
    const d = decideAtStart(notes, { seen: '1.0.5', current: '1.2.0', firstStart: false })
    expect(d.show.map((n) => n.version)).toEqual(['1.2.0', '1.1.0'])
    expect(d.remember).toBe('1.2.0')
  })

  it('shows nothing the second time, or when an older copy is put back', () => {
    expect(decideAtStart(notes, { seen: '1.2.0', current: '1.2.0', firstStart: false })).toEqual({ show: [], remember: null })
    expect(decideAtStart(notes, { seen: '1.2.0', current: '1.1.0', firstStart: false })).toEqual({ show: [], remember: null })
  })

  it('shows only the newest notes to a church that used Zamar before this page existed', () => {
    const d = decideAtStart(notes, { seen: null, current: '1.1.0', firstStart: false })
    expect(d.show.map((n) => n.version)).toEqual(['1.1.0'])
    expect(d.remember).toBe('1.1.0')
  })

  it('remembers an update that has no notes, without showing a page', () => {
    expect(decideAtStart(notes, { seen: '1.2.0', current: '1.2.1', firstStart: false })).toEqual({ show: [], remember: '1.2.1' })
  })

  it('never shows notes for a version newer than the one running', () => {
    expect(notesSince(notes, '0.0.0', '1.0.9').map((n) => n.version)).toEqual(['1.0.5'])
  })

  it('always has something for the button in Help', () => {
    expect(latestNotes(notes, '1.1.3').map((n) => n.version)).toEqual(['1.1.0'])
    expect(latestNotes(notes, '0.9.0').map((n) => n.version)).toEqual(['1.2.0'])
  })

  it('has words for every note, and notes for the version being built', () => {
    for (const n of WHATS_NEW) {
      expect(n.items.length).toBeGreaterThan(0)
      for (const it of n.items) {
        expect(WORDS).toHaveProperty(it.title)
        expect(WORDS).toHaveProperty(it.body)
      }
    }
    const version = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')).version as string
    expect(notesSince(WHATS_NEW, '1.0.0', version).length).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------- press your clicker

describe('press your clicker', () => {
  const press = (key: string, more: Partial<KeyPress> = {}) => keyOf({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more })

  it('knows the keys ordinary clickers send', () => {
    const map = STANDARD_SHORTCUTS
    expect(readPress(map, press('PageDown')).action).toBe('next')
    expect(readPress(map, press('PageUp')).action).toBe('prev')
    expect(readPress(map, press('ArrowRight')).action).toBe('next')
    expect(readPress(map, press('b')).action).toBe('black')
    expect(readPress(map, press('.')).action).toBe('black')
  })

  it('ticks off forward and back once both were pressed', () => {
    const map = STANDARD_SHORTCUTS
    expect(jobsSeen([readPress(map, 'PageDown')])).toEqual({ next: true, prev: false, black: false })
    expect(jobsSeen([readPress(map, 'PageDown'), readPress(map, 'PageUp'), readPress(map, 'B')])).toEqual({ next: true, prev: true, black: true })
  })

  it('offers to set a button Zamar does not use, and sets it', () => {
    // The "start slide show" button of many clickers sends F5.
    const p = readPress(STANDARD_SHORTCUTS, press('F5'))
    expect(p).toMatchObject({ action: null, canSet: true, slideNumber: false })
    const r = giveButtonTo(STANDARD_SHORTCUTS, 'next', p.key)
    expect(r.problem).toBeNull()
    expect(r.map.next).toEqual([...STANDARD_SHORTCUTS.next, 'F5'])
    expect(readPress(r.map, 'F5').action).toBe('next')
    // What is saved reads back the same.
    expect(resolveShortcuts({ next: r.map.next }).next).toContain('F5')
  })

  it('moves a button from another action, but never takes an action’s only key', () => {
    const r = giveButtonTo(STANDARD_SHORTCUTS, 'prev', 'ArrowDown')
    expect(r.tookFrom).toBe('next')
    expect(r.map.next).not.toContain('ArrowDown')
    expect(r.map.prev).toContain('ArrowDown')
    // Escape is the only key for "hide words".
    const only = giveButtonTo(STANDARD_SHORTCUTS, 'black', 'Escape')
    expect(only.problem).toBe('onlyKey')
    expect(only.map).toBe(STANDARD_SHORTCUTS)
  })

  it('says so when a button cannot be used', () => {
    expect(readPress(STANDARD_SHORTCUTS, 'Tab').canSet).toBe(false)
    expect(readPress(STANDARD_SHORTCUTS, '3')).toMatchObject({ slideNumber: true, canSet: false, action: null })
  })

  it('changes nothing when the button already does that job', () => {
    expect(giveButtonTo(STANDARD_SHORTCUTS, 'next', 'PageDown').map).toBe(STANDARD_SHORTCUTS)
  })
})

// ---------------------------------------------------------------- tours for the Pro screens

describe('tours for the Pro screens', () => {
  it('has three chapters with words for every step', () => {
    expect(PRO_CHAPTERS.map((c) => c.id)).toEqual(['remote', 'singers', 'stream'])
    for (const c of PRO_CHAPTERS) {
      expect(WORDS).toHaveProperty(c.name)
      expect(c.steps.length).toBeGreaterThanOrEqual(3)
      for (const s of c.steps) {
        expect(WORDS).toHaveProperty(s.title)
        expect(WORDS).toHaveProperty(s.body)
      }
    }
  })

  it('points only at parts the Settings screens really have', () => {
    const screens = ['RemoteSettings.tsx', 'OutputsSettings.tsx'].map((f) => fs.readFileSync(path.join(__dirname, '../src/renderer/operator', f), 'utf8')).join('\n')
    for (const name of chapterTargets()) expect(screens, name).toContain(`data-tour="${name}"`)
  })

  it('shows every step of a chapter even before the feature is turned on', () => {
    for (const c of PRO_CHAPTERS) {
      // Nothing of the chapter is on screen (the role cannot see that part of Settings).
      const visible = c.steps.map((s) => !!s.always)
      expect(nextVisibleStep(visible, 0, 1)).toBe(0)
      expect(visible.filter(Boolean).length).toBe(c.steps.length)
    }
  })
})

// ---------------------------------------------------------------- editing a translation

describe('editing a translation', () => {
  const KEY = 'header.black' // pro "Black", simple "Blank screen"
  const HOLES = 'header.newServiceName' // "Service {date}"
  const SAME = 'header.settings' // the same text in pro and simple
  const base = { [KEY]: { pro: 'Negro', simple: 'Pantalla vacía' } } as Record<string, Partial<Word>>
  const none = noChanges('es', 'Español')

  it('changes a text and remembers what it was', () => {
    const r = editText(base, none, KEY, 'pro', 'Pantalla negra')
    expect(r.problem).toBeNull()
    expect(r.words[KEY]).toEqual({ pro: 'Pantalla negra', simple: 'Pantalla vacía' })
    expect(r.changes.changes).toEqual({ [KEY]: { pro: 'Pantalla negra' } })
    expect(r.changes.was).toEqual({ [KEY]: { pro: 'Negro' } })
    expect(countChanges(r.changes)).toBe(1)
    // The original is untouched.
    expect(base[KEY]!.pro).toBe('Negro')
  })

  it('keeps the first "was" through several edits, and forgets the change when it is typed back', () => {
    const a = editText(base, none, KEY, 'pro', 'Uno')
    const b = editText(a.words, a.changes, KEY, 'pro', 'Dos')
    expect(b.changes.was[KEY]).toEqual({ pro: 'Negro' })
    const c = editText(b.words, b.changes, KEY, 'pro', 'Negro')
    expect(c.changes.changes).toEqual({})
    expect(c.changes.was).toEqual({})
    expect(c.words).toEqual(base)
  })

  it('puts a text back', () => {
    const a = editText(base, none, KEY, 'simple', 'Otra cosa')
    const b = putBack(a.words, a.changes, KEY, 'simple')
    expect(b.words).toEqual(base)
    expect(countChanges(b.changes)).toBe(0)
    // Nothing to put back is not an error.
    expect(putBack(base, none, KEY, 'pro').words).toBe(base)
  })

  it('treats an empty box, or the English text, as "show English"', () => {
    const a = editText(base, none, KEY, 'pro', '   ')
    expect(a.words[KEY]).toEqual({ simple: 'Pantalla vacía' })
    expect(a.changes.changes[KEY]).toEqual({ pro: '' })
    const b = editText(base, none, KEY, 'pro', WORDS[KEY].pro)
    expect(b.words[KEY]).toEqual({ simple: 'Pantalla vacía' })
    // A phrase with nothing left is removed altogether.
    const c = editText(a.words, a.changes, KEY, 'simple', '')
    expect(c.words).toEqual({})
  })

  it('refuses a text that would break a screen, and changes nothing', () => {
    const r = editText(base, none, HOLES, 'pro', 'Servicio {fecha}')
    expect(r.problem).toBe('holes')
    expect(r.words).toBe(base)
    expect(r.changes).toBe(none)
    expect(editText(base, none, HOLES, 'pro', 'Servicio del {date}').problem).toBeNull()
    expect(textProblem(KEY, 'pro', 'x'.repeat(500))).toBe('long')
    expect(textProblem('no.such.word', 'pro', 'x')).toBe('unknown')
    expect(textProblem('constructor', 'pro', 'x')).toBe('unknown')
  })

  it('lists every phrase, and filters by search, untranslated and changed', () => {
    const all = rows(base, none)
    expect(all.length).toBe(Object.keys(WORDS).length)
    expect(all.find((r) => r.key === SAME)!.oneText).toBe(true)
    expect(all.find((r) => r.key === KEY)!.oneText).toBe(false)
    expect(rows(base, none, { show: 'todo' }).length).toBe(all.length - 1)
    expect(rows(base, none, { q: 'pantalla vac' }).map((r) => r.key)).toEqual([KEY])
    expect(rows(base, none, { q: 'BLANK SCREEN' }).map((r) => r.key)).toContain(KEY)
    const a = editText(base, none, SAME, 'pro', 'Ajustes')
    expect(rows(a.words, a.changes, { show: 'mine' }).map((r) => r.key)).toEqual([SAME])
    // Half-translated phrases still count as to do.
    expect(rows(a.words, a.changes, { show: 'todo' }).map((r) => r.key)).toContain(SAME)
    expect(progress(a.words)).toEqual({ done: 3, total: Object.keys(WORDS).length * 2 })
  })

  it('puts fixes back on top of a newer copy of the language', () => {
    const a = editText(base, none, KEY, 'pro', 'Pantalla negra')
    const b = editText(a.words, a.changes, KEY, 'simple', 'Sin imagen')
    // The newer copy took the first fix and changed something else.
    const newer = { [KEY]: { pro: 'Pantalla negra', simple: 'Pantalla en blanco' }, [SAME]: { pro: 'Ajustes', simple: 'Ajustes' } }
    const r = reapply(newer, b.changes)
    expect(r.words[KEY]).toEqual({ pro: 'Pantalla negra', simple: 'Sin imagen' })
    expect(r.words[SAME]).toEqual(newer[SAME])
    // The fix that was taken is done with; the other remembers the new "was".
    expect(r.changes.changes).toEqual({ [KEY]: { simple: 'Sin imagen' } })
    expect(r.changes.was).toEqual({ [KEY]: { simple: 'Pantalla en blanco' } })
  })

  it('drops a fix that no longer fits when the English changed', () => {
    const stale = { ...none, changes: { [HOLES]: { pro: 'Servicio {fecha}' }, 'gone.word': { pro: 'x' } }, was: {} }
    const r = reapply(base, stale)
    expect(r.words).toEqual(base)
    expect(r.changes.changes).toEqual({})
  })

  it('saves only the changes to the file to send back, and reads it again', () => {
    const a = editText(base, none, KEY, 'pro', 'Pantalla negra')
    const b = editText(a.words, a.changes, KEY, 'simple', '')
    const text = changesFile(b.changes, '1.1.0')
    expect(text.length).toBeLessThan(1000)
    const sent = readChangesFile(text)
    expect(sent).toEqual({ code: 'es', name: 'Español', words: { [KEY]: { pro: 'Pantalla negra', simple: '' } } })
    // It can never be added as a whole language by mistake.
    expect(() => checkLanguageFile(text)).toThrow('not-language')
    for (const bad of ['', '{}', '[]', '{"zamarLanguageChanges":1,"code":"es"}', '{"zamarLanguageChanges":1,"code":"../x","words":{}}', emptyLanguageFile('es', 'Español')])
      expect(() => readChangesFile(bad), bad).toThrow('not-changes')
  })

  it('adds a sent-back file to a language file, leaving out what would break a screen', () => {
    const file = JSON.stringify({ zamarLanguage: 1, code: 'es', name: 'Español', status: 'needs review', words: base }, null, 2)
    const sent = readChangesFile(
      JSON.stringify({
        zamarLanguageChanges: 1,
        code: 'ES',
        name: 'Español',
        words: { [KEY]: { pro: 'Pantalla negra', simple: '' }, [HOLES]: { pro: 'Servicio {fecha}' }, 'gone.word': { pro: 'x' }, [SAME]: { pro: 'Ajustes', simple: 'Ajustes' } }
      })
    )
    const r = mergeChanges(file, sent)
    expect(r.applied).toBe(4)
    expect(r.skipped.length).toBe(2)
    const out = JSON.parse(r.text)
    expect(out.status).toBe('needs review')
    expect(out.words[KEY]).toEqual({ pro: 'Pantalla negra' })
    expect(out.words[SAME]).toEqual({ pro: 'Ajustes', simple: 'Ajustes' })
    expect(checkLanguageFile(r.text).problems).toEqual([])
    expect(() => mergeChanges(file, { ...sent, code: 'fr' })).toThrow('wrong-language')
  })

  it('checks a new language’s code and name', () => {
    expect(newLanguageProblem('es', 'Español')).toBeNull()
    expect(newLanguageProblem('pt-BR', 'Português')).toBeNull()
    expect(newLanguageProblem('xx', 'Test')).toBe('code')
    expect(newLanguageProblem('español', 'Español')).toBe('code')
    expect(newLanguageProblem('../es', 'x')).toBe('code')
    expect(newLanguageProblem('es', '  ')).toBe('name')
  })
})

describe('the language store keeps a reviewer’s fixes', () => {
  const KEY = 'header.black'
  const language = (words: Record<string, Partial<Word>>) => JSON.stringify({ zamarLanguage: 1, code: 'es', name: 'Español', words })

  it('saves a fix in the language file and in the list of changes', () => {
    const dir = tmp()
    const store = new LanguageStore(dir)
    store.add(language({ [KEY]: { pro: 'Negro', simple: 'Pantalla vacía' } }))
    const r = store.edit('es', KEY, 'pro', 'Pantalla negra')
    expect(r.problem).toBeNull()
    expect(store.load('es')!.words[KEY]).toEqual({ pro: 'Pantalla negra', simple: 'Pantalla vacía' })
    expect(store.changes('es').changes).toEqual({ [KEY]: { pro: 'Pantalla negra' } })
    // The list of changes is not mistaken for a language.
    expect(store.list().map((l) => l.code)).toEqual(['es'])
    expect(fs.existsSync(path.join(dir, 'changes', 'es.json'))).toBe(true)
  })

  it('refuses a bad text without touching the file, and says when the language is gone', () => {
    const dir = tmp()
    const store = new LanguageStore(dir)
    store.add(language({ [KEY]: { pro: 'Negro' } }))
    const before = fs.readFileSync(path.join(dir, 'es.json'), 'utf8')
    expect(store.edit('es', 'header.newServiceName', 'pro', 'Servicio').problem).toBe('holes')
    expect(store.edit('es', 'no.such', 'pro', 'x').problem).toBe('unknown')
    expect(fs.readFileSync(path.join(dir, 'es.json'), 'utf8')).toBe(before)
    expect(store.edit('fr', KEY, 'pro', 'Noir').problem).toBe('missing')
    expect(store.edit('../../etc/passwd', KEY, 'pro', 'x').problem).toBe('missing')
  })

  it('keeps the fixes when a newer copy is downloaded or added', () => {
    const dir = tmp()
    const store = new LanguageStore(dir)
    store.add(language({ [KEY]: { pro: 'Negro', simple: 'Pantalla vacía' } }))
    store.edit('es', KEY, 'pro', 'Pantalla negra')
    const check = store.add(language({ [KEY]: { pro: 'Negro', simple: 'Pantalla en blanco' }, 'header.logo': { pro: 'Logotipo' } }))
    expect(store.load('es')!.words[KEY]).toEqual({ pro: 'Pantalla negra', simple: 'Pantalla en blanco' })
    expect(store.load('es')!.words['header.logo']).toEqual({ pro: 'Logotipo' })
    expect(check.info.done).toBe(3)
    expect(store.changes('es').was).toEqual({ [KEY]: { pro: 'Negro' } })
    // Once the collection has the fix, there is nothing left to send.
    store.add(language({ [KEY]: { pro: 'Pantalla negra' } }))
    expect(store.changes('es').changes).toEqual({})
    expect(fs.existsSync(path.join(dir, 'changes', 'es.json'))).toBe(false)
  })

  it('puts a text back and forgets the change', () => {
    const store = new LanguageStore(tmp())
    store.add(language({ [KEY]: { pro: 'Negro' } }))
    store.edit('es', KEY, 'pro', 'Otro')
    store.edit('es', KEY, 'pro', null)
    expect(store.load('es')!.words[KEY]).toEqual({ pro: 'Negro' })
    expect(store.changes('es').changes).toEqual({})
  })

  it('starts a new language, once', () => {
    const store = new LanguageStore(tmp())
    expect(store.create('ur', 'اردو')).toBeNull()
    expect(store.list()).toEqual([{ code: 'ur', name: 'اردو', done: 0, total: Object.keys(WORDS).length * 2 }])
    expect(store.create('UR', 'Urdu')).toBe('exists')
    expect(store.create('xx', 'Test')).toBe('code')
    expect(store.create('ur-PK', '')).toBe('name')
    store.edit('ur', KEY, 'pro', 'سیاہ')
    expect(store.load('ur')!.words[KEY]).toEqual({ pro: 'سیاہ' })
  })

  it('forgets the changes when the language is removed', () => {
    const dir = tmp()
    const store = new LanguageStore(dir)
    store.add(language({ [KEY]: { pro: 'Negro' } }))
    store.edit('es', KEY, 'pro', 'Otro')
    store.remove('es')
    expect(fs.existsSync(path.join(dir, 'changes', 'es.json'))).toBe(false)
    expect(store.changes('es').changes).toEqual({})
  })

  it('applies a sent-back file to languages/ with the script', () => {
    const dir = tmp()
    fs.writeFileSync(path.join(dir, 'es.json'), JSON.stringify({ zamarLanguage: 1, code: 'es', name: 'Español', words: { [KEY]: { pro: 'Negro' } } }, null, 2) + '\n')
    const store = new LanguageStore(tmp())
    store.add(language({ [KEY]: { pro: 'Negro' } }))
    store.edit('es', KEY, 'pro', 'Pantalla negra')
    const fixes = path.join(dir, 'fixes.json')
    fs.writeFileSync(fixes, changesFile(store.changes('es'), '1.1.0'))
    const r = applyFixes(fixes, dir)
    expect(r.applied).toBe(1)
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'es.json'), 'utf8')).words[KEY]).toEqual({ pro: 'Pantalla negra' })
    fs.writeFileSync(path.join(dir, 'fr-fixes.json'), changesFile(noChanges('fr', 'Français'), '1.1.0'))
    expect(() => applyFixes(path.join(dir, 'fr-fixes.json'), dir)).toThrow(/no fr\.json/)
  })
})

// ---------------------------------------------------------------- words, help and rules

describe('help and getting started: words and rules', () => {
  it('has a help page for each feature, with words', () => {
    expect(GUIDE_HELP.map((h) => h.id)).toEqual(['clicker', 'protours', 'translate', 'whatsnew'])
    for (const h of GUIDE_HELP) {
      expect(GUIDE_WORDS).toHaveProperty(h.title)
      expect(GUIDE_WORDS).toHaveProperty(h.body)
    }
  })

  it('lets anyone read, only an Admin change a translation, and nothing change while locked', () => {
    expect(needFor('guide2:whatsNew:get')).toBe('open')
    expect(needFor('guide2:lang:get')).toBe('open')
    for (const c of ['guide2:lang:saveText', 'guide2:lang:create', 'guide2:lang:saveChangesFile']) {
      expect(needFor(c), c).toBe('admin')
      expect(blockedWhenLocked(c), c).toBe(true)
    }
    // Closing the What's new page must work whoever is at the computer, locked or not.
    expect(needFor('guide2:whatsNew:seen')).toBe('open')
    expect(blockedWhenLocked('guide2:whatsNew:seen')).toBe(false)
  })
})
