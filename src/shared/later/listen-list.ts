// The suggestion cards: newest first, the same passage never twice, old ones go by themselves.

import type { ParsedRef } from '../reference'

export interface Suggestion {
  id: string
  /** Same passage, same key (see refKey). */
  key: string
  bibleId: string
  ref: ParsedRef
  /** "John 3:16" in the operator's Bible. */
  label: string
  /** The first words of the passage. */
  preview: string
  score: number
  /** 'said': the preacher said where; 'quote': the words sounded like this verse; 'relative': "the next verse". */
  how: 'said' | 'quote' | 'relative'
  /** The words heard that led to it. */
  heard: string
  /** When it was first heard, and last heard again (ms). */
  at: number
  seen: number
  /** The operator showed it or added it to the list. */
  used?: boolean
}

export const LIST_MAX = 8
/** A suggestion goes away this long after it was last heard, unless it was used. */
export const KEEP_MS = 4 * 60_000
/** A suggestion used by the operator stays a little longer, so the next verse is easy. */
export const KEEP_USED_MS = 10 * 60_000

function covers(wide: ParsedRef, narrow: ParsedRef): boolean {
  return wide.book === narrow.book && wide.chapter === narrow.chapter && wide.verseStart === undefined && narrow.verseStart !== undefined
}

/**
 * Add what was just heard. A passage already on a card only refreshes that card
 * (cards never jump around under the operator's mouse). A chapter heard just before
 * its verse ("John 3 ... verse 16") is replaced by the verse in the same place.
 */
export function mergeSuggestions(list: Suggestion[], incoming: Suggestion[], now: number): Suggestion[] {
  let out = list.slice()
  for (const s of incoming) {
    const same = out.findIndex((x) => x.key === s.key)
    if (same >= 0) {
      out[same] = { ...out[same], seen: now, score: Math.max(out[same].score, s.score), how: out[same].how === 'quote' ? s.how : out[same].how }
      continue
    }
    // A quote of a verse inside a passage already offered adds nothing.
    if (s.how === 'quote' && out.some((x) => x.ref.book === s.ref.book && x.ref.chapter === s.ref.chapter && inside(s.ref, x.ref))) continue
    const wide = out.findIndex((x) => !x.used && covers(x.ref, s.ref) && now - x.seen < 30_000)
    if (wide >= 0) {
      out[wide] = { ...s, at: now, seen: now }
      continue
    }
    // Heard the verse a moment ago, now just its chapter again: nothing new.
    if (out.some((x) => covers(s.ref, x.ref) && now - x.seen < 30_000)) continue
    out = [{ ...s, at: now, seen: now }, ...out]
  }
  return pruneSuggestions(out, now)
}

function inside(v: ParsedRef, range: ParsedRef): boolean {
  if (range.verseStart === undefined) return range.chapterEnd === undefined
  if (v.verseStart === undefined || range.chapterEnd !== undefined) return false
  const end = range.verseEnd ?? range.verseStart
  return v.verseStart >= range.verseStart && v.verseStart <= end
}

/** Drop old cards and keep at most LIST_MAX. */
export function pruneSuggestions(list: Suggestion[], now: number): Suggestion[] {
  return list.filter((s) => now - s.seen < (s.used ? KEEP_USED_MS : KEEP_MS)).slice(0, LIST_MAX)
}
