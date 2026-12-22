// OpenLP service files (.osz): the whole service, not only its songs. An .osz
// is a zip with the list itself (service_data.osj, JSON) and, when OpenLP was
// told to include them, the pictures and videos. Each item says which part of
// OpenLP made it: songs, bibles, custom (typed slides), images, media or
// presentations (a PowerPoint, Impress or PDF file).

import { baseName, decodeText } from './common'
import { openLpServiceItems, openLpServiceSong, type OpenLpServiceItem } from './apps'
import { MediaShelf, SLIDE_FILE, fileBase, plainSlide, splitPassageTitle, unzipList, type BroughtList, type ListEntry, type ListFile } from './service-list'
import type { ParsedSong } from './common'

interface TextSlide {
  title?: string
  raw_slide?: string
}

function slidesOf(it: OpenLpServiceItem): string[] {
  return ((it.serviceitem?.data ?? []) as (TextSlide | string)[])
    .map((d) => plainSlide(typeof d === 'string' ? d : String(d?.raw_slide ?? '')))
    .filter(Boolean)
}

const baseTitle = (name: string) => (SLIDE_FILE.test(name) ? name.replace(/\.[^.]+$/, '') : name)

/** Names a picture or video of an item may have inside the zip. */
function fileNames(header: Record<string, unknown>, d: unknown): string[] {
  const out: string[] = []
  const add = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) out.push(v)
  }
  if (typeof d === 'string') add(d)
  else if (d && typeof d === 'object') {
    const o = d as Record<string, unknown>
    const ext = [o.title, o.path, o.image].map((x) => (typeof x === 'string' ? (fileBase(x).match(/\.[^.]+$/)?.[0] ?? '') : '')).find(Boolean) ?? ''
    // OpenLP 3 stores each file under its checksum.
    if (typeof o.file_hash === 'string' && o.file_hash) add(o.file_hash + ext)
    add(o.title)
    add(o.path)
    add(o.image)
  }
  add(header.stored_filename)
  if (typeof header.sha256_file_hash === 'string' && header.sha256_file_hash) add(header.sha256_file_hash)
  return out
}

/**
 * The PowerPoint (or Impress, PDF) file of a "presentations" item, when OpenLP
 * saved it inside the service file. OpenLP 2 keeps it under its own name,
 * OpenLP 3 under its checksum; every slide of the item names the same file.
 */
function slideFile(files: Record<string, Uint8Array>, header: Record<string, unknown>, rows: unknown[]): ListFile | null {
  const inZip = new Map<string, string>()
  for (const n of Object.keys(files)) {
    if (!SLIDE_FILE.test(n) || !files[n].length) continue
    const base = fileBase(n).toLowerCase()
    if (!inZip.has(base)) inZip.set(base, n)
    const bare = base.replace(/\.[^.]+$/, '')
    if (!inZip.has(bare)) inZip.set(bare, n)
  }
  if (!inZip.size) return null
  const wanted = [...rows.slice(0, 3).flatMap((d) => fileNames(header, d)), ...fileNames(header, null), typeof header.title === 'string' ? header.title : '']
  // The name to show: the first one that looks like a slide show file.
  const shown = wanted.map((w) => fileBase(w)).find((w) => SLIDE_FILE.test(w) && !/^[0-9a-f]{32,}\./i.test(w))
  for (const w of wanted) {
    if (!w) continue
    const base = fileBase(w).toLowerCase()
    const found = inZip.get(base) ?? inZip.get(base.replace(/\.[^.]+$/, ''))
    if (!found) continue
    const ext = (fileBase(found).split('.').pop() ?? '').toLowerCase()
    const name = shown ?? fileBase(found)
    return { name: SLIDE_FILE.test(name) ? name : `${name}.${ext}`, ext, data: files[found] }
  }
  return null
}

/** An OpenLP service file (.osz) as a service list. */
export function readOpenLpService(data: Uint8Array, fileName: string): BroughtList {
  let files: Record<string, Uint8Array>
  try {
    files = unzipList(data)
  } catch {
    // A bare .osj list (no zip around it).
    files = { 'service_data.osj': data }
  }
  let items: OpenLpServiceItem[]
  try {
    items = openLpServiceItems(files)
  } catch {
    throw new Error('This OpenLP service file could not be read. In OpenLP, save the service again and choose that file.')
  }
  const shelf = new MediaShelf(files)
  const entries: ListEntry[] = []
  const skipped: string[] = []
  const songs = new Map<string, ParsedSong>()
  for (const it of items) {
    const h = it.serviceitem?.header
    if (!h) continue
    const title = String(h.title ?? '').trim()
    const plugin = String(h.name ?? h.plugin ?? '').toLowerCase()
    if (plugin === 'songs') {
      const song = openLpServiceSong(it)
      if (!song) {
        skipped.push(title || 'Song')
        continue
      }
      // The same song twice in a service is one song, shown twice.
      const key = `${song.title}\n${song.lyrics}`
      if (!songs.has(key)) songs.set(key, song)
      entries.push({ kind: 'song', song: songs.get(key)! })
    } else if (plugin === 'bibles') {
      const footer = Array.isArray(h.footer) ? (h.footer as unknown[]).map(String) : []
      // The title is "John 3:16-17 KJV"; the footer's first line is the reference alone.
      const split = splitPassageTitle(title) ?? (footer[0] ? splitPassageTitle(footer[0]) : null)
      const slides = slidesOf(it)
      if (!split && !slides.length) skipped.push(title || 'Bible passage')
      else entries.push({ kind: 'bible', title: title || footer[0] || 'Bible passage', reference: split?.reference ?? '', version: split?.version ?? '', slides })
    } else if (plugin === 'custom') {
      const slides = slidesOf(it)
      if (slides.length) entries.push({ kind: 'text', title, slides })
      else skipped.push(title || 'Custom slide')
    } else if (plugin === 'images' || plugin === 'media') {
      const rows = (it.serviceitem?.data ?? []) as unknown[]
      let found = 0
      for (const d of rows.length ? rows : [null]) {
        const media = shelf.take(...fileNames(h, d), plugin === 'media' ? title : undefined)
        if (media) {
          // OpenLP 3 keeps each file under its checksum; the item still knows the file's real name.
          const real = d && typeof d === 'object' ? (d as Record<string, unknown>).title : plugin === 'media' ? title : undefined
          if (/^[0-9a-f]{32,}$/i.test(media.name) && typeof real === 'string' && real.trim()) media.name = fileBase(real).replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim() || media.name
          entries.push({ kind: 'media', media })
          found++
        }
      }
      // OpenLP only puts the files inside when "include media" was on while saving.
      if (!found) skipped.push(title || (plugin === 'images' ? 'Pictures' : 'Video'))
    } else if (plugin === 'presentations') {
      // A PowerPoint file comes along when OpenLP saved it inside the service file.
      const file = slideFile(files, h, (it.serviceitem?.data ?? []) as unknown[])
      if (file) entries.push({ kind: 'slides', title: baseTitle(title || file.name), file })
      else skipped.push(title || 'Presentation')
    } else {
      // Web pages and anything newer than this reader.
      skipped.push(title || plugin || 'Item')
    }
  }
  if (!entries.length && !skipped.length) throw new Error('This OpenLP service is empty.')
  return { name: baseName(fileName), entries, skipped, backgrounds: [] }
}

export function isOpenLpList(name: string, data: Uint8Array): boolean {
  if (/\.osz$/i.test(name)) return true
  return /\.osj$/i.test(name) && decodeText(data.subarray(0, 200)).trimStart().startsWith('[')
}
