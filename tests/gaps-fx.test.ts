// An item's own word effects travel: through the shared folder, and inside a saved service file.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong } from '../src/main/songs'
import { savePresentation } from '../src/main/presentations'
import { addServiceItem, createService, listServices, serviceItems } from '../src/main/services'
import { ShareEngine } from '../src/main/v2/sync-engine'
import { SHARE_DIR, validateRecord } from '../src/shared/v2/sync'
import { libraryFx, setLibraryFx, setListFx } from '../src/main/next/edit-fx'
import { openServiceFile, saveServiceFile } from '../src/main/safety/servicefile'
import { BibleStore } from '../src/main/bibles'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-gaps-fx-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

function computer(folder: string, id: string) {
  const root = tmp()
  const db = new DatabaseSync(path.join(root, 'zamar.db'))
  migrate(db)
  const mediaDir = path.join(root, 'media')
  fs.mkdirSync(mediaDir)
  const engine = new ShareEngine({ lib: { db, mediaDir }, folder, computerId: id, computerName: id, bibles: { has: () => true, fallback: () => 'web' } })
  return { db, mediaDir, engine }
}
const songId = (db: DatabaseSync, title: string) => (db.prepare('SELECT id FROM songs WHERE title = ?').get(title) as { id: number }).id

describe('own effects through the shared folder', () => {
  it("carries a song's own effect, a later change to it, and taking it away", async () => {
    const folder = tmp()
    const office = computer(folder, 'office')
    const church = computer(folder, 'church')
    const song = saveSong(office.db, { ...base, title: 'Joy', lyrics: '[Verse 1]\nJoy to the world\n\n[Chorus]\nLet earth receive' })
    office.db.prepare("UPDATE songs SET updated_at = '2026-01-01 10:00:00' WHERE id = ?").run(song.id)
    setLibraryFx(office.db, 'song', song.id, { all: { id: 'fade' }, slides: { C: { id: 'typewriter' } } })
    await office.engine.round()
    await church.engine.round()
    const there = songId(church.db, 'Joy')
    expect(libraryFx(church.db, 'song', there)).toEqual({ all: { id: 'fade' }, slides: { C: { id: 'typewriter' } } })

    // Changing only the effect (not the words) on the church computer comes back to the office.
    setLibraryFx(church.db, 'song', there, { all: { id: 'none' } })
    await church.engine.round()
    await office.engine.round()
    expect(libraryFx(office.db, 'song', song.id)).toEqual({ all: { id: 'none' } })

    // Taking it away is shared too.
    setLibraryFx(office.db, 'song', song.id, null)
    await office.engine.round()
    await church.engine.round()
    expect(libraryFx(church.db, 'song', there)).toBeNull()
  })

  it('saving the same choice again is not a change', () => {
    const c = computer(tmp(), 'a')
    const song = saveSong(c.db, { ...base, title: 'Song', lyrics: 'words' })
    setLibraryFx(c.db, 'song', song.id, { all: { id: 'fade' } })
    c.db.prepare("UPDATE songs SET updated_at = '2026-01-01 10:00:00' WHERE id = ?").run(song.id)
    setLibraryFx(c.db, 'song', song.id, { all: { id: 'fade' } })
    expect((c.db.prepare('SELECT updated_at FROM songs WHERE id = ?').get(song.id) as { updated_at: string }).updated_at).toBe('2026-01-01 10:00:00')
  })

  it("leaves this computer's choice alone when the record comes from an older Zamar", async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    const song = saveSong(a.db, { ...base, title: 'Old', lyrics: 'words' })
    await a.engine.round()
    await b.engine.round()
    const there = songId(b.db, 'Old')
    setLibraryFx(b.db, 'song', there, { all: { id: 'fade' } })
    b.db.prepare("UPDATE songs SET updated_at = '2026-01-01 10:00:00' WHERE id = ?").run(there)
    // An older Zamar writes the record without "fx".
    const uuid = (a.db.prepare('SELECT uuid FROM songs WHERE id = ?').get(song.id) as { uuid: string }).uuid
    const file = path.join(folder, SHARE_DIR, 'songs', `${uuid}.json`)
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'))
    delete rec.fx
    fs.writeFileSync(file, JSON.stringify({ ...rec, lyrics: 'new words', updatedAt: '2031-01-01 00:00:00', by: 'old' }))
    await b.engine.round()
    expect((b.db.prepare('SELECT lyrics FROM songs WHERE id = ?').get(there) as { lyrics: string }).lyrics).toBe('new words')
    expect(libraryFx(b.db, 'song', there)).toEqual({ all: { id: 'fade' } })
  })

  it('carries the own effects of typed words, a Bible passage and a slide show in a list', async () => {
    const folder = tmp()
    const office = computer(folder, 'office')
    const church = computer(folder, 'church')
    const show = savePresentation(office.db, { title: 'Sermon', source: 'sermon.pptx', mode: 'words', slides: [{ label: '1', text: 'Point one' }, { label: '2', text: 'Point two' }] })
    setLibraryFx(office.db, 'presentation', show, { slides: { '2': { id: 'typewriter', by: 'letter' } } })
    const svc = createService(office.db, 'Sunday')
    const typed = addServiceItem(office.db, svc.id, { kind: 'text', title: 'Welcome', slides: ['Welcome!'] }, 'Welcome').at(-1)!
    const verses = addServiceItem(office.db, svc.id, { kind: 'bible', bibleId: 'web', ref: { book: 'JHN', chapter: 3, verseStart: 16 } }, 'John 3:16').at(-1)!
    addServiceItem(office.db, svc.id, { kind: 'presentation', presentationId: show }, 'Sermon')
    setListFx(office.db, typed.id, { all: { id: 'fade' } })
    setListFx(office.db, verses.id, { slides: { '1': { id: 'none' } } })
    await office.engine.round()
    await church.engine.round()
    const list = listServices(church.db).find((s) => s.name === 'Sunday')!
    const items = serviceItems(church.db, list.id)
    expect(items.map((i) => i.ref.fx)).toEqual([{ all: { id: 'fade' } }, { slides: { '1': { id: 'none' } } }, undefined])
    const showThere = items[2].ref.kind === 'presentation' ? items[2].ref.presentationId : -1
    expect(libraryFx(church.db, 'presentation', showThere)).toEqual({ slides: { '2': { id: 'typewriter', by: 'letter' } } })
  })

  it('refuses a record whose effects are not a plain small object, and tidies odd ones', async () => {
    const u = '0123456789abcdef0123456789abcdef'
    const song = { kind: 'song', uuid: u, updatedAt: '2026-01-01 10:00:00', by: 'x', title: 'T', author: '', copyright: '', ccli: '', tags: '', lyrics: 'w', arrangement: '', linesPerSlide: 2 }
    expect(validateRecord('song', u, { ...song, fx: 'fade' })).toBeNull()
    expect(validateRecord('song', u, { ...song, fx: { all: { id: 'x'.repeat(50_000) } } })).toBeNull()
    expect(validateRecord('song', u, { ...song, fx: null })).not.toBeNull()
    // An effect this Zamar does not know is dropped when the song is brought in.
    const folder = tmp()
    const c = computer(folder, 'c')
    fs.mkdirSync(path.join(folder, SHARE_DIR, 'songs'), { recursive: true })
    fs.writeFileSync(path.join(folder, SHARE_DIR, 'songs', `${u}.json`), JSON.stringify({ ...song, fx: { all: { id: 'from-the-future' }, slides: { C: { id: 'fade', color: 'javascript:1' } } } }))
    fs.utimesSync(path.join(folder, SHARE_DIR, 'songs', `${u}.json`), new Date(0), new Date(0))
    await c.engine.round()
    expect(libraryFx(c.db, 'song', songId(c.db, 'T'))).toEqual({ slides: { C: { id: 'fade' } } })
  })
})

