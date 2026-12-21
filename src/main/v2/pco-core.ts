// Planning Center: talking to the API and turning a plan into a Zamar list.
// No Electron here, so the tests can drive it with a fake fetch.

import { cleanTextRef } from '../../shared/v1a'
import type { DatabaseSync } from 'node:sqlite'
import type { ParsedRef } from '../../shared/reference'
import type { ItemRef } from '../../shared/types'
import {
  asList,
  attr,
  findBibleRefs,
  matchSong,
  pcoError,
  planListName,
  readPlanItems,
  type JsonApiDocument,
  type LibrarySongKey,
  type PcoPlan,
  type PcoPlanItem,
  type PcoPreview,
  type PcoPreviewItem,
  type PcoResult,
  type PcoServiceType
} from '../../shared/v2/pco'
import { parseSections } from '../../shared/song'
import { saveSong } from '../songs'
import { addServiceItem, createService } from '../services'

export const PCO_BASE = 'https://api.planningcenteronline.com'

/** The parts of fetch Zamar uses; Electron's net.fetch in the app, a fake in tests. */
export type PcoFetch = (
  url: string,
  init: { headers: Record<string, string> }
) => Promise<{ status: number; headers: { get(name: string): string | null }; json(): Promise<unknown> }>

export interface PcoAuth {
  appId: string
  secret: string
}

const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class PcoClient {
  constructor(
    private fetcher: PcoFetch,
    private auth: PcoAuth,
    private sleep: (ms: number) => Promise<void> = sleepMs
  ) {}

  /** One request. Waits and tries again when Planning Center says "too many requests". */
  async get(pathOrUrl: string): Promise<JsonApiDocument> {
    const url = pathOrUrl.startsWith('http') ? pathOrUrl : PCO_BASE + pathOrUrl
    if (!url.startsWith(PCO_BASE + '/')) throw pcoError('bad')
    const headers = {
      Authorization: 'Basic ' + Buffer.from(`${this.auth.appId}:${this.auth.secret}`).toString('base64'),
      Accept: 'application/json',
      'User-Agent': 'Zamar (worship projection; https://github.com/Highways-Hedges/Zamar)'
    }
    for (let attempt = 0; ; attempt++) {
      let res: Awaited<ReturnType<PcoFetch>>
      try {
        res = await this.fetcher(url, { headers })
      } catch {
        throw pcoError('offline')
      }
      if (res.status === 429 && attempt < 3) {
        // Planning Center allows about 100 requests every 20 seconds and says how long to wait.
        const wait = Number(res.headers.get('retry-after'))
        await this.sleep(Math.min(20, Number.isFinite(wait) && wait > 0 ? wait : 5) * 1000)
        continue
      }
      if (res.status === 401) throw pcoError('auth')
      if (res.status === 403) throw pcoError('forbidden')
      if (res.status === 404) throw pcoError('notfound')
      if (res.status === 429) throw pcoError('rate')
      if (res.status >= 500) throw pcoError('server')
      if (res.status < 200 || res.status >= 300) throw pcoError('bad')
      try {
        const doc = (await res.json()) as JsonApiDocument
        if (!doc || typeof doc !== 'object' || !('data' in doc)) throw new Error()
        return doc
      } catch {
        throw pcoError('bad')
      }
    }
  }

  /** Every page, following links.next (at most `maxPages`). */
  async all(path: string, maxPages = 20): Promise<JsonApiDocument[]> {
    const pages: JsonApiDocument[] = []
    let next: string | null | undefined = path
    while (next && pages.length < maxPages) {
      const doc: JsonApiDocument = await this.get(next)
      pages.push(doc)
      next = doc.links?.next
    }
    return pages
  }

  async organization(): Promise<string> {
    const doc = await this.get('/services/v2')
    return attr(asList(doc)[0], 'name', '')
  }

  async serviceTypes(): Promise<PcoServiceType[]> {
    const pages = await this.all('/services/v2/service_types?per_page=100&order=sequence')
    return pages
      .flatMap(asList)
      .filter((r) => !attr(r, 'archived_at', null) && !attr(r, 'deleted_at', null))
      .map((r) => ({ id: r.id, name: attr(r, 'name', '') || 'Service' }))
  }

  /** Upcoming plans, soonest first. When there are none, the last few plans instead. */
  async plans(serviceTypeId: string): Promise<Omit<PcoPlan, 'serviceId'>[]> {
    const st = encodeURIComponent(serviceTypeId)
    const read = (doc: JsonApiDocument, past: boolean) =>
      asList(doc).map((r) => ({
        id: r.id,
        serviceTypeId,
        title: attr(r, 'title', ''),
        dates: attr(r, 'dates', ''),
        sortDate: attr(r, 'sort_date', ''),
        seriesTitle: attr(r, 'series_title', ''),
        itemsCount: attr<number>(r, 'items_count', 0),
        past
      }))
    const future = read(await this.get(`/services/v2/service_types/${st}/plans?filter=future&order=sort_date&per_page=25`), false)
    if (future.length) return future
    return read(await this.get(`/services/v2/service_types/${st}/plans?filter=past&order=-sort_date&per_page=5`), true)
  }

  async planItems(serviceTypeId: string, planId: string): Promise<PcoPlanItem[]> {
    const path = `/services/v2/service_types/${encodeURIComponent(serviceTypeId)}/plans/${encodeURIComponent(planId)}/items?include=song,arrangement&per_page=100`
    return readPlanItems(await this.all(path))
  }
}

