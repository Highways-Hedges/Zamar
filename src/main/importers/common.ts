// Small helpers shared by the importers. Importers are pure functions with no
// Electron imports, so they are unit-tested directly.

export interface ParsedSong {
  title: string
  author: string
  copyright: string
  ccli: string
  lyrics: string
  arrangement: string
}

export function emptySong(): ParsedSong {
  return { title: '', author: '', copyright: '', ccli: '', lyrics: '', arrangement: '' }
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return NAMED[e.toLowerCase()] ?? m
  })
}

/** Decode bytes as UTF-8 (with or without BOM), UTF-16 with BOM, or Windows-1252 when UTF-8 is invalid. */
export function decodeText(buf: Uint8Array): string {
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2))
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buf).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}

export interface Tag {
  closing: boolean
  name: string
  attrs: Record<string, string>
  selfClosing: boolean
}

export function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of s.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = decodeEntities(m[3] ?? m[4] ?? '')
  return out
}

/**
 * Walk an XML string, calling onTag for each element tag and onText for text between tags.
 * Comments, processing instructions and CDATA markers are handled.
 */
export function walkXml(xml: string, onTag: (t: Tag) => void, onText: (text: string) => void): void {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<(\/?)([\w:.-]+)((?:\s+[^>]*?)?)(\/?)>/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    if (m.index > last) onText(decodeEntities(xml.slice(last, m.index)))
    last = re.lastIndex
    if (m[1] !== undefined) {
      onText(m[1])
      continue
    }
    if (!m[3]) continue
    const name = m[3].includes(':') ? m[3].split(':').pop()! : m[3]
    onTag({ closing: m[2] === '/', name, attrs: parseAttrs(m[4] ?? ''), selfClosing: m[5] === '/' })
  }
  if (last < xml.length) onText(decodeEntities(xml.slice(last)))
}

export function tidySpaces(s: string): string {
  return s.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').trim()
}

export function baseName(file: string): string {
  return file.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '')
}
