// Sharing between church computers through a shared folder: one round of
// "read what the others wrote, bring in what is newer, write out what is newer
// here". No Electron here, so the tests can run two libraries against one folder.
//
// Rules (see src/shared/v2/sync.ts for the layout):
// - Newest change wins per song, list, picture or slide show (time, then computer id).
// - A song's losing words go into its history, so nothing typed is lost.
// - Deleting a song or a list is shared (as a dated note). Pictures and slide shows
//   travel with the lists that use them; removing one here does not remove it elsewhere.
// - Never touch what is on the big screen: a change to the song, picture or list on
//   screen waits for a later round.
// - Never trust a file: odd, half-copied or oversized files are skipped and retried.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { cleanTextRef } from '../../shared/v1a'
import { createHash, randomBytes } from 'node:crypto'
import type { ItemRef } from '../../shared/types'
import {
  compareVersions,
  decide,
  KIND_DIR,
  MAX_FILE_BYTES,
  MAX_RECORD_BYTES,
  recordFile,
  SHARE_DIR,
  SHARE_FORMAT,
  SHARE_KINDS,
  timeMs,
  validateRecord,
  validFileName,
  type ShareKind,
  type SharedItemRef,
  type SharedMedia,
  type SharedPresentation,
  type SharedRecord,
  type SharedService,
  type SharedSong,
  type ShareStatus,
  type Version
} from '../../shared/v2/sync'
import { duplicateKey } from '../songs'
import { cleanCapo } from '../../shared/chords'
import { cleanItemFx, type ItemFx } from '../../shared/next/edit-fx'
import { libraryFx, storeLibraryFx } from '../next/edit-fx'

export interface ShareLibrary {
  db: DatabaseSync
  mediaDir: string
}

/** What is on the big screen now, so a round can leave it alone. */
export interface LiveNow {
  songId?: number
  mediaId?: number
  presentationId?: number
  serviceItemId?: number | null
}

export interface ShareOptions {
  lib: ShareLibrary
  /** The folder the person chose; Zamar works inside "<folder>/Zamar Shared". */
  folder: string
  computerId: string
  computerName: string
  live?: () => LiveNow
  /** Bibles on this computer: a list may name one this computer lacks. */
  bibles?: { has(id: string): boolean; fallback(): string | null }
  /** How many records to handle before letting the rest of Zamar run. */
  batch?: number
}

export interface RoundResult {
  ok: boolean
  note: ShareStatus['note']
  /** Records brought in from other computers. */
  received: number
  /** Records written out. */
  sent: number
  /** Waiting because they are on the big screen (or their files are still arriving). */
  waiting: number
  problems: string[]
  counts: ShareStatus['counts']
}

interface RemoteEntry {
  rec: SharedRecord | null
  /** Conflicted copies made by the cloud folder. */
  copies: { file: string; rec: SharedRecord }[]
  /** The record file exists but could not be read; recent means it may still be arriving. */
  unreadable?: 'recent' | 'old'
}

interface LocalEntry {
  id: number | null
  version: Version
}

type Row = Record<string, unknown>

const RECENT_MS = 10 * 60 * 1000

const pause = () => new Promise<void>((r) => setImmediate(r))

export class ShareEngine {
  private cache = new Map<string, { mtimeMs: number; size: number; rec: SharedRecord | null }>()
  /** How many rounds a list has waited for songs or files that have not arrived yet. */
  private waits = new Map<string, number>()
  private root: string

  constructor(private o: ShareOptions) {
    this.root = path.join(o.folder, SHARE_DIR)
  }

  private get db(): DatabaseSync {
    return this.o.lib.db
  }

