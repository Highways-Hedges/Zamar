// Catching a verse the preacher quotes without saying where it is from.
// The last 12 to 20 words heard are looked up in the Bible's word index (any of the
// rarer words), then each candidate verse is compared word by word with what was said.
// A strong, clear match is offered as "Sounds like Romans 8:28". Pure logic: the index
// lookup itself is in src/main/later/listen.ts.

import type { ParsedRef } from '../reference'
import { words } from './listen-spot'

/** Words too common to help find a verse. */
const STOP = new Set(
  (
    'the and that for with you your yours this these those there their them they then than what when where which who whom whose ' +
    'have has had having are was were will would shall should can could may might must been being not but all any some ' +
    'his her hers him she its our ours out about into from upon unto onto over under also just very more most much many ' +
    'thee thou thy thine unto shalt hath doth did does done said say says saying went come came going get got let lets ' +
    'one two three now how why here because like know just yes amen okay right well really gonna wanna today people'
  ).split(' ')
)

/** Lower-case words without accents or punctuation; numbers dropped. */
export function plainWords(text: string): string[] {
  return words(text).filter((w) => /^[a-z]+$/.test(w))
}

/** The index query for the last words heard: any of up to 10 of the most telling words, or null if too few. */
export function quoteQuery(spoken: string[]): string | null {
  const seen = new Set<string>()
  const telling: string[] = []
  for (const w of spoken) {
    if (w.length < 3 || STOP.has(w) || seen.has(w)) continue
    seen.add(w)
    telling.push(w)
  }
  if (telling.length < 3) return null
  // Longer words are usually rarer, so they find the verse faster.
  const pick = [...telling].sort((a, b) => b.length - a.length).slice(0, 10)
  return pick.map((w) => `"${w}"`).join(' OR ')
}

export interface QuoteMatch {
  /** Words of the verse heard, in order. */
  matched: number
  /** Matched words divided by the stretch of speech they were found in. */
  ratio: number
  /** Matched words divided by the verse's length. */
  coverage: number
}

/** Compare spoken words with a verse: the most verse words said in order, and how tightly. */
export function compareQuote(spoken: string[], verse: string): QuoteMatch {
  const v = plainWords(verse)
  const matched = lcs(spoken, v)
  if (!matched) return { matched: 0, ratio: 0, coverage: 0 }
  // The tightest stretch of speech that still holds every matched word,
  // so words said before or after the quote do not count against it.
  let end = spoken.length
  while (end > 0 && lcs(spoken.slice(0, end - 1), v) === matched) end--
  let start = 0
  while (start < end && lcs(spoken.slice(start + 1, end), v) === matched) start++
  return { matched, ratio: matched / Math.max(end - start, 1), coverage: matched / v.length }
}

/** Length of the longest common subsequence of two word lists. */
function lcs(a: string[], b: string[]): number {
  let prev = new Array(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0)
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] || sameStem(a[i - 1], b[j - 1]) ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1])
    }
    prev = cur
  }
  return prev[b.length]
}

/** "loveth" and "loves", "believeth" and "believes": old and new spellings of the same word. */
function sameStem(a: string, b: string): boolean {
  if (a.length < 5 || b.length < 5) return false
  const stem = (w: string) => w.replace(/(eth|est|ed|es|s|ing)$/, '')
  return stem(a) === stem(b) && stem(a).length >= 4
}

export interface QuoteCandidate {
  ref: ParsedRef
  text: string
}

export interface QuoteHit {
  ref: ParsedRef
  text: string
  score: number
  match: QuoteMatch
}

/**
 * The verse the preacher seems to be quoting, if one stands out. At least 6 of its
 * words must be heard in order with few others in between, and it must beat the next best clearly.
 */
export function bestQuote(spoken: string[], candidates: QuoteCandidate[]): QuoteHit | null {
  const scored = candidates
    .map((c) => ({ ...c, match: compareQuote(spoken, c.text) }))
    .filter((c) => c.match.matched >= 6 && c.match.ratio >= 0.7 && (c.match.coverage >= 0.4 || c.match.matched >= 9))
    .map((c) => ({ ...c, value: c.match.matched * c.match.ratio + c.match.coverage * 2 }))
    .sort((a, b) => b.value - a.value)
  const top = scored[0]
  if (!top) return null
  const next = scored[1]
  // Two verses that say the same thing (e.g. in two Gospels): too close to call.
  if (next && next.value > top.value * 0.92 && next.text !== top.text) return null
  const strong = top.match.matched >= 8 && top.match.ratio >= 0.85
  return { ref: top.ref, text: top.text, match: top.match, score: strong ? 0.75 : 0.6 }
}
