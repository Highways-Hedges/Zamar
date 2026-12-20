// Language files kept in the library folder (languages/<code>.json), so a
// church's translation travels with its backups.

import fs from 'node:fs'
import path from 'node:path'
import { checkLanguageFile, type LanguageCheck, type LanguageInfo, type LanguagePack } from '../shared/languages'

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

  /** Check a file a volunteer translated and keep a clean copy. Throws 'not-language' when it is not one. */
  add(text: string): LanguageCheck {
    const check = checkLanguageFile(text)
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(this.file(check.pack.code), JSON.stringify({ zamarLanguage: 1, ...check.pack }, null, 2))
    return check
  }

  remove(code: string): void {
    fs.rmSync(this.file(code), { force: true })
  }
}
