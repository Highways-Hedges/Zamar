// Prepares the public-domain Bibles that ship inside Zamar.
// Runs in GitHub Actions (which can reach ebible.org); the files land in
// resources/bibles and electron-builder copies them into the installer.
//
//   npx tsx scripts/build-bibles.ts            download and build
//   BIBLE_ZIP_DIR=/path npx tsx scripts/...    use zips already downloaded

import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { parseBibleFiles } from '../src/main/importers/bibles'
import { bibleStats, writeBibleFile } from '../src/main/bible-file'

const BIBLES = [
  {
    id: 'kjv',
    zip: 'eng-kjv2006_usfm.zip',
    meta: { name: 'King James Version', abbreviation: 'KJV', language: 'en', copyright: 'Public domain', source: 'ebible.org' }
  },
  {
    id: 'web',
    zip: 'eng-web_usfm.zip',
    meta: { name: 'World English Bible', abbreviation: 'WEB', language: 'en', copyright: 'Public domain', source: 'ebible.org' }
  }
]

const outDir = path.resolve(__dirname, '..', 'resources', 'bibles')
const cacheDir = process.env.BIBLE_ZIP_DIR ?? path.resolve(__dirname, '..', '.cache', 'bibles')

async function getZip(name: string): Promise<Uint8Array> {
  const file = path.join(cacheDir, name)
  if (!fs.existsSync(file)) {
    fs.mkdirSync(cacheDir, { recursive: true })
    const url = `https://ebible.org/Scriptures/${name}`
    console.log(`Downloading ${url}`)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Download failed: ${url} ${res.status}`)
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
  }
  return new Uint8Array(fs.readFileSync(file))
}

/** Print a few well-known verses and fail if any verse still holds USFM markup. */
function check(file: string): void {
  const db = new DatabaseSync(file, { readOnly: true })
  const get = db.prepare('SELECT text FROM verses WHERE book = ? AND chapter = ? AND verse = ?')
  for (const [book, c, v] of [['GEN', 1, 1], ['PSA', 23, 1], ['JHN', 3, 16], ['REV', 22, 21]] as const) {
    console.log(`  ${book} ${c}:${v}  ${(get.get(book, c, v) as { text: string } | undefined)?.text}`)
  }
  const bad = db.prepare(`SELECT book, chapter, verse, text FROM verses WHERE text LIKE '%\\%' OR text LIKE '%|%' OR text LIKE '%strong=%' LIMIT 5`).all()
  db.close()
  if (bad.length) throw new Error('Verses still contain markup: ' + JSON.stringify(bad))
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true })
  for (const b of BIBLES) {
    const data = parseBibleFiles([{ name: b.zip, data: await getZip(b.zip) }])
    data.meta = { ...data.meta, ...b.meta }
    const stats = bibleStats(data)
    console.log(`${b.meta.name}: ${stats.books} books, ${stats.verses} verses`)
    if (stats.books !== 66 || stats.verses < 31000) throw new Error(`${b.meta.name} looks incomplete`)
    const file = path.join(outDir, `${b.id}.zbible`)
    writeBibleFile(file, data)
    check(file)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
