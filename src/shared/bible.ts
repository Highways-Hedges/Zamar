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
