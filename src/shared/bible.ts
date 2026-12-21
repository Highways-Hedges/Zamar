// Turning a Bible passage into projector slides.

export interface Verse {
  book: string
  chapter: number
  verse: number
  text: string
}

export interface VerseChunk {
  chapter: number
  verse: number
  text: string
  /** True when this is not the start of the verse (a long verse split across slides). */
  continued?: boolean
}

export interface BibleSlidePart {
  chunks: VerseChunk[]
  /** Reference covered by this slide, e.g. "John 3:16–17" */
  reference: string
}

const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']
export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUP[Number(d)])
    .join('')
}

/** Split a long verse into pieces at sentence or clause boundaries. */
export function splitLongText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text]
  const parts: string[] = []
  let rest = text
  while (rest.length > maxChars) {
    const window = rest.slice(0, maxChars)
    let cut = Math.max(window.lastIndexOf('. '), window.lastIndexOf('; '), window.lastIndexOf('? '), window.lastIndexOf('! '))
    if (cut < maxChars * 0.4) cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf(': '))
    if (cut < maxChars * 0.4) cut = window.lastIndexOf(' ')
    if (cut <= 0) cut = maxChars - 1
    parts.push(rest.slice(0, cut + 1).trim())
    rest = rest.slice(cut + 1).trim()
  }
  if (rest) parts.push(rest)
  return parts
}

/** Group verses into slides of at most `maxChars` characters each. */
export function fitVerses(verses: Verse[], maxChars: number, bookName: string): BibleSlidePart[] {
  const slides: VerseChunk[][] = []
  let cur: VerseChunk[] = []
  let len = 0
  for (const v of verses) {
    const pieces = splitLongText(v.text, maxChars)
    pieces.forEach((p, i) => {
      const chunk: VerseChunk = { chapter: v.chapter, verse: v.verse, text: p, continued: i > 0 }
      if (cur.length && len + p.length > maxChars) {
        slides.push(cur)
        cur = []
        len = 0
      }
      cur.push(chunk)
      len += p.length + 4
    })
  }
  if (cur.length) slides.push(cur)
  return slides.map((chunks) => ({ chunks, reference: rangeLabel(chunks, bookName) }))
}

export function rangeLabel(chunks: { chapter: number; verse: number }[], bookName: string): string {
  if (!chunks.length) return bookName
  const a = chunks[0]
  const b = chunks[chunks.length - 1]
  if (a.chapter === b.chapter) {
    return a.verse === b.verse ? `${bookName} ${a.chapter}:${a.verse}` : `${bookName} ${a.chapter}:${a.verse}\u2013${b.verse}`
  }
  return `${bookName} ${a.chapter}:${a.verse}\u2013${b.chapter}:${b.verse}`
}

export interface ParallelSlidePart extends BibleSlidePart {
  /** The same verses from the second Bible. */
  parallel: VerseChunk[]
}

/**
 * Group verses into slides that show two Bibles together. Verses are never cut
 * in half here, so both Bibles always show the same whole verses; a very long
 * verse gets a slide to itself and the text shrinks to fit.
 */
export function fitParallel(first: Verse[], second: Verse[], maxChars: number, bookName: string): ParallelSlidePart[] {
  const other = new Map(second.map((v) => [`${v.chapter}:${v.verse}`, v.text]))
  const slides: { chunks: VerseChunk[]; parallel: VerseChunk[] }[] = []
  let cur: { chunks: VerseChunk[]; parallel: VerseChunk[] } = { chunks: [], parallel: [] }
  let len = 0
  for (const v of first) {
    const twin = other.get(`${v.chapter}:${v.verse}`) ?? ''
    const size = v.text.length + twin.length + 8
    if (cur.chunks.length && len + size > maxChars) {
      slides.push(cur)
      cur = { chunks: [], parallel: [] }
      len = 0
    }
    cur.chunks.push({ chapter: v.chapter, verse: v.verse, text: v.text })
    // Some Bibles number or leave out a few verses differently; a missing twin is just not shown.
    if (twin) cur.parallel.push({ chapter: v.chapter, verse: v.verse, text: twin })
    len += size
  }
  if (cur.chunks.length) slides.push(cur)
  return slides.map((s) => ({ ...s, reference: rangeLabel(s.chunks, bookName) }))
}

/** How two or three Bibles share a slide. */
export type VersionsLayout = 'under' | 'side'

export interface VersionsSlidePart extends BibleSlidePart {
  /** The same verses from each other Bible, in order (second, then third). */
  others: VerseChunk[][]
}

/**
 * How many characters of one Bible fit on a slide. Under each other, all the
 * Bibles share the slide's room. Side by side, each column is a slice of the
 * slide as tall as the whole text area, so each Bible gets its share of the room.
 */
export function versionBudget(maxChars: number, versions: number, layout: VersionsLayout): number {
  const n = Math.max(1, versions)
  return layout === 'side' ? Math.max(40, Math.floor(maxChars / n)) : maxChars
}

/**
 * Group verses into slides that show two or three Bibles together. Verses are
 * never cut in half, so every Bible shows the same whole verses; a very long
 * verse gets a slide to itself and the text shrinks to fit.
 *
 * Under each other: the verses of all Bibles together must fit maxChars.
 * Side by side: the verses of each Bible must fit its own column.
 */
export function fitVersions(first: Verse[], others: Verse[][], maxChars: number, bookName: string, layout: VersionsLayout = 'under'): VersionsSlidePart[] {
  const twins = others.map((list) => new Map(list.map((v) => [`${v.chapter}:${v.verse}`, v.text])))
  const columns = 1 + others.length
  const budget = versionBudget(maxChars, columns, layout)
  const slides: { chunks: VerseChunk[]; others: VerseChunk[][] }[] = []
  const empty = () => ({ chunks: [] as VerseChunk[], others: others.map(() => [] as VerseChunk[]) })
  let cur = empty()
  // Characters used so far: one total (under), or one per column (side).
  let used = new Array<number>(columns).fill(0)
  for (const v of first) {
    const texts = [v.text, ...twins.map((m) => m.get(`${v.chapter}:${v.verse}`) ?? '')]
    const sizes = texts.map((t) => (t ? t.length + 4 : 0))
    const fits =
      layout === 'side'
        ? sizes.every((s, i) => used[i] + s <= budget)
        : used.reduce((a, b) => a + b, 0) + sizes.reduce((a, b) => a + b, 0) <= budget
    if (cur.chunks.length && !fits) {
      slides.push(cur)
      cur = empty()
      used = used.map(() => 0)
    }
    cur.chunks.push({ chapter: v.chapter, verse: v.verse, text: v.text })
    // Some Bibles number or leave out a few verses differently; a missing twin is just not shown.
    texts.slice(1).forEach((t, i) => {
      if (t) cur.others[i].push({ chapter: v.chapter, verse: v.verse, text: t })
    })
    sizes.forEach((s, i) => (used[i] += s))
  }
  if (cur.chunks.length) slides.push(cur)
  return slides.map((s) => ({ ...s, reference: rangeLabel(s.chunks, bookName) }))
}
