// Writing systems: built-in fonts for scripts the computer may not have,
// and right-to-left text (Arabic, Hebrew, Urdu, Persian).

/**
 * Noto Sans fonts that come with Zamar (see src/renderer/common/scriptFonts.css).
 * Each one is only read from disk when a slide uses a letter from its script.
 */
export const SCRIPT_FONTS = [
  'Noto Sans Devanagari Variable',
  'Noto Sans Bengali Variable',
  'Noto Sans Gurmukhi Variable',
  'Noto Sans Gujarati Variable',
  'Noto Sans Oriya Variable',
  'Noto Sans Tamil Variable',
  'Noto Sans Telugu Variable',
  'Noto Sans Kannada Variable',
  'Noto Sans Malayalam Variable',
  'Noto Sans Sinhala Variable',
  'Noto Sans Thai Variable',
  'Noto Sans Myanmar Variable',
  'Noto Sans Ethiopic Variable',
  'Noto Sans Arabic Variable',
  'Noto Sans Hebrew Variable'
] as const

const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong'])

function splitFamilies(list: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote = ''
  for (const ch of list) {
    if (quote) {
      cur += ch
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      cur += ch
      quote = ch
    } else if (ch === ',') {
      if (cur.trim()) out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

const bare = (family: string): string => family.replace(/^["']|["']$/g, '').toLowerCase()

/**
 * The slide font with the built-in script fonts added, so Hindi, Tamil, Amharic and
 * the rest show even on a computer without those fonts. The church's chosen font
 * still wins for every letter it has; the built-in ones go before a generic
 * family like sans-serif, which would otherwise pick a system font first.
 */
export function withScriptFonts(fontFamily: string): string {
  const families = splitFamilies(fontFamily || 'sans-serif')
  const have = new Set(families.map(bare))
  const extra = SCRIPT_FONTS.filter((f) => !have.has(f.toLowerCase())).map((f) => `"${f}"`)
  if (!extra.length) return families.join(', ')
  const firstGeneric = families.findIndex((f) => GENERIC.has(bare(f)))
  if (firstGeneric < 0) return [...families, ...extra, 'sans-serif'].join(', ')
  return [...families.slice(0, firstGeneric), ...extra, ...families.slice(firstGeneric)].join(', ')
}

// ---------------------------------------------------------------- right to left

/** Letters of scripts written right to left: Hebrew, Arabic (also Urdu and Persian), Syriac, Thaana, N'Ko. */
const RTL_LETTER = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u0780-\u07BF\u07C0-\u07FF\u0860-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u
/** A letter of any kind; the first one decides the direction, as dir="auto" does. */
const ANY_LETTER = /\p{L}/u

/** True when the text starts (at its first letter) in a right-to-left script. */
export function isRtl(text: string): boolean {
  for (const ch of text) {
    if (RTL_LETTER.test(ch)) return true
    if (ANY_LETTER.test(ch)) return false
  }
  return false
}

/** True when most of the lines that have letters are right to left. */
export function mostlyRtl(lines: string[]): boolean {
  let rtl = 0
  let ltr = 0
  for (const line of lines) {
    if (!ANY_LETTER.test(line)) continue
    if (isRtl(line)) rtl++
    else ltr++
  }
  return rtl > ltr
}

/** Theme choice: 'auto' finds out from the words; 'on' and 'off' force it. */
export type RtlMode = 'auto' | 'on' | 'off'

/** The dir attribute for one line of a slide. */
export function lineDir(mode: RtlMode | undefined, line: string): 'rtl' | 'ltr' | 'auto' {
  if (mode === 'on') return 'rtl'
  if (mode === 'off') return 'ltr'
  // dir="auto" lets the browser decide from the first strong letter, line by line.
  return isRtl(line) ? 'rtl' : 'auto'
}

/** The direction of a whole block of text (used to place it on the slide). */
export function blockDir(mode: RtlMode | undefined, lines: string[]): 'rtl' | 'ltr' {
  if (mode === 'on') return 'rtl'
  if (mode === 'off') return 'ltr'
  return mostlyRtl(lines) ? 'rtl' : 'ltr'
}
