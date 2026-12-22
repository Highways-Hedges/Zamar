// ProPresenter 6 playlists (.pro6plx; ProPresenter 5 wrote .pro5plx the same
// way): a zip holding the playlist itself (an XML file ending in .pro6pl),
// the .pro6 document of every presentation in it, and their pictures and
// videos. The XML, as ProPresenter users have published it:
//   <RVPlaylistDocument>
//     <RVPlaylistNode displayName="root" type="0"> <array rvXMLIvarName="children">
//       <RVPlaylistNode displayName="Sunday" type="3"> <array rvXMLIvarName="children">
//         <RVDocumentCue displayName="Amazing Grace" filePath="…%5CAmazing%20Grace.pro6"/>
//         <RVHeaderCue displayName="Worship"/>
//         <RVMediaCue displayName="Welcome"> <RVVideoElement source="file:///…/Welcome.mp4"/> </RVMediaCue>
// Folders are playlist nodes that hold other playlist nodes. This reader only
// relies on the names above; anything else with a file to play is treated as
// a picture or video.

import { mediaKindOf } from '../../shared/media'
import { baseName, decodeText, parseXmlTree, type ParsedSong, type XNode } from './common'
import { parseProPresenter, proPresenterCategory, proPresenterSlides } from './apps'
import { MediaShelf, fileBase, looksLikePassage, splitPassageTitle, unzipList, type BroughtList, type ListEntry, type ListMedia } from './service-list'

const isDoc = (s: string) => /\.pro[456]$/i.test(s.trim())

function decodePath(s: string): string {
  const p = s.trim().replace(/^file:\/\/[^/]*/i, '')
  try {
    return decodeURIComponent(p)
  } catch {
    return p
  }
}

interface RawItem {
  name: string
  /** A presentation: where its document was on the ProPresenter computer. */
  doc?: string
  /** A media item: the files it plays. */
  media?: string[]
}

/** Every file a media cue names: its own attributes and those of the elements inside it. */
function mediaPaths(n: XNode, out: string[] = []): string[] {
  for (const v of Object.values(n.attrs)) {
    const p = decodePath(v)
    if (/[\\/.]/.test(v) && mediaKindOf(p)) out.push(p)
  }
  for (const c of n.children) mediaPaths(c, out)
  return out
}

/** The cues directly inside a playlist node, in order. */
function cuesOf(node: XNode): XNode[] {
  const arrays = node.children.filter((c) => c.name === 'array' && (c.attrs.rvXMLIvarName ?? 'children') === 'children')
  return (arrays.length ? arrays.flatMap((a) => a.children) : node.children).filter((c) => c.name !== 'array')
}

/** The first playlist that has items, looking through folders of playlists. */
function findPlaylist(node: XNode, depth = 0): { name: string; items: RawItem[] } | null {
  if (depth > 12) return null
  const cues = cuesOf(node)
  const own = cues.filter((c) => c.name !== 'RVPlaylistNode')
  if (node.name === 'RVPlaylistNode' && own.length) {
    const items: RawItem[] = []
    for (const c of own) {
      const name = (c.attrs.displayName ?? '').trim()
      if (c.name === 'RVHeaderCue') continue
      const path = c.attrs.filePath ? decodePath(c.attrs.filePath) : ''
      if (c.name === 'RVDocumentCue' || isDoc(path)) items.push({ name, doc: path || undefined })
      else {
        const media = mediaPaths(c)
        if (media.length || name) items.push({ name, media })
      }
    }
    if (items.length) return { name: (node.attrs.displayName ?? '').trim(), items }
  }
  for (const k of node.name === 'RVPlaylistNode' ? cues : node.children) {
    const found = findPlaylist(k, depth + 1)
    if (found) return found
  }
  return null
}

/** One ProPresenter 6 document as a list entry: a Bible passage when it is one, else a song. */
function docEntry(xml: string, fileName: string, itemName: string): ListEntry {
  const isBible = /^(bible|scripture)$/i.test(proPresenterCategory(xml))
  const names = [itemName, baseName(fileName), baseName(fileName).replace(/_/g, ':')]
  const passage = names.map(looksLikePassage).find(Boolean) ?? (isBible ? names.map(splitPassageTitle).find(Boolean) : null)
  if (passage || isBible) {
    // ProPresenter puts the reference in a text box of its own on each slide; keep only the verse words.
    const slides = proPresenterSlides(xml)
      .map((s) => s.split('\n').filter((l) => !looksLikePassage(l)).join('\n').trim())
      .filter(Boolean)
    const title = itemName || baseName(fileName)
    if (passage || slides.length) {
      return {
        kind: 'bible',
        title: passage?.version && !title.includes(passage.version) ? `${title} (${passage.version})` : title,
        reference: passage?.reference ?? '',
        version: passage?.version ?? '',
        slides
      }
    }
  }
  return { kind: 'song', song: parseProPresenter(xml, fileName) }
}

/** A ProPresenter 6 (or 5) playlist bundle as a service list. */
export function readPro6Playlist(data: Uint8Array, fileName: string): BroughtList {
  let files: Record<string, Uint8Array>
  try {
    files = unzipList(data)
  } catch {
    throw new Error('This ProPresenter playlist could not be opened. It may be damaged.')
  }
  const names = Object.keys(files)
  const listName = names.find((n) => /\.pro[456]pl$/i.test(n))
  let list: { name: string; items: RawItem[] } | null = null
  if (listName) {
    try {
      list = findPlaylist(parseXmlTree(decodeText(files[listName])))
    } catch {
      list = null
    }
  }
  const docs = new Map<string, string>()
  for (const n of names) if (isDoc(n)) docs.set(fileBase(n).toLowerCase(), n)
  if (!list && !docs.size) throw new Error('There is no playlist inside this ProPresenter file. In ProPresenter 6, choose File, Export, Playlist and tick “Include media”.')
  // No list that Zamar understands: the presentations in the order the file holds them.
  const items: RawItem[] = list?.items ?? [...docs.values()].map((n) => ({ name: baseName(n), doc: n }))
  const shelf = new MediaShelf(files)
  const entries: ListEntry[] = []
  const skipped: string[] = []
  const songs = new Map<string, ParsedSong>()
  for (const it of items) {
    if (it.media) {
      // The same file may be named twice (its full path and a shorter one): keep it once.
      const found = it.media
        .map((m) => shelf.take(m))
        .filter((m): m is ListMedia => !!m)
        .filter((m, i, all) => all.findIndex((x) => x.data === m.data) === i)
      if (found.length) for (const media of found) entries.push({ kind: 'media', media: found.length === 1 && it.name ? { ...media, name: it.name } : media })
      else skipped.push(it.name || 'Media')
      continue
    }
    const wanted = it.doc ? fileBase(it.doc).toLowerCase() : ''
    const zipName = docs.get(wanted) ?? ['.pro6', '.pro5', '.pro4'].map((e) => docs.get(`${it.name}${e}`.toLowerCase())).find(Boolean)
    if (!zipName) {
      skipped.push(it.name || (it.doc ? baseName(it.doc) : 'Item'))
      continue
    }
    try {
      const entry = docEntry(decodeText(files[zipName]), zipName, it.name)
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
