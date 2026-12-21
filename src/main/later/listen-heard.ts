// From words heard to suggestion cards: references said, then verses quoted.
// Runs in the main process because it needs the Bible's word index; it is quick
// (a few small lookups per piece of speech, every few seconds).

import type { BibleStore } from '../bibles'
import type { HeardInput, HeardSuggestion } from '../../shared/later/listen'
import { SENSITIVITY_MIN, spotTokens, tokenize } from '../../shared/later/listen-spot'
import { bestQuote, plainWords, quoteQuery } from '../../shared/later/listen-quote'
import type { ParsedRef } from '../../shared/reference'

/** How many words of the passage a card shows. */
const PREVIEW_CHARS = 110
/** How many of the last words are compared with verses. */
const QUOTE_WORDS = 20

export function heardSuggestions(bibles: BibleStore, input: HeardInput): HeardSuggestion[] {
  const id = input.bibleId
  const opts = bibles.parseOptions(id)
  if (!opts || !input.text.trim()) return []
  const min = SENSITIVITY_MIN[input.sensitivity] ?? SENSITIVITY_MIN.normal
  const before = tokenize(input.before)
  const all = tokenize(`${input.before} ${input.text}`)
  // References that end in the new words (earlier ones were already offered).
  const spots = spotTokens(all, { ...opts, last: input.last }).filter((s) => s.end > before.length && s.score >= min)
  const out: HeardSuggestion[] = []
  for (const s of spots) {
    const card = makeCard(bibles, id, s.ref, s.score, s.how, all.slice(s.start, s.end).map((t) => t.w).join(' '))
    if (card) out.push(card)
  }
  if (out.length) return out

  // No reference: maybe a verse was quoted.
  const spoken = plainWords(`${input.before} ${input.text}`).slice(-QUOTE_WORDS)
  if (plainWords(input.text).length < 3) return out
  const query = quoteQuery(spoken)
  if (!query) return out
  const candidates = bibles.searchAny(id, query, 30).map((v) => ({ ref: { book: v.book, chapter: v.chapter, verseStart: v.verse }, text: v.text }))
  const hit = bestQuote(spoken, candidates)
  if (hit && hit.score >= min) {
    const card = makeCard(bibles, id, hit.ref, hit.score, 'quote', spoken.slice(-12).join(' '))
    if (card) out.push(card)
  }
  return out
}

function makeCard(bibles: BibleStore, id: string, ref: ParsedRef, score: number, how: HeardSuggestion['how'], heard: string): HeardSuggestion | null {
  const verses = bibles.verses(id, ref)
  if (!verses.length) return null
  const text = verses.map((v) => v.text).join(' ')
  return {
    bibleId: id,
    ref,
    label: bibles.label(id, ref),
    preview: text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS).replace(/\s+\S*$/, '') + '…' : text,
    score,
    how,
    heard
  }
}
