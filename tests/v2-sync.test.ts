import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { migrate } from '../src/main/migrations'
import { deleteSong, getSong, saveSong, songHistory } from '../src/main/songs'
import { addServiceItem, createService, listServices, serviceItems } from '../src/main/services'
import { addMedia } from '../src/main/media'
import { localFingerprint, ShareEngine, type LiveNow } from '../src/main/v2/sync-engine'
import { compareVersions, decide, recordFile, validateRecord, SHARE_DIR } from '../src/shared/v2/sync'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-share-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

interface Computer {
  db: DatabaseSync
  mediaDir: string
  engine: ShareEngine
  live: LiveNow
}

function computer(folder: string, id: string, bibles: string[] = ['web']): Computer {
  const root = tmp()
  const db = new DatabaseSync(path.join(root, 'zamar.db'))
  migrate(db)
  const mediaDir = path.join(root, 'media')
  fs.mkdirSync(mediaDir)
  const c = { db, mediaDir, live: {} as LiveNow } as Computer
  c.engine = new ShareEngine({
    lib: { db, mediaDir },
    folder,
    computerId: id,
    computerName: id,
    live: () => c.live,
    bibles: { has: (b) => bibles.includes(b), fallback: () => bibles[0] ?? null }
  })
  return c
}

const uuidOf = (c: Computer, id: number) => (c.db.prepare('SELECT uuid FROM songs WHERE id = ?').get(id) as { uuid: string }).uuid
const songByUuid = (c: Computer, uuid: string) => {
  const r = c.db.prepare('SELECT id FROM songs WHERE uuid = ?').get(uuid) as { id: number } | undefined
  return r ? getSong(c.db, r.id) : null
}
const setTime = (c: Computer, id: number, t: string) => c.db.prepare('UPDATE songs SET updated_at = ? WHERE id = ?').run(t, id)
const sharedDir = (folder: string, kind: string) => path.join(folder, SHARE_DIR, kind)

function storePicture(dir: string, bytes: Buffer, ext: string): string {
  const name = createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.' + ext
  fs.writeFileSync(path.join(dir, name), bytes)
  return name
}

describe('sharing rules', () => {
  it('newest wins, then the computer id, so every computer picks the same', () => {
    const a = { updatedAt: '2026-12-20 10:00:00', by: 'a' }
    const b = { updatedAt: '2026-12-20 10:00:01', by: 'b' }
    expect(compareVersions(b, a)).toBeGreaterThan(0)
    expect(compareVersions({ ...a, by: 'z' }, a)).toBeGreaterThan(0)
    expect(compareVersions({ updatedAt: '2026-12-20 10:00:00.500', by: 'a' }, a)).toBeGreaterThan(0)
    expect(decide(a, b)).toBe('pull')
    expect(decide(b, a)).toBe('push')
    expect(decide(a, a)).toBe('none')
    expect(decide(null, { ...a, deleted: true })).toBe('none')
    expect(decide({ ...b, deleted: true }, a)).toBe('push')
    expect(decide(a, null)).toBe('push')
  })
  it('knows record files from cloud copies and temporary files', () => {
    const u = '0123456789abcdef0123456789abcdef'
    expect(recordFile(`${u}.json`)).toEqual({ uuid: u, copy: false })
    expect(recordFile(`${u} (Bob's conflicted copy 2026-12-20).json`)).toEqual({ uuid: u, copy: true })
    expect(recordFile(`${u}-DESKTOP-4F2.json`)).toEqual({ uuid: u, copy: true })
    expect(recordFile(`${u} (1).json`)).toEqual({ uuid: u, copy: true })
    expect(recordFile(`.${u}.json.ab12.tmp`)).toBeNull()
    expect(recordFile('notes.txt')).toBeNull()
  })
  it('never trusts a file', () => {
    const u = '0123456789abcdef0123456789abcdef'
    const ok = { kind: 'song', uuid: u, updatedAt: '2026-12-20 10:00:00', by: 'a', title: 'T', author: '', copyright: '', ccli: '', tags: '', lyrics: 'x', arrangement: '', linesPerSlide: 2 }
    expect(validateRecord('song', u, ok)).not.toBeNull()
    expect(validateRecord('song', u, { ...ok, uuid: 'f'.repeat(32) })).toBeNull()
    expect(validateRecord('song', u, { ...ok, lyrics: 42 })).toBeNull()
    expect(validateRecord('song', u, { ...ok, updatedAt: 'yesterday' })).toBeNull()
    expect(validateRecord('service', u, { ...ok, kind: 'service' })).toBeNull()
    expect(validateRecord('media', u, { kind: 'media', uuid: u, updatedAt: ok.updatedAt, by: 'a', file: '../../etc/passwd', size: 1 })).toBeNull()
    expect(validateRecord('song', u, { kind: 'song', uuid: u, updatedAt: ok.updatedAt, by: 'a', deleted: true })).toMatchObject({ deleted: true })
  })
})

