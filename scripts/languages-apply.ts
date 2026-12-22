// Add a reviewer's fixes to a translation in languages/.
//
//   npx tsx scripts/languages-apply.ts path/to/zamar-es-fixes.json
//
// The file comes from Zamar itself: Settings, "Check or fix a translation",
// "Save my fixes to a file". It holds only the texts that person changed.
// Texts that would break a screen (a missing {name}, far too long) are left
// out and listed. Afterwards run `npx tsx scripts/languages-missing.ts --index`
// to bring the done/total numbers in languages/index.json up to date.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { mergeChanges, readChangesFile } from '../src/shared/next/guide-translate'

export function applyFixes(fixesPath: string, dir: string): { file: string; applied: number; skipped: string[] } {
  const sent = readChangesFile(fs.readFileSync(fixesPath, 'utf8'))
  const file = path.join(dir, `${sent.code.toLowerCase()}.json`)
  if (!fs.existsSync(file)) throw new Error(`languages/ has no ${sent.code.toLowerCase()}.json yet. For a new language, add the whole language file instead (see languages/README.md).`)
  const merged = mergeChanges(fs.readFileSync(file, 'utf8'), sent)
  if (merged.applied) fs.writeFileSync(file, merged.text)
  return { file, applied: merged.applied, skipped: merged.skipped }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixes = process.argv[2]
  if (!fixes) {
    console.error('Usage: npx tsx scripts/languages-apply.ts path/to/zamar-<code>-fixes.json')
    process.exit(1)
  }
  try {
    const r = applyFixes(fixes, path.join(__dirname, '..', 'languages'))
    console.log(`${path.basename(r.file)}: ${r.applied} text${r.applied === 1 ? '' : 's'} changed.`)
    for (const s of r.skipped) console.log(`  left out: ${s}`)
    if (r.applied) console.log('Now run: npx tsx scripts/languages-missing.ts --index')
  } catch (e) {
    console.error(e instanceof Error && e.message === 'not-changes' ? 'That is not a fixes file saved by Zamar.' : String(e instanceof Error ? e.message : e))
    process.exit(1)
  }
}
