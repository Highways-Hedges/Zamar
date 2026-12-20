// Language files kept in the library folder (languages/<code>.json), so a
// church's translation travels with its backups.

import fs from 'node:fs'
import path from 'node:path'
import { checkLanguageFile, LANGUAGES_URL, readLanguageList, validLanguageCode, type LanguageCheck, type LanguageInfo, type LanguagePack, type OnlineLanguage } from '../shared/languages'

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

  /** Check a file a volunteer translated and keep a clean copy. Throws 'not-language' when it is not one. */
  add(text: string): LanguageCheck {
    const check = checkLanguageFile(text)
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(this.file(check.pack.code), JSON.stringify({ zamarLanguage: 1, ...check.pack }, null, 2))
    return check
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
  }
}
