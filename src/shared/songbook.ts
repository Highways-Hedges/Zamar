// Songs that came from a numbered songbook keep the book and the number as tags:
// the book's name ("seventh-day adventist hymnal") and a number tag ("sda 108").
// A number tag is a short book name, a space, and the song's number in that book.

import { splitTags } from './v1a'

const NUMBER_TAG = /^(\p{L}[\p{L}\p{N}-]{0,7}) (\d{1,4}[a-z]?)$/u

/** The short name a book's numbers are written with: "Seventh-day Adventist Hymnal" -> SDA, "Celebrations" -> CEL. */
export function bookShort(name: string): string {
  if (/adventist/i.test(name) && /hymnal/i.test(name)) return 'SDA'
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!words.length) return 'NO'
  const s = words.length === 1 ? words[0].slice(0, 3) : words.slice(0, 4).map((w) => [...w][0]).join('')
  return s.toUpperCase()
}

export function numberTag(short: string, number: string): string {
  return `${short} ${number}`.toLowerCase()
}

/** "sda 108" -> { book: 'sda', number: '108' }; null for any other tag. */
export function parseNumberTag(tag: string): { book: string; number: string } | null {
  const m = tag.trim().toLowerCase().match(NUMBER_TAG)
  return m ? { book: m[1], number: m[2] } : null
}

export function isNumberTag(tag: string): boolean {
  return parseNumberTag(tag) !== null
}

/** What was typed, when it asks for a song by number: "108", "sda 108", "SDA108". */
export function parseNumberQuery(q: string): { book: string; number: string } | null {
  const m = q.trim().toLowerCase().match(/^(?:(\p{L}[\p{L}\p{N}-]{0,7}?)\s*)?(\d{1,4}[a-z]?)$/u)
  return m ? { book: m[1] ?? '', number: m[2] } : null
}

/** Does a song with these tags carry the number asked for (in the book asked for, when one was typed)? */
export function hasNumber(songTags: string, want: { book: string; number: string }): boolean {
  return splitTags(songTags).some((t) => {
    const n = parseNumberTag(t)
    return !!n && n.number === want.number && (!want.book || n.book.startsWith(want.book))
  })
}

/** The song's number with its book, as shown beside its title: "SDA 108". */
export function numberLabel(songTags: string): string {
  for (const t of splitTags(songTags)) if (isNumberTag(t)) return t.toUpperCase()
  return ''
}
