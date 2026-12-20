// Translations. A language file is plain JSON that a volunteer fills in:
// every key of WORDS with a "pro" and a "simple" text. Missing or broken
// entries fall back to English, so a half-finished translation is still usable.

import { WORDS, type Word } from './words'

export interface LanguagePack {
  /** Short code such as "es" or "pt-BR". */
  code: string
  /** The language's own name, e.g. "Español". */
  name: string
  words: Record<string, Partial<Word>>
}

export interface LanguageInfo {
  code: string
  name: string
  /** Texts translated, out of total (each word has a pro and a simple text). */
  done: number
  total: number
}

export interface LanguageCheck {
  pack: LanguagePack
  info: LanguageInfo
  /** Keys that were dropped, with the reason. */
  problems: string[]
}

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
const ENGLISH = WORDS as Record<string, Word>

/** Languages written right to left. */
export function isRightToLeft(code: string): boolean {
  return /^(ar|he|fa|ur|ps|sd|yi|dv|ckb)\b/i.test(code)
}

/** The file a translator starts from: every word in English, ready to overwrite. */
export function blankLanguageFile(): string {
  return JSON.stringify(
    {
      zamarLanguage: 1,
      code: 'xx',
      name: 'Name of the language, written in that language',
      help: [
        'Translate the text after "pro" and "simple" for every entry. "simple" must use plain, everyday words.',
        'Keep anything in {curly brackets} exactly as it is: Zamar puts a number or a name there.',
        'Keep \\n where it appears: it starts a new paragraph.',
        'You do not have to finish: anything left in English, or deleted, is shown in English.'
      ],
      words: ENGLISH
    },
    null,
    2
  )
}

/** Read a language file. Throws when it is not one; drops single entries that would break a screen. */
export function checkLanguageFile(text: string): LanguageCheck {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('not-language')
  }
  const r = raw as { zamarLanguage?: unknown; code?: unknown; name?: unknown; words?: unknown }
  if (!r || typeof r !== 'object' || r.zamarLanguage !== 1 || !r.words || typeof r.words !== 'object') throw new Error('not-language')
  const code = typeof r.code === 'string' ? r.code.trim() : ''
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 60) : ''
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(code) || !name || code.toLowerCase() === 'xx') throw new Error('not-language')

  const words: Record<string, Partial<Word>> = {}
  const problems: string[] = []
  let done = 0
  for (const [key, value] of Object.entries(r.words as Record<string, unknown>)) {
    const en = ENGLISH[key]
    if (!en || !Object.hasOwn(ENGLISH, key)) continue
    if (!value || typeof value !== 'object') continue
    const entry: Partial<Word> = {}
    for (const mode of ['pro', 'simple'] as const) {
      const text = (value as Record<string, unknown>)[mode]
      if (typeof text !== 'string' || !text.trim()) continue
      // Still the English text: not translated yet (unless English is the same in every language, like "OK").
      if (text === en[mode]) continue
      if (holes(text) !== holes(en[mode])) {
        problems.push(`${key} (${mode}): the {curly bracket} names must stay the same`)
        continue
      }
      if (text.length > Math.max(400, en[mode].length * 4)) {
        problems.push(`${key} (${mode}): far too long`)
        continue
      }
      entry[mode] = text
      done++
    }
    if (entry.pro || entry.simple) words[key] = entry
  }
  return { pack: { code, name, words }, info: { code, name, done, total: Object.keys(ENGLISH).length * 2 }, problems }
}

/** The language in use, handed to a window before it draws. */
export interface LanguageCurrent {
  code: string
  name: string
  words: Record<string, Partial<Word>>
}

/** A language offered for download from Zamar's own collection. */
export interface OnlineLanguage {
  code: string
  name: string
  /** Texts translated, out of total, as the collection's list says. */
  done: number
  total: number
}

/** Where finished translations are shared: the languages folder of the Zamar project. */
export const LANGUAGES_URL = 'https://raw.githubusercontent.com/Highways-Hedges/Zamar/main/languages/'

const CODE = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/

/** Read the collection's list (languages/index.json). Entries that are not well formed are left out. */
export function readLanguageList(text: string): OnlineLanguage[] {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return []
  }
  const list = (raw as { languages?: unknown })?.languages
  if (!Array.isArray(list)) return []
  const out: OnlineLanguage[] = []
  for (const l of list as Record<string, unknown>[]) {
    if (!l || typeof l.code !== 'string' || !CODE.test(l.code) || typeof l.name !== 'string' || !l.name.trim()) continue
    out.push({ code: l.code, name: l.name.trim().slice(0, 60), done: Number(l.done) || 0, total: Number(l.total) || 0 })
  }
  return out.slice(0, 300)
}

export function validLanguageCode(code: unknown): code is string {
  return typeof code === 'string' && CODE.test(code)
}

export type LanguageAdded = { ok: true; info: LanguageInfo; problems: number } | { ok: false }

export interface LanguageApi {
  /** null for English. */
  current: LanguageCurrent | null
  list(): Promise<LanguageInfo[]>
  /** '' for English. The window reloads in the new language. */
  choose(code: string): Promise<void>
  /** Pick a translated file. null when the person cancelled. */
  add(): Promise<LanguageAdded | null>
  saveBlank(): Promise<boolean>
  /** Languages that can be downloaded. Throws 'offline' with no internet. */
  online(): Promise<OnlineLanguage[]>
  /** Download one and add it. */
  download(code: string): Promise<LanguageAdded>
  remove(code: string): Promise<void>
}

/** How the Zamar window itself is coloured. */
export type Look = 'dark' | 'contrast'

export interface LookApi {
  get(): Promise<Look>
  set(look: Look): Promise<Look>
}