describe('own effects inside a service file', () => {
  const lib = () => {
    const dir = tmp()
    const db = new DatabaseSync(':memory:')
    migrate(db)
    const mediaDir = path.join(dir, 'media')
    fs.mkdirSync(mediaDir)
    return { dir, db, mediaDir, bibles: new BibleStore(path.join(dir, 'b'), path.join(dir, 'none')) }
  }

  it('carries them to another computer, keeping choices already made there', () => {
    const a = lib()
    const joy = saveSong(a.db, { ...base, title: 'Joy', lyrics: '[Verse 1]\nJoy to the world' })
    const grace = saveSong(a.db, { ...base, title: 'Grace', lyrics: '[Verse 1]\nAmazing grace' })
    const plain = saveSong(a.db, { ...base, title: 'Plain', lyrics: '[Verse 1]\nNo effect' })
    const show = savePresentation(a.db, { title: 'Sermon', source: '', mode: 'words', slides: [{ label: '1', text: 'Point one' }] })
    setLibraryFx(a.db, 'song', joy.id, { all: { id: 'fade' } })
    setLibraryFx(a.db, 'song', grace.id, { slides: { V1: { id: 'typewriter' } } })
    setLibraryFx(a.db, 'presentation', show, { all: { id: 'none' } })
    const svc = createService(a.db, 'Sunday')
    addServiceItem(a.db, svc.id, { kind: 'song', songId: plain.id }, 'Plain')
    addServiceItem(a.db, svc.id, { kind: 'song', songId: joy.id }, 'Joy')
    addServiceItem(a.db, svc.id, { kind: 'song', songId: grace.id }, 'Grace')
    addServiceItem(a.db, svc.id, { kind: 'presentation', presentationId: show }, 'Sermon')
    const typed = addServiceItem(a.db, svc.id, { kind: 'text', title: 'Points', slides: ['One', 'Two'] }, 'Points').at(-1)!
    setListFx(a.db, typed.id, { slides: { '2': { id: 'fade' } } })
    const file = path.join(a.dir, 'sunday.zamar')
    const packed = saveServiceFile({ db: a.db, bibles: a.bibles, mediaDir: a.mediaDir, appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, file)
    expect(packed.manifest.songFx).toEqual([null, { all: { id: 'fade' } }, { slides: { V1: { id: 'typewriter' } } }])

    // The second computer already has "Grace", with its own choice.
    const b = lib()
    const graceThere = saveSong(b.db, { ...base, title: 'Grace', lyrics: '[Verse 1]\nAmazing grace' })
    setLibraryFx(b.db, 'song', graceThere.id, { all: { id: 'none' } })
    const r = openServiceFile({ db: b.db, bibles: b.bibles, mediaDir: b.mediaDir }, file)
    expect(r).toMatchObject({ items: 5, songsAdded: 2, songsMatched: 1 })
    expect(libraryFx(b.db, 'song', songId(b.db, 'Joy'))).toEqual({ all: { id: 'fade' } })
    expect(libraryFx(b.db, 'song', songId(b.db, 'Plain'))).toBeNull()
    expect(libraryFx(b.db, 'song', graceThere.id)).toEqual({ all: { id: 'none' } })
    const items = serviceItems(b.db, r.serviceId)
    expect(items[4].ref.fx).toEqual({ slides: { '2': { id: 'fade' } } })
    const showThere = items[3].ref.kind === 'presentation' ? items[3].ref.presentationId : -1
    expect(libraryFx(b.db, 'presentation', showThere)).toEqual({ all: { id: 'none' } })
  })

  it('writes nothing new into a file when no item has an effect of its own', () => {
    const a = lib()
    const song = saveSong(a.db, { ...base, title: 'Plain', lyrics: 'words' })
    const svc = createService(a.db, 'Sunday')
    addServiceItem(a.db, svc.id, { kind: 'song', songId: song.id }, 'Plain')
    const packed = saveServiceFile({ db: a.db, bibles: a.bibles, mediaDir: a.mediaDir, appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, path.join(a.dir, 'x.zamar'))
    expect('songFx' in packed.manifest).toBe(false)
    expect('presentationFx' in packed.manifest).toBe(false)
  })
})
