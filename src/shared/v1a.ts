// Version 1 leftovers for running the service live: typed announcement and
// blank slides, rehearse mode, finding songs by tag, saved looks (with text
// outlines and a white logo), clearing only the background, fixing a typo
// for today only and a message for the singers' screen only.
// Types and logic that need no computer access, so they can be tested.

import { keepChords } from './chords'
import type { SlideContent, Slide, Theme } from './types'

// ---------------------------------------------------------------- typed slides

/** Words typed straight into the service list: an announcement, or a blank slide when every slide is empty. */
export interface TextItemRef {
  kind: 'text'
  title: string
  /** One entry per slide. An empty string is a blank slide (background and logo only). */
  slides: string[]
}

export const MAX_TEXT_SLIDES = 50
export const MAX_TEXT_LENGTH = 2000

/** Tidy what was typed: trims, keeps at least one slide, caps the sizes. */
export function cleanTextRef(raw: unknown): TextItemRef {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TextItemRef>
  const slides = (Array.isArray(r.slides) ? r.slides : [])
    .slice(0, MAX_TEXT_SLIDES)
    .map((s) =>
      String(s ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+$/gm, '')
        .replace(/^\n+|\n+$/g, '')
        .slice(0, MAX_TEXT_LENGTH)
    )
  return { kind: 'text', title: String(r.title ?? '').trim().slice(0, 120), slides: slides.length ? slides : [''] }
}

export function isBlankText(ref: TextItemRef): boolean {
  return ref.slides.every((s) => !s.trim())
}

/** The title shown in the list: what was typed, else the first line, else "Blank". */
export function textTitle(ref: TextItemRef, blankName: string, fallback: string): string {
  if (ref.title) return ref.title
  if (isBlankText(ref)) return blankName
  const first = ref.slides.map((s) => s.split('\n').find((l) => l.trim())).find(Boolean)
  return first ? first.trim().slice(0, 60) : fallback
}

/** The slides a typed item shows. Words use the song layout so every screen already knows how to draw them. */
export function textSlides(ref: TextItemRef, label: (n: number) => string): Slide[] {
  return ref.slides.map((text, i) => ({ label: label(i + 1), content: { kind: 'song', text } as SlideContent }))
}

// ---------------------------------------------------------------- songs by tag