  async round(): Promise<RoundResult> {
    const result: RoundResult = { ok: false, note: '', received: 0, sent: 0, waiting: 0, problems: [], counts: { songs: 0, services: 0, media: 0 } }
    // A missing folder (USB drive out, network down, cloud app not started) quietly pauses sharing.
    try {
      const st = await fs.promises.stat(this.o.folder)
      if (!st.isDirectory()) throw new Error()
    } catch {
      result.note = 'missing'
      return result
    }
    try {
      await fs.promises.mkdir(this.root, { recursive: true })
      for (const k of SHARE_KINDS) await fs.promises.mkdir(path.join(this.root, KIND_DIR[k]), { recursive: true })
      await fs.promises.mkdir(path.join(this.root, 'files'), { recursive: true })
      const manifest = path.join(this.root, 'manifest.json')
      let format = 0
      try {
        format = Number((JSON.parse(await fs.promises.readFile(manifest, 'utf8')) as { format?: unknown }).format) || 0
      } catch {
        await this.writeJson(manifest, { app: 'Zamar', format: SHARE_FORMAT, note: 'Shared by Zamar. Do not edit these files by hand.' })
        format = SHARE_FORMAT
      }
      if (format > SHARE_FORMAT) {
        result.note = 'newer'
        return result
      }
    } catch {
      result.note = 'readonly'
      return result
    }

    let handled = 0
    const step = async () => {
      if (++handled % (this.o.batch ?? 20) === 0) await pause()
    }
    for (const kind of SHARE_KINDS) {
      const remote = await this.readRemote(kind, result)
      const local = this.readLocal(kind, remote)
      const uuids = new Set([...remote.keys(), ...local.keys()])
      for (const uuid of uuids) {
        try {
          await this.one(kind, uuid, local.get(uuid) ?? null, remote.get(uuid) ?? null, result)
        } catch (e) {
          result.problems.push(`${KIND_DIR[kind]}/${uuid}.json: ${e instanceof Error ? e.message : String(e)}`)
        }
        await step()
      }
      const alive = [...uuids].filter((u) => {
        const l = local.get(u)
        const r = remote.get(u)?.rec
        return (l && !l.version.deleted) || (r && !r.deleted)
      }).length
      if (kind === 'song') result.counts.songs = alive
      if (kind === 'service') result.counts.services = alive
      if (kind === 'media') result.counts.media = alive
    }
    result.ok = true
    return result
  }

  // ---------------------------------------------------------------- one record

  private async one(kind: ShareKind, uuid: string, local: LocalEntry | null, remote: RemoteEntry | null, result: RoundResult): Promise<void> {
    if (remote?.unreadable === 'recent') return // still arriving: next round
    // Copies made by a cloud folder: the newest of all versions counts as the shared one.
    let shared = remote?.rec ?? null
    const losers: SharedRecord[] = []
    for (const c of remote?.copies ?? []) {
      if (!shared || compareVersions(c.rec, shared) > 0) {
        if (shared) losers.push(shared)
        shared = c.rec
      } else losers.push(c.rec)
    }
    // Pictures and slide shows: deletions are not shared.
    if ((kind === 'media' || kind === 'presentation') && shared?.deleted) shared = null
    const d = decide(local?.version ?? null, shared)
    let done = true
    if (d === 'pull' && shared) {
      const applied = await this.pull(kind, shared, local?.id ?? null)
      if (applied === 'waiting') {
        result.waiting++
        done = false
      } else {
        result.received++
        this.remember(kind, uuid, shared)
      }
    } else if (d === 'push' && local && !this.renamed(kind, uuid, local)) {
      // The shared version loses: keep its words in the song's history.
      if (kind === 'song' && shared && !shared.deleted && local.id && !this.sameAsLast(kind, uuid, shared)) losers.push(shared)
      if (await this.push(kind, uuid, local, result)) result.sent++
    }
    // Songs from losing copies go into history; then tidy the copies away.
    if (kind === 'song' && done) {
      const id = (this.db.prepare('SELECT id FROM songs WHERE uuid = ?').get(uuid) as { id: number } | undefined)?.id
      if (id) for (const l of losers) if (!l.deleted) this.addHistory(id, l as SharedSong)
    }
    if (done && remote?.copies.length) {
      const now = this.readLocal(kind, new Map([[uuid, remote]])).get(uuid)
      if (now) await this.push(kind, uuid, now, result)
      for (const c of remote.copies) await fs.promises.rm(c.file, { force: true }).catch(() => undefined)
    }
  }

  /** A song joined to its twin from another computer earlier in this round now has that one's id. */
  private renamed(kind: ShareKind, uuid: string, local: LocalEntry): boolean {
    if (kind !== 'song' || local.id == null) return false
    const now = this.db.prepare('SELECT uuid FROM songs WHERE id = ?').get(local.id) as { uuid: string } | undefined
    return !now || now.uuid !== uuid
  }