// ---------------------------------------------------------------- preview and commit

export interface PcoBible {
  id: string
  name: string
  parse(text: string): ParsedRef | null
  label(ref: ParsedRef): string
}

export function librarySongKeys(db: DatabaseSync): LibrarySongKey[] {
  return db.prepare('SELECT id, title, author, ccli FROM songs ORDER BY updated_at DESC').all() as unknown as LibrarySongKey[]
}

/** Planning Center notes may hold simple HTML: keep the words, one paragraph per line. */
export function textOfNotes(description: string): string {
  return (description || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, 1500)
}

export function buildPreview(args: {
  id: string
  db: DatabaseSync
  plan: Pick<PcoPlan, 'id' | 'serviceTypeId' | 'title' | 'sortDate' | 'dates'>
  serviceTypeName: string
  items: PcoPlanItem[]
  bible: PcoBible | null
  previousServiceId: number | null
}): PcoPreview {
  const { db, plan, items, bible } = args
  const library = librarySongKeys(db)
  const out: PcoPreviewItem[] = items.map((it) => {
    const base = { key: it.key, title: it.title || it.song?.title || '', itemType: it.itemType }
    if (it.song) {
      const m = matchSong(library, it.song)
      if (m) return { ...base, action: 'song-match', songId: m.song.id, songTitle: m.song.title, matchedBy: m.by, ccli: it.song.ccli, author: it.song.author, chosen: true }
      if (!it.lyrics) return { ...base, title: it.song.title || base.title, action: 'song-nowords', ccli: it.song.ccli, author: it.song.author, chosen: true }
      const codes = it.arrangement || parseSections(it.lyrics).map((s) => s.code).join(' ')
      return { ...base, title: it.song.title || base.title, action: 'song-new', sections: codes, ccli: it.song.ccli, author: it.song.author, chosen: true }
    }
    const refs = findBibleRefs(`${it.title}\n${it.description}`, bible ? (s) => bible.parse(s) : undefined)
    if (refs.length) {
      if (!bible) return { ...base, action: 'skip', skip: 'nobible', chosen: false }
      return { ...base, action: 'bible', verses: refs.map((r) => ({ label: bible.label(r.ref), ref: r.ref })), chosen: true }
    }
    // A plain item (welcome, announcements, offering) becomes a typed slide. Ticked only when
    // the plan has notes for it, so an item that is just a cue ("Prayer") is not shown by surprise.
    if (it.itemType === 'item' && it.title) return { ...base, action: 'text', chosen: !!textOfNotes(it.description) }
    const skip = it.itemType === 'header' ? 'header' : it.itemType === 'media' ? 'media' : it.title ? 'item' : 'empty'
    return { ...base, action: 'skip', skip, chosen: false }
  })
  const prev = args.previousServiceId
    ? (db.prepare('SELECT id, name FROM services WHERE id = ?').get(args.previousServiceId) as { id: number; name: string } | undefined)
    : undefined
  return {
    id: args.id,
    planId: plan.id,
    serviceTypeId: plan.serviceTypeId,
    listName: planListName(plan, args.serviceTypeName),
    date: plan.sortDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '',
    replaces: prev ? { id: prev.id, name: prev.name } : null,
    bibleId: bible?.id ?? null,
    bibleName: bible?.name ?? '',
    items: out
  }
}

