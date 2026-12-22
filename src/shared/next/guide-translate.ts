// Editing a translation inside Zamar. A reviewer sees each English phrase beside
// the translation and fixes it; Zamar keeps a list of what that person changed
// so the fixes (a) survive downloading a newer copy of the language and (b) can
// be saved as one small file to send back for everyone.
//
// Nothing here touches the computer: src/main/languages.ts reads and writes the
// files, scripts/languages-apply.ts adds a sent-back file to languages/.

import { WORDS, type Word } from '../words'

export type TextMode = 'pro' | 'simple'
export const TEXT_MODES: TextMode[] = ['pro', 'simple']
type Words = Record<string, Partial<Word>>

const ENGLISH = WORDS as Record<string, Word>
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
const CODE = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/

/** What one person changed in one language on this computer. */
export interface LanguageChanges {
  code: string
  name: string
  /** The new text for each changed phrase. '' means "show English here". */
  changes: Words
  /** What each changed phrase said before its first change ('' when it was still English). */
  was: Words
}

export function noChanges(code: string, name: string): LanguageChanges {
  return { code, name, changes: {}, was: {} }
}

export type TextProblem = 'unknown' | 'holes' | 'long'

/** Why a translated text cannot be kept, or null when it can. The same rules as a language file read from disk. */
export function textProblem(key: string, mode: TextMode, text: string): TextProblem | null {
  if (!Object.hasOwn(ENGLISH, key)) return 'unknown'
  if (!text) return null
  const en = ENGLISH[key][mode]
  if (holes(text) !== holes(en)) return 'holes'
  if (text.length > Math.max(400, en.length * 4)) return 'long'
  return null
}

/** The {names} an English phrase has, for telling the reviewer which ones must stay. */
export function holesOf(key: string, mode: TextMode): string[] {
  return ENGLISH[key]?.[mode].match(/\{\w+\}/g) ?? []
}

const set = (all: Words, key: string, mode: TextMode, text: string | undefined): Words => {
  const entry = { ...all[key] }
  if (text === undefined || text === '') delete entry[mode]
  else entry[mode] = text
  const out = { ...all }
  if (entry.pro === undefined && entry.simple === undefined) delete out[key]
  else out[key] = entry
  return out
}
/** Like `set`, but keeps '' (it means something in the lists of changes). */
const note = (all: Words, key: string, mode: TextMode, text: string | undefined): Words => {
  const entry = { ...all[key] }
  if (text === undefined) delete entry[mode]
  else entry[mode] = text
  const out = { ...all }
  if (entry.pro === undefined && entry.simple === undefined) delete out[key]
  else out[key] = entry
  return out
}

export interface EditResult {
  words: Words
  changes: LanguageChanges
  problem: TextProblem | null
}

/**
 * Change one text. Blank, or exactly the English text, means "not translated":
 * Zamar shows English there. Changing a text back to what it was forgets the change.
 */
export function editText(words: Words, ch: LanguageChanges, key: string, mode: TextMode, typed: string): EditResult {
  let text = typed.trim() ? typed : ''
  if (Object.hasOwn(ENGLISH, key) && text === ENGLISH[key][mode]) text = ''
  const problem = textProblem(key, mode, text)
  if (problem) return { words, changes: ch, problem }
  const now = words[key]?.[mode] ?? ''
  if (text === now) return { words, changes: ch, problem: null }
  const changed = ch.changes[key]?.[mode] !== undefined
  const was = changed ? (ch.was[key]?.[mode] ?? '') : now
  const back = text === was
  return {
    words: set(words, key, mode, text),
    changes: {
      ...ch,
      changes: note(ch.changes, key, mode, back ? undefined : text),
      was: note(ch.was, key, mode, back ? undefined : was)
    },
    problem: null
  }
}

/** Undo this person's change to one text. */
export function putBack(words: Words, ch: LanguageChanges, key: string, mode: TextMode): EditResult {
  if (ch.changes[key]?.[mode] === undefined) return { words, changes: ch, problem: null }
  return editText(words, ch, key, mode, ch.was[key]?.[mode] ?? '')
}

/**
 * A newer copy of the language arrived (downloaded or added again): put this
 * person's changes back on top. A change the new copy already has is done with
 * and forgotten; a change that no longer fits (the English gained a {name}) is dropped.
 */
export function reapply(words: Words, ch: LanguageChanges): { words: Words; changes: LanguageChanges } {
  let out = words
  let changes: Words = {}
  let was: Words = {}
  for (const [key, entry] of Object.entries(ch.changes)) {
    for (const mode of TEXT_MODES) {
      const text = entry[mode]
      if (text === undefined || textProblem(key, mode, text)) continue
      const base = words[key]?.[mode] ?? ''
      if (base === text) continue
      out = set(out, key, mode, text)
      changes = note(changes, key, mode, text)
      was = note(was, key, mode, base)
    }
  }
  return { words: out, changes: { ...ch, changes, was } }
}

/** How many texts were changed. */
export function countChanges(ch: LanguageChanges): number {
  return Object.values(ch.changes).reduce((n, e) => n + TEXT_MODES.filter((m) => e[m] !== undefined).length, 0)
}

/** Texts translated, out of all there are (each phrase has a Pro and a Simple text). */
export function progress(words: Words): { done: number; total: number } {
  let done = 0
  for (const [key, en] of Object.entries(ENGLISH)) for (const mode of TEXT_MODES) if (words[key]?.[mode] && words[key]![mode] !== en[mode]) done++
  return { done, total: Object.keys(ENGLISH).length * 2 }
}