  private sameAsLast(kind: ShareKind, uuid: string, v: Version): boolean {
    const last = this.db.prepare('SELECT updated_at, by FROM sync_state WHERE kind = ? AND uuid = ?').get(kind, uuid) as { updated_at: string; by: string } | undefined
    return !!last && last.by === v.by && timeMs(last.updated_at) === timeMs(v.updatedAt)
  }

  private remember(kind: ShareKind, uuid: string, v: Version): void {
    this.db
      .prepare('INSERT INTO sync_state(kind, uuid, updated_at, by) VALUES (?, ?, ?, ?) ON CONFLICT(kind, uuid) DO UPDATE SET updated_at = excluded.updated_at, by = excluded.by')
      .run(kind, uuid, v.updatedAt, v.by)
  }

  /** A song's or slide show's own word effects, to send along. Null when it has none (or the library is from before them). */
  private fxOf(kind: 'song' | 'presentation', id: number): ItemFx | null {
    try {
      return libraryFx(this.db, kind, id)
    } catch {
      return null
    }
  }

  /** Keep the own effects another computer sent. A record without them (from an older Zamar) leaves this computer's alone. */
  private keepFx(kind: 'song' | 'presentation', uuid: string, fx: unknown): void {
    if (fx === undefined) return
    const table = kind === 'song' ? 'songs' : 'presentations'
    const id = (this.db.prepare(`SELECT id FROM ${table} WHERE uuid = ?`).get(uuid) as { id: number } | undefined)?.id
    if (id == null) return
    try {
      storeLibraryFx(this.db, kind, id, fx)
    } catch {
      // a library from before own effects: nothing to keep them in
    }
  }

