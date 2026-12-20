import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate, SCHEMA_VERSION } from '../src/main/migrations'
import { duplicateKey, getSong, restoreVersion, saveSong, searchSongs, songHistory } from '../src/main/songs'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { pruneBackups } from '../src/main/library'
import { parseOsis } from '../src/main/importers/bibles'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-test-'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

describe('songs', () => {
  it('saves, searches by title and by lyric line', () => {
    const d = db()
    saveSong(d, { ...base, title: 'Amazing Grace', lyrics: '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me' })
    saveSong(d, { ...base, title: 'It Is Well', lyrics: '[Verse 1]\nWhen peace like a river attendeth my way' })
    expect(searchSongs(d, '').map((s) => s.title)).toEqual(['Amazing Grace', 'It Is Well'])
    expect(searchSongs(d, 'grace')[0].title).toBe('Amazing Grace')
    const hit = searchSongs(d, 'wretch')
    expect(hit[0].title).toBe('Amazing Grace')
    expect(hit[0].match).toBe('That saved a wretch like me')
    expect(searchSongs(d, 'rive')[0].title).toBe('It Is Well')
    expect(searchSongs(d, 'atténdeth')[0].title).toBe('It Is Well')
  })
  it('keeps history and restores it', () => {
    const d = db()
    const s = saveSong(d, { ...base, title: 'Song', lyrics: 'one' })
    saveSong(d, { ...s, lyrics: 'two' })
    expect(getSong(d, s.id)!.lyrics).toBe('two')
    const h = songHistory(d, s.id)
    expect(h[0].lyrics).toBe('one')
    restoreVersion(d, h[0].id)
    expect(getSong(d, s.id)!.lyrics).toBe('one')
  })
  it('spots duplicates regardless of punctuation and case', () => {
    expect(duplicateKey('Amazing Grace!', '[Verse 1]\nAmazing grace, how sweet')).toBe(duplicateKey('amazing grace', 'Amazing Grace how sweet'))
  })
  it('migrations are idempotent', () => {
    const d = db()
    expect(migrate(d)).toBe(SCHEMA_VERSION)
  })
})

describe('bibles', () => {
  it('writes a Bible file and looks up references and words', () => {
    const dir = tmp()
    const data = parseOsis(fs.readFileSync(path.join(__dirname, 'fixtures', 'osis.xml'), 'utf8'))
    writeBibleFile(path.join(dir, 'tst.zbible'), data)
    const store = new BibleStore(dir, path.join(dir, 'none'))
    expect(store.list().map((b) => b.id)).toEqual(['tst'])
    const r = store.query('tst', 'jn316-17')
    expect(r.kind).toBe('passage')
    if (r.kind === 'passage') {
      expect(r.label).toBe('John 3:16–17')
      expect(r.verses.map((v) => v.verse)).toEqual([16, 17])
    }
    const s = store.query('tst', 'loved world')
    expect(s.kind).toBe('search')
    if (s.kind === 'search') expect(s.hits[0].label).toBe('John 3:16')
    expect(store.query('tst', 'John 3').kind).toBe('passage')
    store.closeAll()
  })
})

describe('backups', () => {
  it('keeps 14 days and 8 Sundays', () => {
    const dir = tmp()
    const now = new Date(2026, 11, 19)
    for (let i = 0; i < 120; i++) {
      const d = new Date(2026, 11, 19 - i)
      const p = (n: number) => String(n).padStart(2, '0')
      fs.writeFileSync(path.join(dir, `zamar-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.db`), '')
    }
    pruneBackups(dir, now)
    const left = fs.readdirSync(dir)
    // 14 recent days, plus Sundays outside them up to 8 Sundays in total
    expect(left.length).toBe(14 + 8 - 2)
  })
})