// ---------------------------------------------------------------- the list a reviewer works through

export interface Row {
  key: string
  en: Word
  tr: Word
  /** English uses the same text for Pro and Simple, so one box fills both. */
  oneText: boolean
  mine: { pro: boolean; simple: boolean }
}

export type RowFilter = 'all' | 'todo' | 'mine'

export function rows(words: Words, ch: LanguageChanges, opts: { q?: string; show?: RowFilter } = {}): Row[] {
  const q = (opts.q ?? '').trim().toLocaleLowerCase()
  const show = opts.show ?? 'all'
  const out: Row[] = []
  for (const [key, en] of Object.entries(ENGLISH)) {
    const tr = { pro: words[key]?.pro ?? '', simple: words[key]?.simple ?? '' }
    const mine = { pro: ch.changes[key]?.pro !== undefined, simple: ch.changes[key]?.simple !== undefined }
    if (show === 'todo' && tr.pro && tr.simple) continue
    if (show === 'mine' && !mine.pro && !mine.simple) continue
    if (q && ![key, en.pro, en.simple, tr.pro, tr.simple].some((s) => s.toLocaleLowerCase().includes(q))) continue
    out.push({ key, en, tr, oneText: en.pro === en.simple, mine })
  }
  return out
}

// ---------------------------------------------------------------- starting a new language

export type NewLanguageProblem = 'code' | 'name'

export function newLanguageProblem(code: string, name: string): NewLanguageProblem | null {
  if (!CODE.test(code.trim()) || code.trim().toLowerCase() === 'xx') return 'code'
  if (!name.trim()) return 'name'
  return null
}

/** A language file with nothing translated yet. */
export function emptyLanguageFile(code: string, name: string): string {
  return JSON.stringify({ zamarLanguage: 1, code: code.trim(), name: name.trim().slice(0, 60), words: {} }, null, 2)
}

// ---------------------------------------------------------------- the small file to send back

/** Where a reviewer sends the file. */
export const SEND_PAGE = 'https://github.com/Highways-Hedges/Zamar/issues/new?title=Translation+fixes'

/** The file a reviewer sends back: only what they changed. */
export function changesFile(ch: LanguageChanges, zamarVersion: string): string {
  return JSON.stringify(
    {
      zamarLanguageChanges: 1,
      code: ch.code,
      name: ch.name,
      zamar: zamarVersion,
      help: [
        'Fixes to a Zamar translation, made inside Zamar (Settings, "Check or fix a translation").',
        'Send this file to the Zamar project so everyone gets the fixes: ' + SEND_PAGE,
        'An empty text means: show English here.'
      ],
      words: ch.changes
    },
    null,
    2
  )
}

export interface SentChanges {
  code: string
  name: string
  words: Words
}

/** Read a sent-back file. Throws 'not-changes' when it is not one. */
export function readChangesFile(text: string): SentChanges {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('not-changes')
  }
  const r = raw as { zamarLanguageChanges?: unknown; code?: unknown; name?: unknown; words?: unknown }
  if (!r || typeof r !== 'object' || r.zamarLanguageChanges !== 1 || !r.words || typeof r.words !== 'object' || Array.isArray(r.words)) throw new Error('not-changes')
  const code = typeof r.code === 'string' ? r.code.trim() : ''
  if (!CODE.test(code)) throw new Error('not-changes')
  const words: Words = {}
  for (const [key, value] of Object.entries(r.words as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const entry: Partial<Word> = {}
    for (const mode of TEXT_MODES) {
      const t = (value as Record<string, unknown>)[mode]
      if (typeof t === 'string') entry[mode] = t
    }
    if (entry.pro !== undefined || entry.simple !== undefined) words[key] = entry
  }
  return { code, name: typeof r.name === 'string' ? r.name.trim().slice(0, 60) : '', words }
}

export interface MergeResult {
  /** The language file with the changes in it. */
  text: string
  applied: number
  /** "key (pro): reason" for each text that was left out. */
  skipped: string[]
}

/**
 * Add a sent-back file to a language file from languages/. Texts that would
 * break a screen are left out and listed. Throws 'wrong-language' when the two
 * files are for different languages.
 */
export function mergeChanges(languageFile: string, sent: SentChanges): MergeResult {
  const file = JSON.parse(languageFile.replace(/^\uFEFF/, '')) as { code?: string; words?: Words }
  if (String(file.code ?? '').toLowerCase() !== sent.code.toLowerCase()) throw new Error('wrong-language')
  let words: Words = file.words ?? {}
  let applied = 0
  const skipped: string[] = []
  for (const [key, entry] of Object.entries(sent.words)) {
    for (const mode of TEXT_MODES) {
      const text = entry[mode]
      if (text === undefined) continue
      const problem = textProblem(key, mode, text)
      if (problem) {
        skipped.push(`${key} (${mode}): ${problem === 'unknown' ? 'Zamar no longer has this phrase' : problem === 'holes' ? 'the {curly bracket} names must stay the same' : 'far too long'}`)
        continue
      }
      if ((words[key]?.[mode] ?? '') === text) continue
      words = set(words, key, mode, text)
      applied++
    }
  }
  return { text: JSON.stringify({ ...file, words }, null, 2) + '\n', applied, skipped }
}
