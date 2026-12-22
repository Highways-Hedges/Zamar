// Find and replace in the song editor. Pure logic (tests/next-edit.test.ts).

export interface FindOptions {
  /** "God" does not find "god". */
  matchCase?: boolean
  /** "he" does not find "the" or "heaven". */
  wholeWord?: boolean
}

/** A place in the text: from `start` up to (not including) `end`. */
export interface Match {
  start: number
  end: number
}

const LETTER = /[\p{L}\p{N}\p{M}'’]/u

/** Every place the words appear, first to last. Places never overlap. */
export function findAll(text: string, query: string, opts: FindOptions = {}): Match[] {
  if (!query) return []
  // Lower-casing can change a text's length in a few languages; then compare as typed.
  const fold = (s: string) => {
    if (opts.matchCase) return s
    const l = s.toLowerCase()
    return l.length === s.length ? l : s
  }
  const hay = fold(text)
  const needle = fold(query)
  const out: Match[] = []
  let from = 0
  for (;;) {
    const at = hay.indexOf(needle, from)
    if (at < 0) break
    const end = at + needle.length
    const whole = !opts.wholeWord || (!LETTER.test(charBefore(text, at)) && !LETTER.test(charAt(text, end)))
    if (whole) {
      out.push({ start: at, end })
      from = end
    } else from = at + 1
  }
  return out
}

const charAt = (s: string, i: number): string => (i < s.length ? String.fromCodePoint(s.codePointAt(i)!) : '')
const charBefore = (s: string, i: number): string => {
  if (i <= 0) return ''
  const low = s.charCodeAt(i - 1)
  // The second half of a pair (an emoji or rare letter): take both halves.
  return low >= 0xdc00 && low <= 0xdfff && i >= 2 ? s.slice(i - 2, i) : s[i - 1]
}

/** Which match to go to from the cursor: the first at or after it, going round to the top. */
export function matchFrom(matches: Match[], cursor: number): number {
  if (!matches.length) return -1
  const i = matches.findIndex((m) => m.start >= cursor)
  return i < 0 ? 0 : i
}

/** The next or previous match, going round at the ends. */
export function stepMatch(count: number, current: number, dir: 1 | -1): number {
  if (!count) return -1
  return (((current < 0 ? (dir > 0 ? -1 : 0) : current) + dir) % count + count) % count
}

/** Replace one match. Returns the new text and where the cursor should look for the next one. */
export function replaceOne(text: string, m: Match, to: string): { text: string; cursor: number } {
  return { text: text.slice(0, m.start) + to + text.slice(m.end), cursor: m.start + to.length }
}

/** Replace every match. */
export function replaceAll(text: string, query: string, to: string, opts: FindOptions = {}): { text: string; count: number } {
  const matches = findAll(text, query, opts)
  let out = ''
  let at = 0
  for (const m of matches) {
    out += text.slice(at, m.start) + to
    at = m.end
  }
  return { text: out + text.slice(at), count: matches.length }
}

/** The text cut into plain and found pieces, for drawing the marks behind the words. */
export function markPieces(text: string, matches: Match[]): { text: string; match: number }[] {
  const out: { text: string; match: number }[] = []
  let at = 0
  matches.forEach((m, i) => {
    if (m.start > at) out.push({ text: text.slice(at, m.start), match: -1 })
    out.push({ text: text.slice(m.start, m.end), match: i })
    at = m.end
  })
  if (at < text.length) out.push({ text: text.slice(at), match: -1 })
  return out
}