  private addHistory(songId: number, s: SharedSong): void {
    this.db
      .prepare(
        `INSERT INTO song_versions(song_id, title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(songId, s.title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, s.linesPerSlide)
  }

  private snapshot(songId: number): void {
    this.db
      .prepare(
        `INSERT INTO song_versions(song_id, title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide)
         SELECT id, title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide FROM songs WHERE id = ?`
      )
      .run(songId)
  }

  // ---------------------------------------------------------------- reading

  private async readRemote(kind: ShareKind, result: RoundResult): Promise<Map<string, RemoteEntry>> {
    const dir = path.join(this.root, KIND_DIR[kind])
    const out = new Map<string, RemoteEntry>()
    let names: string[] = []
    try {
      names = await fs.promises.readdir(dir)
    } catch {
      return out
    }
    for (const name of names) {
      const f = recordFile(name)
      if (!f) continue
      const file = path.join(dir, name)
      const entry = out.get(f.uuid) ?? { rec: null, copies: [] }
      out.set(f.uuid, entry)
      const got = await this.readRecord(kind, f.uuid, file)
      if (got.rec) {
        if (f.copy) entry.copies.push({ file, rec: got.rec })
        else entry.rec = got.rec
      } else if (!f.copy) {
        entry.unreadable = got.recent ? 'recent' : 'old'
        if (!got.recent) result.problems.push(`${KIND_DIR[kind]}/${name}`)
      }
    }
    return out
  }

  private async readRecord(kind: ShareKind, uuid: string, file: string): Promise<{ rec: SharedRecord | null; recent: boolean }> {
    let st: fs.Stats
    try {
      st = await fs.promises.stat(file)
    } catch {
      return { rec: null, recent: true }
    }
    const recent = Date.now() - st.mtimeMs < RECENT_MS
    const cached = this.cache.get(file)
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return { rec: cached.rec, recent }
    let rec: SharedRecord | null = null
    if (st.size > 0 && st.size <= MAX_RECORD_BYTES) {
      try {
        rec = validateRecord(kind, uuid, JSON.parse(await fs.promises.readFile(file, 'utf8')))
      } catch {
        rec = null
      }
    }
    // Only remember good reads: a half-copied file is read again next time.
    if (rec) this.cache.set(file, { mtimeMs: st.mtimeMs, size: st.size, rec })
    return { rec, recent }
  }

  /** This computer's records of one kind, with deletions that are worth telling the others about. */
  private readLocal(kind: ShareKind, remote: Map<string, RemoteEntry>): Map<string, LocalEntry> {
    const out = new Map<string, LocalEntry>()
    const states = new Map(
      (this.db.prepare('SELECT uuid, updated_at, by FROM sync_state WHERE kind = ?').all(kind) as { uuid: string; updated_at: string; by: string }[]).map((r) => [r.uuid, r])
    )
    const byFor = (uuid: string, at: string) => {
      const s = states.get(uuid)
      return s && timeMs(s.updated_at) === timeMs(at) ? s.by : this.o.computerId
    }
    let rows: { id: number; uuid: string; updated_at: string }[] = []
    if (kind === 'song') rows = this.db.prepare('SELECT id, uuid, updated_at FROM songs WHERE uuid IS NOT NULL').all() as typeof rows
    else if (kind === 'service') {
      // An empty list (like the "Sunday service" every new Zamar starts with) is shared once it has something in it.
      rows = (
        this.db
          .prepare('SELECT id, uuid, updated_at, (SELECT COUNT(*) FROM service_items i WHERE i.service_id = s.id) AS n FROM services s WHERE uuid IS NOT NULL')
          .all() as (typeof rows[number] & { n: number })[]
      ).filter((r) => r.n > 0 || states.has(r.uuid) || remote.has(r.uuid))
    }
    else {
      // Pictures and slide shows used by a list, and those shared before.
      const used = this.usedIds(kind === 'media' ? 'media' : 'presentation')
      const table = kind === 'media' ? 'media' : 'presentations'
      const all = this.db.prepare(`SELECT id, uuid, COALESCE(updated_at, created_at) AS updated_at FROM ${table} WHERE uuid IS NOT NULL`).all() as typeof rows
      rows = all.filter((r) => used.has(r.id) || states.has(r.uuid) || remote.has(r.uuid))
    }
    for (const r of rows) out.set(r.uuid, { id: r.id, version: { updatedAt: r.updated_at, by: byFor(r.uuid, r.updated_at) } })
    if (kind === 'song' || kind === 'service') {
      const gone = this.db.prepare('SELECT uuid, deleted_at FROM deleted_records WHERE kind = ?').all(kind) as { uuid: string; deleted_at: string }[]
      for (const g of gone) {
        if (out.has(g.uuid)) continue
        // Only worth telling others about if they may have it.
        if (!states.has(g.uuid) && !remote.has(g.uuid)) continue
        out.set(g.uuid, { id: null, version: { updatedAt: g.deleted_at, by: byFor(g.uuid, g.deleted_at), deleted: true } })
      }
    }
    return out
  }

  private usedIds(kind: 'media' | 'presentation'): Set<number> {
    const ids = new Set<number>()
    for (const r of this.db.prepare('SELECT ref_json FROM service_items').all() as { ref_json: string }[]) {
      try {
        const ref = JSON.parse(r.ref_json) as ItemRef
        if (kind === 'media' && ref.kind === 'media') ids.add(ref.mediaId)
        if (kind === 'presentation' && ref.kind === 'presentation') ids.add(ref.presentationId)
      } catch {
        // a damaged item is left alone
      }
    }
    return ids
  }

  // ---------------------------------------------------------------- writing out

  private async writeJson(file: string, value: unknown): Promise<void> {
    const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${randomBytes(4).toString('hex')}.tmp`)
    await fs.promises.writeFile(tmp, JSON.stringify(value, null, 1))
    try {
      await fs.promises.rename(tmp, file)
    } catch (e) {
      await fs.promises.rm(tmp, { force: true }).catch(() => undefined)
      throw e
    }
  }

  private async push(kind: ShareKind, uuid: string, local: LocalEntry, result: RoundResult): Promise<boolean> {
    const base = { kind, uuid, updatedAt: local.version.updatedAt, by: local.version.by, byName: this.o.computerName }
    let rec: SharedRecord | null
    if (local.version.deleted || local.id == null) rec = { ...base, deleted: true } as SharedRecord
    else rec = await this.build(kind, local.id, base, result)
    if (!rec) return false
    await this.writeJson(path.join(this.root, KIND_DIR[kind], `${uuid}.json`), rec)
    this.remember(kind, uuid, local.version)
    return true
  }

