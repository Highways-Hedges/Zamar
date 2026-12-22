// ProPresenter 7 playlists (.proPlaylist): a zip holding the playlist itself
// (a protocol buffer in a file called "data"), the .pro file of every
// presentation in it, and their pictures and videos. Field numbers come from
// the layout ProPresenter users have published (greyshirtguy/ProPresenter7-Proto):
//   PlaylistDocument: 3 root playlist
//   Playlist: 2 name, 9 children, 12 {1 playlists}, 13 {1 items}
//   PlaylistItem: 2 name, 3 header, 4 presentation {1 file}, 5 cue (media),
//                 6 Planning Center {2 item}, 8 placeholder {1 item}
// A presentation made from ProPresenter's Bible panel carries its reference
// (see pro7Passage), so it comes in as a Bible passage instead of a song.

import { mediaKindOf } from '../../shared/media'
import { baseName, type ParsedSong } from './common'
import { all, findStrings, first, parsePro7, pro7Passage, pro7SlideTexts, str, tryFields, type PbField } from './pro7'
import { MediaShelf, fileBase, looksLikePassage, unzipList, type BroughtList, type ListEntry, type ListMedia } from './service-list'

function decodePath(s: string): string {
  const p = s.replace(/^file:\/\/[^/]*/i, '')
  try {
    return decodeURIComponent(p)
  } catch {
    return p
  }
}

const isPro = (s: string) => /\.pro$/i.test(s.trim())
const isMedia = (s: string) => !!mediaKindOf(decodePath(s.trim())) && /[\\/.]/.test(s)

interface RawItem {
  name: string
  /** A presentation: where its .pro file was on the ProPresenter computer. */
  pro?: string
  /** A media item: the files it plays. */
  media?: string[]
  header?: boolean
}

function itemOf(bytes: Uint8Array, depth = 0): RawItem | null {
  const f = tryFields(bytes)
  if (!f || depth > 4) return null
  const name = str(first(f, 2)).trim()
  const pres = first(f, 4)
  if (pres?.bytes) {
    const file = findStrings(pres.bytes, isPro)[0]
    return { name, pro: file ? decodePath(file) : undefined }
  }
  const cue = first(f, 5)
  if (cue?.bytes) return { name, media: findStrings(cue.bytes, isMedia).map(decodePath) }
  // Planning Center items and placeholders wrap the real item.
  const linked = first(tryFields(first(f, 6)?.bytes), 2) ?? first(tryFields(first(f, 8)?.bytes), 1)
  if (linked?.bytes) {
    const inner = itemOf(linked.bytes, depth + 1)
    if (inner) return { ...inner, name: inner.name || name }
  }
  if (first(f, 3)) return { name, header: true }
  return name ? { name } : null
}

/** The first playlist that has items, looking through folders of playlists. */
function findPlaylist(node: PbField[] | null, depth = 0): { name: string; items: RawItem[] } | null {
  if (!node || depth > 12) return null
  const items = all(tryFields(first(node, 13)?.bytes), 1)
  if (items.length) {
    return { name: str(first(node, 2)).trim(), items: items.map((i) => itemOf(i.bytes!)).filter((i): i is RawItem => !!i) }
  }
  const kids = [...all(tryFields(first(node, 12)?.bytes), 1), ...all(node, 9)]
  for (const k of kids) {
    const found = findPlaylist(tryFields(k.bytes), depth + 1)
    if (found) return found
  }
  return null
}

/** One ProPresenter 7 file as a list entry: a Bible passage when it says so, else a song. */
function proEntry(data: Uint8Array, fileName: string, itemName: string): ListEntry {
  const passage = pro7Passage(data) ?? looksLikePassage(itemName) ?? looksLikePassage(baseName(fileName))
  if (passage) {
    // ProPresenter puts the reference on its own line of each slide; keep only the verse words.
    const slides = pro7SlideTexts(data)
      .map((s) => s.split('\n').filter((l) => !looksLikePassage(l)).join('\n').trim())
      .filter(Boolean)
    const title = itemName || baseName(fileName)
    return { kind: 'bible', title: passage.version && !title.includes(passage.version) ? `${title} (${passage.version})` : title, reference: passage.reference, version: passage.version, slides }
  }
  return { kind: 'song', song: parsePro7(data, fileName) }
}

/** A ProPresenter 7 playlist (.proPlaylist) as a service list. */
export function readProPlaylist(data: Uint8Array, fileName: string): BroughtList {
  let files: Record<string, Uint8Array>
  try {
    files = unzipList(data)
  } catch {
    throw new Error('This ProPresenter playlist could not be opened. It may be damaged.')
  }
  const names = Object.keys(files)
  const dataName = names.find((n) => fileBase(n).toLowerCase() === 'data') ?? names.find((n) => !/\.[a-z0-9]{2,12}$/i.test(fileBase(n)))
  const list = dataName ? findPlaylist(tryFields(first(tryFields(files[dataName]), 3)?.bytes)) : null
  const pros = new Map<string, string>()
  for (const n of names) if (isPro(n)) pros.set(fileBase(n).toLowerCase(), n)
  if (!list && !pros.size) throw new Error('There is no playlist inside this ProPresenter file. In ProPresenter, right-click the playlist and choose Export.')
  // No list that Zamar understands: the presentations in the order the file holds them.
  const items: RawItem[] = list?.items ?? [...pros.values()].map((n) => ({ name: baseName(n), pro: n }))
  const shelf = new MediaShelf(files)
  const entries: ListEntry[] = []
  const skipped: string[] = []
  const songs = new Map<string, ParsedSong>()
  for (const it of items) {
    if (it.header) continue
    if (it.media) {
      // The same file is named twice (its full path and a shorter one): keep it once.
      const found = it.media
        .map((m) => shelf.take(m))
        .filter((m): m is ListMedia => !!m)
        .filter((m, i, all) => all.findIndex((x) => x.data === m.data) === i)
      if (found.length) for (const media of found) entries.push({ kind: 'media', media: found.length === 1 && it.name ? { ...media, name: it.name } : media })
      else skipped.push(it.name || 'Media')
      continue
    }
    const zipName = it.pro ? pros.get(fileBase(it.pro).toLowerCase()) : pros.get(`${it.name}.pro`.toLowerCase())
    if (!zipName) {
      skipped.push(it.name || (it.pro ? baseName(it.pro) : 'Item'))
      continue
    }
    try {
      const entry = proEntry(files[zipName], zipName, it.name)
      if (entry.kind === 'song') {
        const key = `${entry.song.title}\n${entry.song.lyrics}`
        if (!songs.has(key)) songs.set(key, entry.song)
        entries.push({ kind: 'song', song: songs.get(key)! })
      } else entries.push(entry)
    } catch {
      // No words: a presentation of pictures or videos only.
      skipped.push(it.name || baseName(zipName))
    }
  }
  if (!entries.length && !skipped.length) throw new Error('This ProPresenter playlist is empty.')
  return { name: list?.name || baseName(fileName), entries, skipped, backgrounds: shelf.rest() }
}

/** The background pictures and videos inside a ProPresenter bundle (.proBundle). */
export function proBundleBackgrounds(data: Uint8Array): ListMedia[] {
  try {
    return new MediaShelf(unzipList(data)).rest()
  } catch {
    return []
  }
}
