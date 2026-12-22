// Chords for the band. Chords live inside the song words in ChordPro style,
// in square brackets just before the syllable they belong to:
//
//   [G]Amazing [G7]grace, how [C]sweet the [G]sound
//
// The big screen and the livestream never show them; the singers' screen can.
// A whole line in brackets such as [Chorus] is still a part name, not a chord.

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

/** Keys that are written with flats. */
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm'])

/** One chord name: G, Am7, F#m7b5, Bbsus4, D/F#, Cmaj7, E7(#9), N.C. */
const CHORD_NAME =
  /^(?:N\.?C\.?|[A-G](?:#|b|♯|♭)?(?:maj|min|mi|m|M|sus|dim|aug|add|°|ø|\+|-)?\d{0,2}(?:\(?(?:sus|add|maj|no|b|#|♯|♭|\+|-)?\d{1,2}\)?)*(?:\/[A-G](?:#|b|♯|♭)?)?)$/

/** A chord in brackets inside a line. */
const INLINE = /\[([^\]\s]{1,16})\]/g

export function isChord(name: string): boolean {
  return CHORD_NAME.test(name.trim())
}

/** A chord written as a Nashville number: 1, 2m7, b7, 5/7, #4dim. Only for showing; songs are saved with chord names. */
const NUMBER_NAME = /^(?:b|#)?[1-7][⁰¹²³⁴-⁹]{0,2}(?:maj|min|mi|m|M|sus|dim|aug|add|°|ø|\+|-)?\d{0,2}(?:\(?(?:sus|add|maj|no|b|#|\+|-)?\d{1,2}\)?)*(?:\/(?:b|#)?[1-7])?$/

export function isNumberChord(name: string): boolean {
  return NUMBER_NAME.test(name.trim())
}

/** One piece of a line: the chord that starts it (may be '') and the words under it. */
export interface ChordSegment {
  chord: string
  text: string
}

/** Split a line into chord and word pieces. A line with no chords is one piece with no chord. */
export function parseChordLine(line: string, numbers = false): ChordSegment[] {
  const out: ChordSegment[] = []
  let last = 0
  let chord = ''
  for (const m of line.matchAll(INLINE)) {
    if (!isChord(m[1]) && !(numbers && isNumberChord(m[1]))) continue
    const at = m.index ?? 0
    const text = line.slice(last, at)
    if (text || chord) out.push({ chord, text })
    chord = m[1]
    last = at + m[0].length
  }
  const rest = line.slice(last)
  if (rest || chord || !out.length) out.push({ chord, text: rest })
  return out
}

/** The words of a line without its chords. */
export function stripChords(line: string): string {
  if (line.indexOf('[') < 0) return line
  return line.replace(INLINE, (m, name: string) => (isChord(name) ? '' : m)).replace(/ {2,}/g, ' ')
}

/** Song words (many lines) without chords. Lines that held only chords are dropped. */
export function plainLyrics(text: string): string {
  if (!text || text.indexOf('[') < 0) return text ?? ''
  const out: string[] = []
  for (const line of text.split('\n')) {
    const plain = stripChords(line)
    // A line that had chords and nothing else (an intro or instrumental bar) is not words.
    if (!plain.trim() && line.trim()) continue
    out.push(plain.replace(/\s+$/, ''))
  }
  return out.join('\n')
}

/** True when any line has a chord in brackets (part names like [Chorus] do not count). */
export function hasChords(text: string): boolean {
  if (!text || text.indexOf('[') < 0) return false
  for (const m of text.matchAll(INLINE)) if (isChord(m[1])) return true
  return false
}

function noteIndex(note: string): number {
  const n = note.replace('♯', '#').replace('♭', 'b')
  let i = SHARPS.indexOf(n)
  if (i < 0) i = FLATS.indexOf(n)
  if (i < 0) {
    // Cb, Fb, E#, B#
    const base = SHARPS.indexOf(n[0])
    if (base < 0) return -1
    i = (base + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12) % 12
  }
  return i
}

function noteName(index: number, flats: boolean): string {
  return (flats ? FLATS : SHARPS)[((index % 12) + 12) % 12]
}

/** Move one chord up or down by a number of half steps. */
export function transposeChord(chord: string, steps: number, flats = false): string {
  if (!steps || !isChord(chord) || /^N\.?C/.test(chord)) return chord
  const m = chord.match(/^([A-G](?:#|b|♯|♭)?)(.*?)(?:\/([A-G](?:#|b|♯|♭)?))?$/)
  if (!m) return chord
  const root = noteIndex(m[1])
  if (root < 0) return chord
  let out = noteName(root + steps, flats) + m[2]
  if (m[3]) {
    const bass = noteIndex(m[3])
    out += '/' + (bass < 0 ? m[3] : noteName(bass + steps, flats))
  }
  return out
}

/** The key of a chord, e.g. "Am7" -> "Am", "F#" -> "F#", "D/F#" -> "D". */
export function keyOfChord(chord: string): string {
  const m = chord.match(/^([A-G](?:#|b|♯|♭)?)(m(?!aj))?/)
  if (!m) return ''
  return m[1].replace('♯', '#').replace('♭', 'b') + (m[2] ? 'm' : '')
}

/** The song's key: the one typed in, or a guess from its first chord. */
export function songKey(lyrics: string, typed?: string): string {
  const t = (typed ?? '').trim()
  if (t && keyOfChord(t)) return keyOfChord(t)
  for (const m of (lyrics ?? '').matchAll(INLINE)) if (isChord(m[1]) && !/^N\.?C/.test(m[1])) return keyOfChord(m[1])
  return ''
}

/** Whether to write chords with flats in a key. With no key, follow what the song already uses. */
export function prefersFlats(key: string, sample = ''): boolean {
  if (key) return FLAT_KEYS.has(key)
  return /\[[A-G]b/.test(sample)
}

/** The key the band plays in after moving it. */
export function transposeKey(key: string, steps: number): string {
  if (!key) return ''
  const minor = key.endsWith('m')
  const root = noteIndex(minor ? key.slice(0, -1) : key)
  if (root < 0) return key
  // Pick the spelling musicians expect for the new key.
  const sharpName = noteName(root + steps, false) + (minor ? 'm' : '')
  const flatName = noteName(root + steps, true) + (minor ? 'm' : '')
  if (sharpName === flatName) return sharpName
  return FLAT_KEYS.has(flatName) ? flatName : sharpName
}

/** Keep a move between -11 and +11 half steps, choosing the shorter way round. */
export function cleanSteps(steps: number): number {
  let s = Math.round(Number(steps) || 0) % 12
  if (s > 6) s -= 12
  if (s < -6) s += 12
  return s
}

/** Every chord in the text moved by `steps` half steps. */
export function transposeText(text: string, steps: number, key = ''): string {
  const s = cleanSteps(steps)
  if (!s || !hasChords(text)) return text
  const target = transposeKey(key || songKey(text), s)
  const flats = prefersFlats(target, target ? '' : text)
  return text.replace(INLINE, (m, name: string) => (isChord(name) ? `[${transposeChord(name, s, flats)}]` : m))
}

// ---------------------------------------------------------------- chords written above the words

/** A line made only of chord names (with bar lines and repeat marks), as on chord sheets. */
export function isChordsAboveLine(line: string): boolean {
  const tokens = line
    .trim()
    .split(/\s+/)
    .filter((t) => t && t !== '|' && t !== '-' && t !== '/' && !/^\(?x\d\)?$/i.test(t))
  if (!tokens.length) return false
  return tokens.every((t) => isChord(t.replace(/[()|]/g, '')))
}

/** Put chords written on the line above the words into the words: "G    C" over "Amazing grace" -> "[G]Amazing [C]grace". */
export function mergeChordsAbove(chordLine: string, words: string): string {
  const chords: { at: number; name: string }[] = []
  for (const m of chordLine.matchAll(/\S+/g)) {
    const name = m[0].replace(/[()|]/g, '')
    if (isChord(name)) chords.push({ at: m.index ?? 0, name })
  }
  let line = words.replace(/\s+$/, '')
  // Insert from the right so earlier positions stay correct.
  for (let i = chords.length - 1; i >= 0; i--) {
    const { at, name } = chords[i]
    if (at >= line.length) line = line.padEnd(at, ' ')
    line = line.slice(0, at) + `[${name}]` + line.slice(at)
  }
  return line
}

/**
 * Turn a pasted chord sheet (chords on their own line above the words) into words with
 * chords inside them. Lines that already have [G] chords are kept. Chord-only lines with
 * no words under them (an intro) are dropped.
 */
export function chordsAboveToInline(text: string, isHeader: (line: string) => boolean = () => false): string {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (isChordsAboveLine(line)) {
      const next = lines[i + 1]
      if (next !== undefined && next.trim() && !isChordsAboveLine(next) && !isHeader(next)) {
        out.push(mergeChordsAbove(line, next))
        i++
      }
      continue
    }
    out.push(line)
  }
  return out.join('\n')
}

/**
 * Move the chords of a line onto its changed words. Chords before and after the
 * changed part stay on their letters; a chord inside the changed part goes to where
 * the change starts, so the band still sees it near its place.
 */
function carryChords(oldLine: string, newWords: string): string {
  const chords: { at: number; name: string }[] = []
  let plain = ''
  let last = 0
  const line = oldLine.trim()
  for (const m of line.matchAll(INLINE)) {
    if (!isChord(m[1])) continue
    plain += line.slice(last, m.index)
    chords.push({ at: plain.length, name: m[1] })
    last = (m.index ?? 0) + m[0].length
  }
  plain += line.slice(last)
  const indent = newWords.match(/^\s*/)?.[0] ?? ''
  const fresh = newWords.trim()
  if (!chords.length || !fresh) return newWords
  let head = 0
  while (head < plain.length && head < fresh.length && plain[head] === fresh[head]) head++
  let tail = 0
  while (tail < plain.length - head && tail < fresh.length - head && plain[plain.length - 1 - tail] === fresh[fresh.length - 1 - tail]) tail++
  let out = fresh
  // From the right, so earlier places stay correct.
  for (let i = chords.length - 1; i >= 0; i--) {
    const { at, name } = chords[i]
    const to = at <= head ? at : at >= plain.length - tail ? fresh.length - (plain.length - at) : head
    out = out.slice(0, to) + `[${name}]` + out.slice(to)
  }
  return indent + out
}

/**
 * After someone changed the words of a song without seeing its chords, put the chords
 * back. Lines whose words did not change get their chords exactly as they were. A line
 * that was changed where it stood (a typo fixed, a word swapped) keeps its chords on the
 * words that stayed. Lines that were added, or cannot be told apart, come back without chords.
 */
export function keepChords(oldWithChords: string, newPlain: string): string {
  if (!hasChords(oldWithChords)) return newPlain
  const byWords = new Map<string, string[]>()
  // The old lines that have words (lines of chords alone are not shown while chords are hidden).
  const old: { plain: string; line: string }[] = []
  for (const line of oldWithChords.split('\n')) {
    const plain = stripChords(line).trim()
    if (!plain && line.trim()) continue
    old.push({ plain, line })
    if (!plain || plain === line.trim()) continue
    const list = byWords.get(plain) ?? []
    list.push(line.trim())
    byWords.set(plain, list)
  }
  const fresh = newPlain.split('\n')
  // Lines changed where they stand: the same number of lines between the unchanged top and bottom.
  let top = 0
  while (top < old.length && top < fresh.length && old[top].plain === fresh[top].trim()) top++
  let bottom = 0
  while (bottom < old.length - top && bottom < fresh.length - top && old[old.length - 1 - bottom].plain === fresh[fresh.length - 1 - bottom].trim()) bottom++
  const inPlace = old.length === fresh.length
  return fresh
    .map((line, i) => {
      const list = byWords.get(line.trim())
      if (list?.length) return list.length > 1 ? list.shift()! : list[0]
      if (inPlace && i >= top && i < fresh.length - bottom && line.trim() && old[i].plain) return carryChords(old[i].line, line)
      return line
    })
    .join('\n')
}

// ---------------------------------------------------------------- capo and number chords

/** A capo fret: 0 (none) to 11. */
export function cleanCapo(n: unknown): number {
  const v = Math.round(Number(n) || 0)
  return v > 0 && v <= 11 ? v : 0
}

/** The key whose chord shapes a guitarist plays with a capo on, e.g. band key A with capo 2 -> G. */
export function capoKey(key: string, capo: number): string {
  return capo ? transposeKey(key, -capo) : key
}

/** Chords as a guitarist with a capo plays them: every chord `capo` half steps lower. `key` is the key the text is in. */
export function capoText(text: string, capo: number, key = ''): string {
  const c = cleanCapo(capo)
  if (!c || !hasChords(text)) return text
  const shapes = capoKey(key || songKey(text), c)
  const flats = prefersFlats(shapes, shapes ? '' : text)
  return text.replace(INLINE, (m, name: string) => (isChord(name) ? `[${transposeChord(name, -c, flats)}]` : m))
}

/** Steps of the major scale, by half steps above the key note. */
const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7']

const RAISED = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']

/** The note numbers are counted from: the key itself, or for a minor key its relative major (Am -> C), as Nashville charts do. */
function numberHome(key: string): number {
  const k = keyOfChord(key)
  if (!k) return -1
  const minor = k.endsWith('m')
  const root = noteIndex(minor ? k.slice(0, -1) : k)
  return root < 0 ? -1 : (root + (minor ? 3 : 0)) % 12
}

/**
 * One chord as a Nashville number in a key: in G, "G" -> "1", "Am7" -> "2m7",
 * "D7" -> "5⁷", "D/F#" -> "5/7", "F" -> "b7". Without a key the chord is left as it is.
 */
export function nashvilleChord(chord: string, key: string): string {
  const home = numberHome(key)
  if (home < 0 || !isChord(chord) || /^N\.?C/.test(chord)) return chord
  const m = chord.match(/^([A-G](?:#|b|♯|♭)?)(.*?)(?:\/([A-G](?:#|b|♯|♭)?))?$/)
  if (!m) return chord
  const degree = (note: string) => {
    const i = noteIndex(note)
    return i < 0 ? note : DEGREES[(i - home + 12) % 12]
  }
  // "D7" in G would read "57": a number straight after the step is written small and high (5⁷).
  const rest = m[2].replace(/^\d{1,2}/, (d) => [...d].map((c) => RAISED[Number(c)]).join(''))
  return degree(m[1]) + rest + (m[3] ? '/' + degree(m[3]) : '')
}

/** Every chord in the text as a number in the key the text is in. */
export function nashvilleText(text: string, key = ''): string {
  const k = key || songKey(text)
  if (!k || !hasChords(text)) return text
  return text.replace(INLINE, (m, name: string) => (isChord(name) ? `[${nashvilleChord(name, k)}]` : m))
}

/** How chords are written for the band: chord names (G, Am7) or Nashville numbers (1, 2m7). */
export type ChordStyle = 'letters' | 'numbers'

export function cleanChordStyle(v: unknown): ChordStyle {
  return v === 'numbers' ? 'numbers' : 'letters'
}

/**
 * Chords the way the band wants to read them. `key` is the key the text is in.
 * Numbers are the same with or without a capo, so a capo only changes chord names.
 */
export function chordsFor(text: string, o: { key?: string; style?: ChordStyle; capo?: number }): string {
  if (!hasChords(text)) return text
  if (o.style === 'numbers') {
    const shown = nashvilleText(text, o.key)
    if (shown !== text || (o.key ?? songKey(text))) return shown
  }
  return o.capo ? capoText(text, o.capo, o.key) : text
}