  private async build(kind: ShareKind, id: number, base: Omit<SharedSong, 'kind' | 'title' | 'author' | 'copyright' | 'ccli' | 'tags' | 'lyrics' | 'arrangement' | 'linesPerSlide'> & { kind: ShareKind }, result: RoundResult): Promise<SharedRecord | null> {
    if (kind === 'song') {
      const r = this.db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as Row | undefined
      if (!r) return null
      return {
        ...base,
        kind: 'song',
        title: String(r.title),
        author: String(r.author),
        copyright: String(r.copyright),
        ccli: String(r.ccli),
        tags: String(r.tags),
        lyrics: String(r.lyrics),
        arrangement: String(r.arrangement),
        linesPerSlide: Number(r.lines_per_slide),
        lyrics2: String(r.lyrics2 ?? ''),
        songKey: String(r.song_key ?? ''),
        transpose: Number(r.transpose ?? 0),
        capo: cleanCapo(r.capo),
        fx: this.fxOf('song', id)
      }
    }
    if (kind === 'service') {
      const s = this.db.prepare('SELECT name, date FROM services WHERE id = ?').get(id) as { name: string; date: string } | undefined
      if (!s) return null
      const items: SharedService['items'] = []
      const rows = this.db.prepare('SELECT ref_json, title FROM service_items WHERE service_id = ? ORDER BY position, id').all(id) as { ref_json: string; title: string }[]
      const uuidOf = (table: string, rid: number) => (this.db.prepare(`SELECT uuid FROM ${table} WHERE id = ?`).get(rid) as { uuid: string } | undefined)?.uuid
      for (const row of rows) {
        let ref: ItemRef
        try {
          ref = JSON.parse(row.ref_json) as ItemRef
        } catch {
          continue
        }
        let out: SharedItemRef | null = null
        if (ref.kind === 'song') out = (u => (u ? { kind: 'song' as const, song: u } : null))(uuidOf('songs', ref.songId))
        else if (ref.kind === 'media') out = (u => (u ? { kind: 'media' as const, media: u } : null))(uuidOf('media', ref.mediaId))
        else if (ref.kind === 'presentation') out = (u => (u ? { kind: 'presentation' as const, presentation: u } : null))(uuidOf('presentations', ref.presentationId))
        // Typed words and Bible passages keep their own word effects with their place in the list.
        const fx = ref.kind === 'bible' || ref.kind === 'text' ? cleanItemFx(ref.fx) : null
        if (ref.kind === 'bible') out = { kind: 'bible', bibleId: ref.bibleId, ref: ref.ref, ...(ref.parallelBibleId ? { parallelBibleId: ref.parallelBibleId } : {}), ...(fx ? { fx } : {}) }
        else if (ref.kind === 'text') out = { kind: 'text', title: ref.title, slides: ref.slides, ...(fx ? { fx } : {}) }
        if (out) items.push({ title: row.title, ref: out })
      }
      return { ...base, kind: 'service', name: s.name, date: s.date, items }
    }
    if (kind === 'media') {
      const r = this.db.prepare('SELECT * FROM media WHERE id = ?').get(id) as Row | undefined
      if (!r) return null
      const file = String(r.file)
      const size = await this.sendFile(file, result)
      if (size == null) return null
      return {
        ...base,
        kind: 'media',
        file,
        size,
        mediaKind: r.kind as SharedMedia['mediaKind'],
        name: String(r.name),
        source: String(r.source),
        licence: String(r.licence),
        credit: String(r.credit),
        sourceUrl: String(r.source_url),
        freeToUse: !!r.free_to_use,
        dim: Number(r.dim),
        loop: !!r.loop,
        sound: !!r.sound,
        showCredit: !!r.show_credit
      }
    }
    const r = this.db.prepare('SELECT * FROM presentations WHERE id = ?').get(id) as Row | undefined
    if (!r) return null
    const slides = JSON.parse(String(r.slides_json)) as SharedPresentation['slides']
    const sizes: Record<string, number> = {}
    for (const s of slides) {
      if (!s.file) continue
      const size = await this.sendFile(s.file, result)
      if (size == null) return null
      sizes[s.file] = size
    }
    return {
      ...base,
      kind: 'presentation',
      title: String(r.title),
      source: String(r.source),
      mode: r.mode === 'pictures' ? 'pictures' : 'words',
      slides: slides.map((s) => ({ label: String(s.label ?? ''), ...(s.text !== undefined ? { text: String(s.text) } : {}), ...(s.file ? { file: s.file } : {}) })),
      notes: JSON.parse(String(r.notes_json ?? '[]')) as string[],
      sizes,
      fx: this.fxOf('presentation', id)
    }
  }