/**
 * Make (or update) the Zamar list for a previewed plan. New songs go in one batch,
 * so "Undo" in Bring in removes them again. Existing songs are never changed.
 */
export function commitPreview(db: DatabaseSync, preview: PcoPreview, items: PcoPlanItem[], chosen: number[]): PcoResult {
  const pick = new Set(chosen)
  const byKey = new Map(items.map((i) => [i.key, i]))
  const rows = preview.items.filter((i) => pick.has(i.key) && i.action !== 'skip')
  const date = /^\d{4}-\d{2}-\d{2}$/.test(preview.date) ? preview.date : null
  db.exec('BEGIN')
  try {
    let serviceId: number
    const replaced = !!preview.replaces && !!db.prepare('SELECT 1 FROM services WHERE id = ?').get(preview.replaces.id)
    if (replaced) {
      serviceId = preview.replaces!.id
      db.prepare('UPDATE services SET name = ? WHERE id = ?').run(preview.listName, serviceId)
      db.prepare('DELETE FROM service_items WHERE service_id = ?').run(serviceId)
    } else {
      serviceId = createService(db, preview.listName).id
    }
    if (date) db.prepare('UPDATE services SET date = ? WHERE id = ?').run(date, serviceId)
    const fresh = rows.filter((r) => r.action === 'song-new' || r.action === 'song-nowords')
    let batchId: number | null = null
    if (fresh.length) {
      const res = db.prepare('INSERT INTO import_batches(kind, label, count) VALUES (?, ?, ?)').run('songs', `Planning Center: ${preview.listName}`, fresh.length)
      batchId = Number(res.lastInsertRowid)
    }
    let added = 0
    const needWords: string[] = []
    const add = (ref: ItemRef, title: string) => {
      addServiceItem(db, serviceId, ref, title)
      added++
    }
    for (const r of rows) {
      const src = byKey.get(r.key)
      if (r.action === 'song-match' && r.songId) {
        add({ kind: 'song', songId: r.songId }, r.songTitle ?? r.title)
      } else if ((r.action === 'song-new' || r.action === 'song-nowords') && src?.song) {
        const song = saveSong(
          db,
          {
            title: src.song.title || r.title,
            author: src.song.author,
            copyright: src.song.copyright,
            ccli: src.song.ccli,
            tags: '',
            lyrics: src.lyrics,
            arrangement: src.arrangement,
            linesPerSlide: 2
          },
          batchId
        )
        if (!src.lyrics) needWords.push(song.title)
        add({ kind: 'song', songId: song.id }, song.title)
      } else if (r.action === 'text' && src) {
        const notes = textOfNotes(src.description)
        add(cleanTextRef({ kind: 'text', title: src.title, slides: [notes ? `${src.title}\n${notes}` : src.title] }), src.title)
      } else if (r.action === 'bible' && preview.bibleId) {
        for (const v of r.verses ?? []) add({ kind: 'bible', bibleId: preview.bibleId, ref: v.ref }, v.label)
      }
    }
    db.exec('COMMIT')
    return { serviceId, name: preview.listName, added, newSongs: fresh.length, needWords, replaced }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