/** Tags as typed on a song ("hymn, Christmas; communion") → tidy lower-case list. */
export function splitTags(tags: string): string[] {
  const out: string[] = []
  for (const raw of String(tags ?? '').split(/[,;#\n]+/)) {
    const t = raw.trim().replace(/\s+/g, ' ').toLowerCase()
    if (t && !out.includes(t)) out.push(t)
  }
  return out
}

/**
 * A search can ask for tags: "#christmas", "#communion joy" or "tag:hymn".
 * Returns the tags asked for and the words left to search for.
 */
export function parseSongQuery(q: string): { tags: string[]; words: string } {
  const tags: string[] = []
  // A tag can have spaces when it is quoted: #"good friday".
  const rest = String(q ?? '').replace(/(?:^|\s)(?:#|tag:)(?:"([^"]+)"|([^\s#]+))/gi, (_m, quoted: string | undefined, plain: string | undefined) => {
    const t = (quoted ?? plain ?? '').trim().toLowerCase()
    if (t && !tags.includes(t)) tags.push(t)
    return ' '
  })
  return { tags, words: rest.replace(/\s+/g, ' ').trim() }
}

/** Does a song with these tags have every tag asked for? A tag matches when it starts with what was typed ("#christ" finds "christmas"). */
export function hasTags(songTags: string, wanted: string[]): boolean {
  if (!wanted.length) return true
  const mine = splitTags(songTags)
  return wanted.every((w) => mine.some((t) => t === w || t.startsWith(w)))
}

const SONG_NUMBER_TAG = /^\p{L}[\p{L}\p{N}-]{0,7} \d{1,4}[a-z]?$/u

/** Every tag used in the library with how many songs carry it, most used first. */
export function countTags(all: string[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  // A song's number in its songbook ("sda 108") is a tag too, but one per song: not a tag to pick from.
  for (const tags of all) for (const t of splitTags(tags)) if (!SONG_NUMBER_TAG.test(t)) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

// ---------------------------------------------------------------- saved looks

/** A look the church saved: colours, font, background, outline, logo colour. */
export interface SavedLook {
  id: string
  name: string
  theme: Theme
}

export const MAX_LOOKS = 40

export function cleanLooks(raw: unknown): SavedLook[] {
  if (!Array.isArray(raw)) return []
  const out: SavedLook[] = []
  for (const l of raw) {
    if (!l || typeof l !== 'object') continue
    const x = l as Partial<SavedLook>
    if (typeof x.id !== 'string' || !x.id || !x.theme || typeof x.theme !== 'object') continue
    if (out.some((o) => o.id === x.id)) continue
    out.push({ id: x.id, name: String(x.name ?? '').trim().slice(0, 60) || 'Look', theme: x.theme as Theme })
    if (out.length >= MAX_LOOKS) break
  }
  return out
}

/** A name not used yet: "Christmas", then "Christmas (2)". */
export function uniqueLookName(looks: SavedLook[], wanted: string): string {
  const base = wanted.trim().slice(0, 60) || 'Look'
  const taken = new Set(looks.map((l) => l.name.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`
}

/** 0 to 8: thickness of the outline round the words, at 1080 lines. */
export function cleanOutline(n: unknown): number {
  return Math.max(0, Math.min(8, Math.round(Number(n) || 0)))
}

/**
 * An outline drawn with shadows all round each letter. Works on every screen,
 * unlike text-stroke, and never eats into the letters.
 */
export function outlineShadow(width: number, color: string): string {
  if (width <= 0) return ''
  const steps = 16
  const parts: string[] = []
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    parts.push(`${(Math.cos(a) * width).toFixed(2)}px ${(Math.sin(a) * width).toFixed(2)}px 0 ${color}`)
  }
  return parts.join(', ')
}

/** CSS filter that turns any logo into plain white, for dark backgrounds. */
export const WHITE_LOGO_FILTER = 'brightness(0) invert(1)'

// ---------------------------------------------------------------- clear only the background

/** The look with no picture or video behind the words: its plain colour stays. */
export function withoutBackground(theme: Theme): Theme {
  return { ...theme, backgroundImage: null, backgroundVideo: null }
}

/** A full-screen picture or video is the background too: it goes, a sound keeps playing. */
export function slideWithoutBackground(slide: SlideContent | null): SlideContent | null {
  return slide && (slide.kind === 'image' || slide.kind === 'video') ? null : slide
}

// ---------------------------------------------------------------- fix a typo for today only

/** A fix that lasts until midnight: on this song, these words become those. */
export interface TodayFix {
  songId: number
  from: string
  to: string
  /** Local date, yyyy-mm-dd: the day the fix is for. */
  day: string
}

export function localDay(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** Today's fixes only, at most 200. */
export function cleanFixes(raw: unknown, today: string): TodayFix[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((f): f is TodayFix => !!f && typeof f === 'object' && Number.isFinite((f as TodayFix).songId) && typeof (f as TodayFix).from === 'string' && typeof (f as TodayFix).to === 'string')
    .filter((f) => f.day === today)
    .slice(-200)
}

/** Add a fix; a later fix of the same words replaces the earlier one, and a fix of a fixed slide chains back to the song's own words. */
export function addFix(fixes: TodayFix[], fix: TodayFix): TodayFix[] {
  const earlier = fixes.find((f) => f.songId === fix.songId && f.day === fix.day && f.to === fix.from)
  const from = earlier ? earlier.from : fix.from
  const rest = fixes.filter((f) => !(f.songId === fix.songId && f.day === fix.day && f.from === from))
  return from === fix.to ? rest : [...rest, { ...fix, from }]
}

const norm = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .trim()

/** Use today's fixes on a song's slides. */
export function applyFixes(slides: Slide[], songId: number, fixes: TodayFix[]): Slide[] {
  const mine = fixes.filter((f) => f.songId === songId)
  if (!mine.length) return slides
  return slides.map((s) => {
    if (s.content.kind !== 'song') return s
    const text = norm(s.content.text)
    const fix = mine.find((f) => norm(f.from) === text)
    if (!fix) return s
    const to = norm(fix.to)
    // The band's chords stay on every line the fix did not change.
    return { ...s, content: { ...s.content, text: to, ...(s.content.chords ? { chords: keepChords(s.content.chords, to) } : {}) } }
  })
}

// ---------------------------------------------------------------- what the operator window can call

export interface TagCount {
  tag: string
  count: number
}

export interface V1aApi {
  /** Every tag on any song, most used first. */
  songTags(): Promise<TagCount[]>
  looks: {
    list(): Promise<SavedLook[]>
    /** Save the current look under a name. */
    saveCurrent(name: string): Promise<SavedLook[]>
    /** Put the current look into a saved one. */
    overwrite(id: string): Promise<SavedLook[]>
    /** Make a saved look the current one, for everything. */
    apply(id: string): Promise<Theme>
    rename(id: string, name: string): Promise<SavedLook[]>
    remove(id: string): Promise<SavedLook[]>
    onChange(cb: (looks: SavedLook[]) => void): () => void
  }
  /** Rehearse: the operator practises while the big screen keeps what it had. */
  setRehearse(on: boolean): Promise<void>
  /** Hide only the background picture or video; words stay. */
  setNoBackground(on: boolean): Promise<void>
  /** Fix the words on screen for today only; the song is left as it is. */
  fixToday(newText: string): Promise<boolean>
  /** Put back the song's own words on the slide on screen. */
  unfixToday(): Promise<boolean>
  services: {
    /** Add typed words or a blank slide to a list, after the item with id `after` (or at the end). */
    addText(serviceId: number, ref: TextItemRef, after: number | null): Promise<import('./types').ServiceItem[]>
    /** Change a typed item's words. */
    editText(itemId: number, ref: TextItemRef): Promise<import('./types').ServiceItem[]>
    /** Use a saved look for one item in the list ('' = the usual look). */
    useLook(itemId: number, lookId: string): Promise<import('./types').ServiceItem[]>
  }
}