  /** Copy a media file into the shared folder (once). Returns its size, or null when it cannot be shared. */
  private async sendFile(file: string, result: RoundResult): Promise<number | null> {
    if (!validFileName(file)) {
      result.problems.push(`media: ${file}`)
      return null
    }
    const src = path.join(this.o.lib.mediaDir, file)
    let size: number
    try {
      size = (await fs.promises.stat(src)).size
    } catch {
      result.problems.push(`media: ${file}`)
      return null
    }
    if (size > MAX_FILE_BYTES) return null
    const dest = path.join(this.root, 'files', file)
    const there = await fs.promises.stat(dest).catch(() => null)
    if (there && there.size === size) return size
    const tmp = path.join(this.root, 'files', `.${file}.${randomBytes(4).toString('hex')}.tmp`)
    await fs.promises.copyFile(src, tmp)
    await fs.promises.rename(tmp, dest)
    return size
  }

  // ---------------------------------------------------------------- bringing in

  /** Bring in a file from the shared folder; false while it has not fully arrived. */
  private async receiveFile(file: string, size: number): Promise<boolean> {
    const dest = path.join(this.o.lib.mediaDir, file)
    const here = await fs.promises.stat(dest).catch(() => null)
    if (here && here.size === size) return true
    const src = path.join(this.root, 'files', file)
    const there = await fs.promises.stat(src).catch(() => null)
    if (!there || there.size !== size) return false
    const tmp = dest + '.part'
    await fs.promises.copyFile(src, tmp)
    // The name is the file's own fingerprint: a damaged copy is thrown away.
    const hash = createHash('sha256')
    for await (const chunk of fs.createReadStream(tmp)) hash.update(chunk as Buffer)
    if (!file.startsWith(hash.digest('hex').slice(0, 32))) {
      await fs.promises.rm(tmp, { force: true })
      return false
    }
    await fs.promises.rename(tmp, dest)
    return true
  }

