// Which words each translation in languages/ still lacks.
//
//   npx tsx scripts/languages-missing.ts           list what is missing in every language
//   npx tsx scripts/languages-missing.ts es        only Spanish, with every missing key
//   npx tsx scripts/languages-missing.ts --index   also bring the done/total numbers in languages/index.json up to date
//
// New words are added to Zamar all the time; until a translator adds them,
// Zamar shows them in English. This lists them so translators know where to start.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { WORDS, type Word } from '../src/shared/words'
import { checkLanguageFile } from '../src/shared/languages'

const ENGLISH = WORDS as Record<string, Word>
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')

export interface Missing {
  /** Keys with no translation at all (neither pro nor simple). */
  keys: string[]
  /** "key (pro)" or "key (simple)": one of the two is missing, unchanged English, or has the wrong {names}. */
  texts: string[]
  /** Keys in the file that Zamar no longer has. */
  unknown: string[]
}

/** What a language's words lack compared with Zamar's English words. */
export function missingKeys(words: Record<string, Partial<Word> | undefined>): Missing {
  const out: Missing = { keys: [], texts: [], unknown: Object.keys(words).filter((k) => !Object.hasOwn(ENGLISH, k)) }
  for (const [key, en] of Object.entries(ENGLISH)) {
    const w = words[key]
    // Both texts still exactly the English ones: nobody has translated this word yet.
    // (A word that reads the same in both languages, like "Logo" or "PIN", counts once either text was touched.)
    const untouched = !!w && w.pro === en.pro && w.simple === en.simple && en.pro !== en.simple
    const ok = (mode: 'pro' | 'simple') => {
      const text = w?.[mode]
      return !untouched && typeof text === 'string' && !!text.trim() && holes(text) === holes(en[mode])
    }
    const pro = ok('pro')
    const simple = ok('simple')
    if (!pro && !simple) out.keys.push(key)
    else {
      if (!pro) out.texts.push(`${key} (pro)`)
      if (!simple) out.texts.push(`${key} (simple)`)
    }
  }
  return out
}

function main(): void {
  const dir = path.join(__dirname, '..', 'languages')
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const updateIndex = process.argv.includes('--index')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')
  const counts = new Map<string, { done: number; total: number }>()
  for (const f of files.sort()) {
    const code = path.basename(f, '.json')
    const text = fs.readFileSync(path.join(dir, f), 'utf8')
    const raw = JSON.parse(text) as { words?: Record<string, Partial<Word>> }
    const check = checkLanguageFile(text)
    counts.set(code, { done: check.info.done, total: check.info.total })
    const m = missingKeys(raw.words ?? {})
    console.log(`${code} (${check.info.name}): ${check.info.done} of ${check.info.total} texts. Missing words: ${m.keys.length}, half-done: ${m.texts.length}, no longer used: ${m.unknown.length}, refused: ${check.problems.length}`)
    if (only.includes(code)) {
      for (const k of m.keys) console.log(`  missing  ${k}`)
      for (const k of m.texts) console.log(`  half     ${k}`)
      for (const k of m.unknown) console.log(`  unused   ${k}`)
      for (const p of check.problems) console.log(`  refused  ${p}`)
    }
  }
  if (updateIndex) {
    const indexFile = path.join(dir, 'index.json')
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8')) as { languages: { code: string; done: number; total: number }[] }
    for (const l of index.languages) Object.assign(l, counts.get(l.code) ?? {})
    fs.writeFileSync(indexFile, JSON.stringify(index, null, 2) + '\n')
    console.log('languages/index.json updated.')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
