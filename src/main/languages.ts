// Language files kept in the library folder (languages/<code>.json), so a
// church's translation travels with its backups.

import fs from 'node:fs'
import path from 'node:path'
import { checkLanguageFile, LANGUAGES_URL, readLanguageList, validLanguageCode, type LanguageCheck, type LanguageInfo, type LanguagePack, type OnlineLanguage } from '../shared/languages'
import { editText, emptyLanguageFile, newLanguageProblem, noChanges, putBack, reapply, type EditResult, type LanguageChanges, type TextMode, type TextProblem } from '../shared/next/guide-translate'

type Fetch = (url: string) => Promise<Response>
const MAX_FILE = 5_000_000

async function getText(fetch: Fetch, url: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new Error('offline')
  }
  if (!res.ok) throw new Error(res.status === 404 ? 'not-found' : 'offline')
  const text = await res.text()
  if (text.length > MAX_FILE) throw new Error('not-language')
  return text
}

/** The languages Zamar's collection offers for download. */
export async function onlineLanguages(fetch: Fetch, base = LANGUAGES_URL): Promise<OnlineLanguage[]> {
  return readLanguageList(await getText(fetch, `${base}index.json`))
}

export class LanguageStore {
  constructor(private dir: string) {}

  private file(code: string): string {
    return path.join(this.dir, `${code.toLowerCase().replace(/[^a-z0-9-]/g, '')}.json`)
  }

  list(): LanguageInfo[] {
    let names: string[] = []
    try {
      names = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const out: LanguageInfo[] = []
    for (const f of names) {
      try {
        out.push(checkLanguageFile(fs.readFileSync(path.join(this.dir, f), 'utf8')).info)
      } catch {
        // not a language file: leave it alone
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  load(code: string): LanguagePack | null {
    if (!code) return null
    try {
      return checkLanguageFile(fs.readFileSync(this.file(code), 'utf8')).pack
    } catch {
      return null
    }
  }

  /**
   * Check a file a volunteer translated and keep a clean copy. Throws 'not-language' when it is not one.
   * Fixes made on this computer (the translation editor) are put back on top, so a newer copy never loses them.
   */
  add(text: string): LanguageCheck {
    const check = checkLanguageFile(text)
    const mine = this.changes(check.pack.code)
    if (!Object.keys(mine.changes).length) {
      this.write(check.pack)
      return check
    }
    const again = reapply(check.pack.words, mine)
    this.write({ ...check.pack, words: again.words })
    this.writeChanges(again.changes)
    // Count again with the fixes in.
    return { ...check, ...this.reread(check.pack.code) }
  }

  private write(pack: LanguagePack): void {
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(this.file(pack.code), JSON.stringify({ zamarLanguage: 1, ...pack }, null, 2))
  }

  private reread(code: string): Pick<LanguageCheck, 'pack' | 'info'> {
    const c = checkLanguageFile(fs.readFileSync(this.file(code), 'utf8'))
    return { pack: c.pack, info: c.info }
  }

  // ---- the translation editor (src/shared/next/guide-translate.ts)

  /** Kept beside the languages, in a folder of its own so it is never mistaken for a language. */
  private changesFile(code: string): string {
    return path.join(this.dir, 'changes', path.basename(this.file(code)))
  }

  /** What was changed in this language on this computer. */
  changes(code: string): LanguageChanges {
    const pack = this.load(code)
    const empty = noChanges(pack?.code ?? code, pack?.name ?? '')
    try {
      const raw = JSON.parse(fs.readFileSync(this.changesFile(code), 'utf8')) as Partial<LanguageChanges>
      if (!raw || typeof raw.changes !== 'object' || !raw.changes) return empty
      return { ...empty, changes: raw.changes, was: raw.was && typeof raw.was === 'object' ? raw.was : {} }
    } catch {
      return empty
    }
  }

  private writeChanges(ch: LanguageChanges): void {
    const file = this.changesFile(ch.code)
    if (!Object.keys(ch.changes).length) return fs.rmSync(file, { force: true })
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(ch, null, 2))
  }

  /** Start a language with nothing translated. Returns why not, or null when it was made. */
  create(code: string, name: string): 'code' | 'name' | 'exists' | null {
    const problem = newLanguageProblem(code, name)
    if (problem) return problem
    if (fs.existsSync(this.file(code.trim()))) return 'exists'
    this.write(checkLanguageFile(emptyLanguageFile(code, name)).pack)
    return null
  }

  /** Change one text of a language (or put it back), and remember that it was changed here. */
  edit(code: string, key: string, mode: TextMode, text: string | null): { problem: TextProblem | 'missing' | null; pack: LanguagePack | null; changes: LanguageChanges | null } {
    const pack = this.load(code)
    if (!pack) return { problem: 'missing', pack: null, changes: null }
    const ch = this.changes(code)
    const r: EditResult = text === null ? putBack(pack.words, ch, key, mode) : editText(pack.words, ch, key, mode, text)
    if (r.problem) return { problem: r.problem, pack, changes: ch }
    if (r.words !== pack.words) {
      this.write({ ...pack, words: r.words })
      this.writeChanges(r.changes)
    }
    return { problem: null, pack: { ...pack, words: r.words }, changes: r.changes }
  }

  /** Download a language from the collection and add it. The file is checked exactly like one picked by hand. */
  async download(fetch: Fetch, code: string, base = LANGUAGES_URL): Promise<LanguageCheck> {
    if (!validLanguageCode(code)) throw new Error('not-language')
    const text = await getText(fetch, `${base}${code.toLowerCase()}.json`)
    // Nothing is saved unless the file is the language that was asked for.
    if (checkLanguageFile(text).pack.code.toLowerCase() !== code.toLowerCase()) throw new Error('not-language')
    return this.add(text)
  }

  remove(code: string): void {
    fs.rmSync(this.file(code), { force: true })
    fs.rmSync(this.changesFile(code), { force: true })
  }
}
