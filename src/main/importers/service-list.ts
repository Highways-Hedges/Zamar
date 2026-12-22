// A service list brought in from another program (OpenLP, FreeShow,
// ProPresenter, EasyWorship), in one shape for all of them: songs, Bible
// passages, pictures and videos, and typed slides, in the order of the
// service. Each program has its own reader that fills this in; the import
// flow (src/main/import.ts) turns it into a Zamar service list.

import { unzipSync } from 'fflate'
import { mediaKindOf } from '../../shared/media'
import { parseReference } from '../../shared/reference'
import type { MediaKind } from '../../shared/types'
import type { ParsedSong } from './common'

/** A picture, video or sound file that came inside the other program's file. */
export interface ListMedia {
  /** Name to show, without the extension. */
  name: string
  ext: string
  kind: MediaKind
  data: Uint8Array
}

export type ListEntry =
  | { kind: 'song'; song: ParsedSong }
  | {
      kind: 'bible'
      /** As the other program showed it, e.g. "John 3:16-17 (KJV)". */
      title: string
      /** Just the reference, e.g. "John 3:16-17". Empty when it could not be told apart. */
      reference: string
      /** The Bible version's short name, e.g. "KJV". May be empty. */
      version: string
      /** The verses as the other program's slides, used when this church has no matching Bible in Zamar. */
      slides: string[]
    }
  | { kind: 'media'; media: ListMedia }
  | { kind: 'text'; title: string; slides: string[] }
  /** A PowerPoint (or Keynote, OpenDocument, PDF) file that was saved inside the service file. */
  | { kind: 'slides'; title: string; file: ListFile }

/** A slide show file that came inside the other program's file. */
export interface ListFile {
  /** Its file name, e.g. "Sermon.pptx". */
  name: string
  ext: string
  data: Uint8Array
}

/** Slide show files Zamar can bring in (the same kinds as "PowerPoint, Keynote or PDF"). */
export const SLIDE_FILE = /\.(pptx|ppsx|ppt|pps|odp|key|pdf)$/i

export interface BroughtList {
  name: string
  entries: ListEntry[]
  /** Items that could not come along, by name. */
  skipped: string[]
  /** Background pictures and videos found in the file that are not items of their own. */
  backgrounds: ListMedia[]
}

/** Files over this size are left out instead of being held in memory: 400 MB. */
export const MAX_LIST_MEDIA = 400 * 1024 * 1024

export function fileBase(p: string): string {
  return p.replace(/^.*[\\/]/, '')
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/** Open a zip, leaving out Mac housekeeping files and anything too big to hold in memory. */
export function unzipList(data: Uint8Array): Record<string, Uint8Array> {
  const files = unzipSync(data, { filter: (f) => f.originalSize <= MAX_LIST_MEDIA })
  const out: Record<string, Uint8Array> = {}
  for (const [name, bytes] of Object.entries(files)) {
    if (name.startsWith('__MACOSX') || name.endsWith('/') || /(^|\/)\.DS_Store$/.test(name)) continue
    out[name] = bytes
  }
  return out
}

export function isZip(data: Uint8Array): boolean {
  return data.length > 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 3 || data[2] === 5) && (data[3] === 4 || data[3] === 6)
}

const HASH_TAIL = /__-?\d+$/

/** The pictures, videos and sounds among a zip's files, found by file name. */
export class MediaShelf {
  private byName = new Map<string, string>()
  private taken = new Set<string>()

  constructor(private files: Record<string, Uint8Array>) {
    for (const name of Object.keys(files)) {
      if (!mediaKindOf(name)) continue
      const base = fileBase(name).toLowerCase()
      if (!this.byName.has(base)) this.byName.set(base, name)
      const bare = stripExt(base)
      if (!this.byName.has(bare)) this.byName.set(bare, name)
      // FreeShow adds "__" and a number to each file name: "sunrise__-12345.jpg".
      const plain = bare.replace(HASH_TAIL, '')
      if (plain !== bare && !this.byName.has(plain)) this.byName.set(plain, name)
    }
  }

  /** The media file with one of these names (a path, a file name, or a name without its extension). */
  take(...names: (string | undefined | null)[]): ListMedia | null {
    for (const n of names) {
      if (!n) continue
      const base = fileBase(String(n)).toLowerCase()
      const found = this.byName.get(base) ?? this.byName.get(stripExt(base))
      if (found) {
        this.taken.add(found)
        return this.media(found)
      }
    }
    return null
  }

  private media(zipName: string, showName?: string): ListMedia {
    const base = fileBase(zipName)
    return { name: (showName ?? stripExt(base).replace(HASH_TAIL, '')).replace(/_+/g, ' ').trim() || base, ext: (base.split('.').pop() ?? '').toLowerCase(), kind: mediaKindOf(base)!, data: this.files[zipName] }
  }

  /** Pictures and videos nothing asked for by name: the backgrounds. Sounds are left out. */
  rest(): ListMedia[] {
    return [...new Set(this.byName.values())]
      .filter((n) => !this.taken.has(n) && mediaKindOf(n) !== 'audio' && this.files[n].length > 0)
      .map((n) => this.media(n))
  }
}

/** Formatting marks other programs leave in verse text: OpenLP's {su}3{/su}, HTML tags, &nbsp;. */
export function plainSlide(text: string): string {
  return text
    .replace(/\{su\}\s*([^{}]*?)\s*\{\/su\}/gi, '$1 ')
    .replace(/\{\/?[a-z0-9]+\}/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .split(/\r?\n|\u2028|\u2029/)
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Split a passage title such as "John 3:16-17 (KJV)", "John 3:16-17 KJV" or
 * "1 Cor 13:4-7, NIV" into its reference and version. Null when the words
 * before the version are not a Bible reference.
 */
export function splitPassageTitle(title: string): { reference: string; version: string } | null {
  const t = title.replace(/\s+/g, ' ').trim()
  if (!t || t.length > 120) return null
  const bracket = t.match(/^(.*?)[\s,]*[([]([^)\]]{1,40})[)\]]$/)
  if (bracket && parseReference(bracket[1].trim())) return { reference: bracket[1].trim(), version: bracket[2].split(/[,;/]/)[0].trim() }
  if (parseReference(t)) return { reference: t, version: '' }
  // "John 3:16 KJV" or "John 3:16, KJV, NIV": peel words off the end until a reference is left.
  const words = t.split(' ')
  for (let cut = 1; cut <= Math.min(5, words.length - 1); cut++) {
    const reference = words.slice(0, -cut).join(' ').replace(/[,;]+$/, '').trim()
    if (/\d/.test(reference) && parseReference(reference)) {
      const version = words.slice(-cut).join(' ').split(/[,;/]/)[0].replace(/^[-–\s]+/, '').trim()
      return { reference, version }
    }
  }
  return null
}

/** Is this title a passage with a verse number, e.g. "John 3:16 (NIV)"? Used when a program does not say what an item is. */
export function looksLikePassage(title: string): { reference: string; version: string } | null {
  const split = splitPassageTitle(title)
  if (!split) return null
  const ref = parseReference(split.reference)
  // "Psalm 23" may be a song; "Psalm 23:1-6" is a passage.
  return ref && ref.verseStart !== undefined && /\d\s*[:.,]\s*\d/.test(split.reference) ? split : null
}

/** The songs of a list, each once, in the order they first appear. */
export function listSongs(list: BroughtList): ParsedSong[] {
  const out: ParsedSong[] = []
  for (const e of list.entries) if (e.kind === 'song' && !out.includes(e.song)) out.push(e.song)
  return out
}
