// FreeShow projects (.project): FreeShow's name for a service list. The file
// is JSON, or, when the project has pictures or videos, a zip holding that
// JSON as data.json beside the media files. The JSON has the project (its
// name and the order of its items) and every show the items point at.
// Layout checked against FreeShow's own export code (src/electron/data/export.ts).

import { baseName, decodeText } from './common'
import { freeShowSlides, freeShowSong, type FsShow } from './apps'
import { MediaShelf, isZip, plainSlide, splitPassageTitle, unzipList, type BroughtList, type ListEntry } from './service-list'
import type { ParsedSong } from './common'

interface FsProjectItem {
  id?: string
  name?: string
  type?: string
}

interface FsProjectFile {
  project?: { name?: string; shows?: FsProjectItem[] }
  shows?: Record<string, FsShow | null>
}

const SONG_GROUPS = /^(verse|chorus|pre_chorus|bridge|intro|outro|tag|break)$/

/** Is this show a song (it has verses and choruses, or song details) rather than notices or a sermon? */
function isSong(show: FsShow): boolean {
  if (show.category && /song|hymn|worship|music/i.test(show.category)) return true
  const meta = show.meta ?? {}
  if (meta.CCLI || meta.ccli || meta.author || meta.artist || meta.composer) return true
  return Object.values(show.slides ?? {}).some((s) => SONG_GROUPS.test(s.globalGroup ?? ''))
}

function readJson(text: string): FsProjectFile {
  try {
    const json = JSON.parse(text.replace(/^\uFEFF/, '')) as FsProjectFile
    if (json && typeof json === 'object' && json.project && Array.isArray(json.project.shows)) return json
  } catch {
    // not JSON
  }
  throw new Error('This is not a FreeShow project file. In FreeShow, right-click the project and choose Export.')
}

/** A FreeShow project (.project) as a service list. */
export function readFreeShowProject(data: Uint8Array, fileName: string): BroughtList {
  let files: Record<string, Uint8Array> = {}
  let text: string
  if (isZip(data)) {
    try {
      files = unzipList(data)
    } catch {
      throw new Error('This FreeShow project could not be opened. It may be damaged.')
    }
    const json = Object.keys(files).find((n) => /(^|\/)data\.json$/i.test(n)) ?? Object.keys(files).find((n) => /\.json$/i.test(n))
    if (!json) throw new Error('There is no project inside this FreeShow file.')
    text = decodeText(files[json])
  } else text = decodeText(data)
  const file = readJson(text)
  const shelf = new MediaShelf(files)
  const entries: ListEntry[] = []
  const skipped: string[] = []
  const songs = new Map<string, ParsedSong>()
  for (const item of file.project!.shows!) {
    const type = item.type ?? 'show'
    const id = String(item.id ?? '')
    const itemName = String(item.name ?? '').trim()
    // Section headings only divide the list.
    if (type === 'section' || type === 'DIVIDER' || type === 'folder') continue
    if (type === 'show') {
      const show = file.shows?.[id]
      const name = (show?.name ?? itemName).trim()
      if (!show || !show.slides) {
        skipped.push(name || 'Show')
        continue
      }
      const slides = freeShowSlides(show).map(plainSlide)
      if (show.reference?.type === 'scripture' || show.category === 'scripture') {
        // Named "John 3:16-18", or "John 3:16-18 - KJV" when the name was already taken.
        const d = show.reference?.data ?? {}
        const split = splitPassageTitle(name.replace(/\s+-\s+(\S+)$/, ' $1'))
        const version = typeof d.version === 'string' && d.version.trim() ? d.version.split('+')[0].trim() : (split?.version ?? '')
        // FreeShow puts the reference on each slide too; keep only the verse words.
        const words = slides.map((s) => s.split('\n').filter((l) => !splitPassageTitle(l)).join('\n').trim()).filter(Boolean)
        if (!split && !words.length) skipped.push(name || 'Bible passage')
        else entries.push({ kind: 'bible', title: version && split && !split.version ? `${name} (${version})` : name, reference: split?.reference ?? '', version, slides: words })
        continue
      }
      if (isSong(show)) {
        try {
          const song = freeShowSong(show, name || fileName)
          const key = `${song.title}\n${song.lyrics}`
          if (!songs.has(key)) songs.set(key, song)
          entries.push({ kind: 'song', song: songs.get(key)! })
          continue
        } catch {
          // no words as a song: try it as plain slides below
        }
      }
      const typed = slides.filter(Boolean)
      if (typed.length) entries.push({ kind: 'text', title: name, slides: typed })
      else skipped.push(name || 'Show')
    } else if (type === 'image' || type === 'video' || type === 'audio') {
      // The item's id is the file's place on the FreeShow computer; the file itself is in the zip.
      const media = shelf.take(id, itemName)
      if (media) entries.push({ kind: 'media', media: itemName ? { ...media, name: itemName } : media })
      else skipped.push(itemName || baseName(id) || type)
    } else skipped.push(itemName || type)
  }
  if (!entries.length && !skipped.length) throw new Error('This FreeShow project is empty.')
  return { name: (file.project!.name ?? '').trim() || baseName(fileName), entries, skipped, backgrounds: shelf.rest() }
}