describe('two computers, one shared folder', () => {
  it('carries a new song across, then an edit back, keeping the old words in history', async () => {
    const folder = tmp()
    const office = computer(folder, 'office')
    const church = computer(folder, 'church')
    const s = saveSong(office.db, { ...base, title: 'Amazing Grace', author: 'John Newton', lyrics: '[Verse 1]\nAmazing grace' })
    setTime(office, s.id, '2026-12-20 10:00:00')
    expect((await office.engine.round())).toMatchObject({ ok: true, sent: 1 })
    expect(fs.existsSync(path.join(folder, SHARE_DIR, 'manifest.json'))).toBe(true)
    const r = await church.engine.round()
    expect(r).toMatchObject({ ok: true, received: 1, sent: 0 })
    const there = songByUuid(church, uuidOf(office, s.id))!
    expect(there).toMatchObject({ title: 'Amazing Grace', author: 'John Newton', lyrics: '[Verse 1]\nAmazing grace' })

    // Nothing changed: nothing moves.
    expect(await office.engine.round()).toMatchObject({ received: 0, sent: 0 })
    expect(await church.engine.round()).toMatchObject({ received: 0, sent: 0 })

    saveSong(church.db, { ...there, lyrics: '[Verse 1]\nAmazing grace, how sweet the sound' })
    setTime(church, there.id, '2026-12-20 11:00:00')
    expect(await church.engine.round()).toMatchObject({ sent: 1 })
    expect(await office.engine.round()).toMatchObject({ received: 1 })
    expect(getSong(office.db, s.id)!.lyrics).toBe('[Verse 1]\nAmazing grace, how sweet the sound')
    expect(songHistory(office.db, s.id)[0].lyrics).toBe('[Verse 1]\nAmazing grace')
    expect(await office.engine.round()).toMatchObject({ received: 0, sent: 0 })
  })

  it('settles a change made on both before sharing: newest wins, the other words go to history', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    const s = saveSong(a.db, { ...base, title: 'Song', lyrics: 'one' })
    await a.engine.round()
    await b.engine.round()
    const sb = songByUuid(b, uuidOf(a, s.id))!
    saveSong(a.db, { ...getSong(a.db, s.id)!, lyrics: 'from a' })
    setTime(a, s.id, '2030-01-01 09:00:00')
    saveSong(b.db, { ...sb, lyrics: 'from b' })
    setTime(b, sb.id, '2030-01-01 09:05:00')
    await a.engine.round()
    await b.engine.round()
    await a.engine.round()
    expect(getSong(a.db, s.id)!.lyrics).toBe('from b')
    expect(getSong(b.db, sb.id)!.lyrics).toBe('from b')
    expect(songHistory(a.db, s.id).map((v) => v.lyrics)).toContain('from a')
    expect(songHistory(b.db, sb.id).map((v) => v.lyrics)).toContain('from a')
  })

  it('shares deletions with their time, and a later edit beats an earlier deletion', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    const s1 = saveSong(a.db, { ...base, title: 'Gone', lyrics: 'x' })
    const s2 = saveSong(a.db, { ...base, title: 'Back', lyrics: 'y' })
    await a.engine.round()
    await b.engine.round()
    const u1 = uuidOf(a, s1.id)
    const u2 = uuidOf(a, s2.id)
    deleteSong(a.db, s1.id)
    deleteSong(a.db, s2.id)
    a.db.prepare("UPDATE deleted_records SET deleted_at = '2030-01-01 10:00:00' WHERE uuid = ?").run(u2)
    const b2 = songByUuid(b, u2)!
    saveSong(b.db, { ...b2, lyrics: 'kept' })
    setTime(b, b2.id, '2030-01-01 11:00:00')
    await a.engine.round()
    await b.engine.round()
    await a.engine.round()
    expect(songByUuid(b, u1)).toBeNull()
    expect(JSON.parse(fs.readFileSync(path.join(sharedDir(folder, 'songs'), `${u1}.json`), 'utf8'))).toMatchObject({ deleted: true })
    expect(songByUuid(a, u2)?.lyrics).toBe('kept')
    expect(songByUuid(b, u2)?.lyrics).toBe('kept')
  })

  it('carries a list with its songs, verses and pictures, and uses a Bible this computer has', async () => {
    const folder = tmp()
    const office = computer(folder, 'office', ['web', 'my-niv'])
    const church = computer(folder, 'church', ['web'])
    const song = saveSong(office.db, { ...base, title: 'Joy', lyrics: '[Verse 1]\nJoy' })
    const file = storePicture(office.mediaDir, Buffer.from('a picture'), 'png')
    const pic = addMedia(office.db, { file, kind: 'image', name: 'Advent', source: 'file' })
    const svc = createService(office.db, 'Sunday 27 Dec')
    addServiceItem(office.db, svc.id, { kind: 'song', songId: song.id }, 'Joy')
    addServiceItem(office.db, svc.id, { kind: 'bible', bibleId: 'my-niv', ref: { book: 'LUK', chapter: 2, verseStart: 1, verseEnd: 14 } }, 'Luke 2:1–14')
    addServiceItem(office.db, svc.id, { kind: 'media', mediaId: pic.id }, 'Advent')
    await office.engine.round()
    expect(fs.existsSync(path.join(folder, SHARE_DIR, 'files', file))).toBe(true)
    const r = await church.engine.round()
    expect(r.counts).toEqual({ songs: 1, services: 1, media: 1 })
    const list = listServices(church.db).find((s) => s.name === 'Sunday 27 Dec')!
    const items = serviceItems(church.db, list.id)
    expect(items.map((i) => i.title)).toEqual(['Joy', 'Luke 2:1–14', 'Advent'])
    expect(items[1].ref).toMatchObject({ kind: 'bible', bibleId: 'web' })
    const media = items[2].ref.kind === 'media' ? items[2].ref.mediaId : -1
    const row = church.db.prepare('SELECT file, name FROM media WHERE id = ?').get(media) as { file: string; name: string }
    expect(row).toEqual({ file, name: 'Advent' })
    expect(fs.readFileSync(path.join(church.mediaDir, file), 'utf8')).toBe('a picture')
    // Reordering on the church computer comes back to the office.
    church.db.prepare("UPDATE services SET name = 'Christmas Sunday' WHERE id = ?").run(list.id)
    church.db.prepare("UPDATE services SET updated_at = '2031-01-01 00:00:00.000' WHERE id = ?").run(list.id)
    await church.engine.round()
    await office.engine.round()
    expect(listServices(office.db).find((s) => s.id === svc.id)?.name).toBe('Christmas Sunday')
  })

  it('carries second-language words, the key and the chord shift', async () => {
    const folder = tmp()
    const office = computer(folder, 'office', ['web'])
    const church = computer(folder, 'church', ['web'])
    saveSong(office.db, { ...base, title: 'Cuán Grande', lyrics: '[Verse 1]\nHow great', lyrics2: '[Verse 1]\nCuán grande', key: 'Bb', transpose: 2 })
    await office.engine.round()
    await church.engine.round()
    const row = church.db.prepare("SELECT lyrics2, song_key, transpose FROM songs WHERE title = 'Cuán Grande'").get()
    expect(row).toEqual({ lyrics2: '[Verse 1]\nCuán grande', song_key: 'Bb', transpose: 2 })
  })

  it('carries typed slides inside a list', async () => {
    const folder = tmp()
    const office = computer(folder, 'office', ['web'])
    const church = computer(folder, 'church', ['web'])
    const svc = createService(office.db, 'Announcements')
    addServiceItem(office.db, svc.id, { kind: 'text', title: 'Welcome', slides: ['Welcome!', 'Coffee after the service'] }, 'Welcome')
    await office.engine.round()
    await church.engine.round()
    const list = listServices(church.db).find((s) => s.name === 'Announcements')!
    expect(serviceItems(church.db, list.id)[0].ref).toMatchObject({ kind: 'text', title: 'Welcome', slides: ['Welcome!', 'Coffee after the service'] })
  })

  it('merges cloud "conflicted copy" files by time and tidies them away', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const s = saveSong(a.db, { ...base, title: 'Song', lyrics: 'mine' })
    setTime(a, s.id, '2026-12-20 10:00:00')
    await a.engine.round()
    const u = uuidOf(a, s.id)
    const dir = sharedDir(folder, 'songs')
    const canonical = JSON.parse(fs.readFileSync(path.join(dir, `${u}.json`), 'utf8'))
    const copy = path.join(dir, `${u} (Pastor's conflicted copy 2026-12-21).json`)
    fs.writeFileSync(copy, JSON.stringify({ ...canonical, lyrics: 'theirs', updatedAt: '2026-12-21 08:00:00', by: 'pastor' }))
    await a.engine.round()
    expect(getSong(a.db, s.id)!.lyrics).toBe('theirs')
    expect(songHistory(a.db, s.id).map((v) => v.lyrics)).toContain('mine')
    expect(fs.existsSync(copy)).toBe(false)
    expect(JSON.parse(fs.readFileSync(path.join(dir, `${u}.json`), 'utf8')).lyrics).toBe('theirs')
  })

  it('waits for half-copied files and reports old broken ones', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    const s = saveSong(a.db, { ...base, title: 'Arriving', lyrics: 'words' })
    await a.engine.round()
    const u = uuidOf(a, s.id)
    const file = path.join(sharedDir(folder, 'songs'), `${u}.json`)
    const whole = fs.readFileSync(file, 'utf8')
    fs.writeFileSync(file, whole.slice(0, 40))
    expect(await b.engine.round()).toMatchObject({ ok: true, received: 0, problems: [] })
    expect(songByUuid(b, u)).toBeNull()
    fs.writeFileSync(file, whole)
    expect(await b.engine.round()).toMatchObject({ received: 1 })
    // A broken file nobody has touched for a long time is reported (and fixed by the next change).
    const bad = path.join(sharedDir(folder, 'songs'), `${'e'.repeat(32)}.json`)
    fs.writeFileSync(bad, '{ not json')
    const old = new Date(Date.now() - 3600_000)
    fs.utimesSync(bad, old, old)
    expect((await b.engine.round()).problems).toEqual([`songs/${'e'.repeat(32)}.json`])
  })

  it('never changes the song on the big screen; the change waits until it is off', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    const s = saveSong(a.db, { ...base, title: 'Live', lyrics: 'old' })
    setTime(a, s.id, '2026-12-20 10:00:00')
    await a.engine.round()
    await b.engine.round()
    const sb = songByUuid(b, uuidOf(a, s.id))!
    saveSong(a.db, { ...getSong(a.db, s.id)!, lyrics: 'new' })
    setTime(a, s.id, '2026-12-20 12:00:00')
    await a.engine.round()
    b.live = { songId: sb.id }
    expect(await b.engine.round()).toMatchObject({ waiting: 1, received: 0 })
    expect(getSong(b.db, sb.id)!.lyrics).toBe('old')
    b.live = {}
    expect(await b.engine.round()).toMatchObject({ waiting: 0, received: 1 })
    expect(getSong(b.db, sb.id)!.lyrics).toBe('new')
  })

  it('joins the same song added on both computers instead of copying it', async () => {
    const folder = tmp()
    const a = computer(folder, 'a')
    const b = computer(folder, 'b')
    saveSong(a.db, { ...base, title: 'Be Thou My Vision', lyrics: '[Verse 1]\nBe Thou my vision' })
    saveSong(b.db, { ...base, title: 'Be Thou My Vision', lyrics: '[Verse 1]\nBe Thou my vision' })
    await a.engine.round()
    await b.engine.round()
    await a.engine.round()
    expect((b.db.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }).n).toBe(1)
    expect((a.db.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }).n).toBe(1)
  })

  it('pauses quietly when the folder is gone', async () => {
    const folder = path.join(tmp(), 'unplugged')
    const a = computer(folder, 'a')
    expect(await a.engine.round()).toMatchObject({ ok: false, note: 'missing' })
  })

  it('notices local changes through a cheap fingerprint', () => {
    const d = new DatabaseSync(':memory:')
    migrate(d)
    const before = localFingerprint(d)
    const s = saveSong(d, { ...base, title: 'x', lyrics: 'y' })
    const mid = localFingerprint(d)
    expect(mid).not.toBe(before)
    deleteSong(d, s.id)
    expect(localFingerprint(d)).not.toBe(mid)
  })
})