  private async pull(kind: ShareKind, rec: SharedRecord, localId: number | null): Promise<'applied' | 'waiting'> {
    const live = this.o.live?.() ?? {}
    if (kind === 'song') return this.pullSong(rec as SharedSong, localId, live)
    if (kind === 'service') return this.pullService(rec as SharedService, localId, live)
    if (kind === 'media') {
      const m = rec as SharedMedia
      if (localId != null && live.mediaId === localId) return 'waiting'
      if (!(await this.receiveFile(m.file, m.size))) return this.wait(m.uuid)
      const values = [m.file, m.mediaKind, m.name, m.source, m.licence, m.credit, m.sourceUrl, m.freeToUse ? 1 : 0, m.dim, m.loop ? 1 : 0, m.sound ? 1 : 0, m.showCredit ? 1 : 0]
      if (localId != null) {
        this.db
          .prepare('UPDATE media SET file=?, kind=?, name=?, source=?, licence=?, credit=?, source_url=?, free_to_use=?, dim=?, loop=?, sound=?, show_credit=? WHERE id=?')
          .run(...values, localId)
        this.db.prepare('UPDATE media SET updated_at = ? WHERE id = ?').run(m.updatedAt, localId)
      } else {
        this.db
          .prepare('INSERT INTO media(file, kind, name, source, licence, credit, source_url, free_to_use, dim, loop, sound, show_credit, uuid, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(...values, m.uuid, m.updatedAt)
      }
      this.waits.delete(m.uuid)
      return 'applied'
    }
    const p = rec as SharedPresentation
    if (localId != null && live.presentationId === localId) return 'waiting'
    for (const s of p.slides) if (s.file && !(await this.receiveFile(s.file, p.sizes[s.file] ?? -1))) return this.wait(p.uuid)
    const search = [p.title, ...p.slides.map((s) => s.text ?? '')].join('\n')
    if (localId != null) {
      this.db.prepare('UPDATE presentations SET title=?, source=?, mode=?, slides_json=?, notes_json=?, search_text=? WHERE id=?').run(p.title, p.source, p.mode, JSON.stringify(p.slides), JSON.stringify(p.notes), search, localId)
      this.db.prepare('UPDATE presentations SET updated_at = ? WHERE id = ?').run(p.updatedAt, localId)
    } else {
      this.db
        .prepare('INSERT INTO presentations(title, source, mode, slides_json, notes_json, search_text, uuid, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(p.title, p.source, p.mode, JSON.stringify(p.slides), JSON.stringify(p.notes), search, p.uuid, p.updatedAt)
    }
    this.keepFx('presentation', p.uuid, p.fx)
    this.waits.delete(p.uuid)
    return 'applied'
  }

  /** Wait a few rounds for files still arriving. */
  private wait(uuid: string): 'waiting' {
    this.waits.set(uuid, (this.waits.get(uuid) ?? 0) + 1)
    return 'waiting'
  }

  private pullSong(s: SharedSong, localId: number | null, live: LiveNow): 'applied' | 'waiting' {
    if (localId != null && live.songId === localId) return 'waiting'
    if (s.deleted) {
      if (localId != null) this.db.prepare('DELETE FROM songs WHERE id = ?').run(localId)
      this.noteDeleted('song', s.uuid, s.updatedAt)
      return 'applied'
    }
    let id = localId
    if (id == null) {
      // The same song added on both computers before they shared (e.g. from the same file):
      // join them instead of making a copy, if this one was never shared.
      const key = duplicateKey(s.title, s.lyrics)
      const candidates = this.db
        .prepare('SELECT id, uuid, title, lyrics FROM songs WHERE title = ? COLLATE NOCASE AND uuid NOT IN (SELECT uuid FROM sync_state WHERE kind = ?)')
        .all(s.title, 'song') as { id: number; uuid: string; title: string; lyrics: string }[]
      const twin = candidates.find((c) => duplicateKey(c.title, c.lyrics) === key)
      if (twin) {
        this.db.prepare('UPDATE songs SET uuid = ? WHERE id = ?').run(s.uuid, twin.id)
        id = twin.id
      }
    }
    if (id != null) {
      this.snapshot(id)
      this.db
        .prepare('UPDATE songs SET title=?, author=?, copyright=?, ccli=?, tags=?, lyrics=?, arrangement=?, lines_per_slide=?, lyrics2=?, song_key=?, transpose=?, updated_at=? WHERE id=?')
        .run(s.title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, s.linesPerSlide, s.lyrics2 ?? '', s.songKey ?? '', Math.trunc(s.transpose ?? 0), s.updatedAt, id)
    } else {
      this.db
        .prepare('INSERT INTO songs(title, author, copyright, ccli, tags, lyrics, arrangement, lines_per_slide, lyrics2, song_key, transpose, uuid, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(s.title, s.author, s.copyright, s.ccli, s.tags, s.lyrics, s.arrangement, s.linesPerSlide, s.lyrics2 ?? '', s.songKey ?? '', Math.trunc(s.transpose ?? 0), s.uuid, s.updatedAt)
    }
    // Added after the first shared folders: a record without it leaves this computer's capo alone.
    if (s.capo !== undefined) this.db.prepare('UPDATE songs SET capo = ? WHERE uuid = ?').run(cleanCapo(s.capo), s.uuid)
    this.keepFx('song', s.uuid, s.fx)
    this.db.prepare('DELETE FROM deleted_records WHERE kind = ? AND uuid = ?').run('song', s.uuid)
    return 'applied'
  }

  private pullService(s: SharedService, localId: number | null, live: LiveNow): 'applied' | 'waiting' {
    // The list being shown keeps its items until the service moves on.
    if (localId != null && live.serviceItemId != null) {
      const on = this.db.prepare('SELECT 1 FROM service_items WHERE id = ? AND service_id = ?').get(live.serviceItemId, localId)
      if (on) return 'waiting'
    }
    if (s.deleted) {
      if (localId != null) this.db.prepare('DELETE FROM services WHERE id = ?').run(localId)
      this.noteDeleted('service', s.uuid, s.updatedAt)
      return 'applied'
    }
    const idOf = (table: string, uuid: string) => (this.db.prepare(`SELECT id FROM ${table} WHERE uuid = ?`).get(uuid) as { id: number } | undefined)?.id
    const items: { title: string; ref: ItemRef }[] = []
    let missing = 0
    for (const it of s.items) {
      const r = it.ref
      let ref: ItemRef | null = null
      if (r.kind === 'song') ref = (id => (id ? { kind: 'song' as const, songId: id } : null))(idOf('songs', r.song))
      else if (r.kind === 'media') ref = (id => (id ? { kind: 'media' as const, mediaId: id } : null))(idOf('media', r.media))
      else if (r.kind === 'presentation') ref = (id => (id ? { kind: 'presentation' as const, presentationId: id } : null))(idOf('presentations', r.presentation))
      else if (r.kind === 'bible') {
        // A Bible this computer lacks: show the verses from one it has.
        const has = this.o.bibles ? this.o.bibles.has(r.bibleId) : true
        const bibleId = has ? r.bibleId : (this.o.bibles?.fallback() ?? r.bibleId)
        const parallel = r.parallelBibleId && (!this.o.bibles || this.o.bibles.has(r.parallelBibleId)) ? r.parallelBibleId : undefined
        ref = { kind: 'bible', bibleId, ref: r.ref, ...(parallel ? { parallelBibleId: parallel } : {}) }
      }
      else if (r.kind === 'text') ref = cleanTextRef(r)
      const fx = r.kind === 'bible' || r.kind === 'text' ? cleanItemFx(r.fx) : null
      if (fx && ref && (ref.kind === 'bible' || ref.kind === 'text')) ref.fx = fx
      if (ref) items.push({ title: it.title, ref })
      else missing++
    }
    // Songs or pictures the list needs may still be on their way: wait a few rounds for them.
    if (missing && (this.waits.get(s.uuid) ?? 0) < 5) return this.wait(s.uuid)
    this.waits.delete(s.uuid)
    let id = localId
    if (id == null) {
      const res = this.db.prepare('INSERT INTO services(name, date, uuid, updated_at) VALUES (?, ?, ?, ?)').run(s.name, s.date, s.uuid, s.updatedAt)
      id = Number(res.lastInsertRowid)
    } else {
      this.db.prepare('UPDATE services SET name = ?, date = ? WHERE id = ?').run(s.name, s.date, id)
    }
    this.db.prepare('DELETE FROM service_items WHERE service_id = ?').run(id)
    const add = this.db.prepare('INSERT INTO service_items(service_id, position, ref_json, title) VALUES (?, ?, ?, ?)')
    items.forEach((it, i) => add.run(id, i, JSON.stringify(it.ref), it.title))
    // Last, so the item changes above do not count as a change made here.
    this.db.prepare('UPDATE services SET updated_at = ? WHERE id = ?').run(s.updatedAt, id)
    this.db.prepare('DELETE FROM deleted_records WHERE kind = ? AND uuid = ?').run('service', s.uuid)
    return 'applied'
  }

  private noteDeleted(kind: ShareKind, uuid: string, at: string): void {
    this.db.prepare('INSERT OR REPLACE INTO deleted_records(kind, uuid, deleted_at) VALUES (?, ?, ?)').run(kind, uuid, at)
  }
}

/** A quick fingerprint of what could be shared, to notice local changes without hooks everywhere. */
export function localFingerprint(db: DatabaseSync): string {
  const q = (sql: string) => JSON.stringify(Object.values(db.prepare(sql).get() as Row))
  return [
    q('SELECT COUNT(*), MAX(updated_at) FROM songs'),
    q('SELECT COUNT(*), MAX(updated_at) FROM services'),
    q('SELECT COUNT(*), MAX(updated_at) FROM media'),
    q('SELECT COUNT(*), MAX(updated_at) FROM presentations'),
    q('SELECT COUNT(*), MAX(deleted_at) FROM deleted_records')
  ].join('|')
}

/** A new random computer id. */
export function newComputerId(): string {
  return randomBytes(8).toString('hex')
}
