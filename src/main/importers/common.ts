// Small helpers shared by the importers. Importers are pure functions with no
// Electron imports, so they are unit-tested directly.

export interface ParsedSong {
  title: string
  author: string
  copyright: string
  ccli: string
  lyrics: string
  arrangement: string
  /** Lines per slide, when the source shows it (e.g. a PowerPoint song). */
  linesPerSlide?: number
  /** The key the chords are written in, when the file says. */
  key?: string
  /** Tags to save with the song: the songbook it came from and its number there. */
  tags?: string
  /** Its number in the songbook it came from. */
  number?: string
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

// ---------------------------------------------------------------- small XML tree

/** An XML element. Namespace prefixes are dropped from element names (p:sp -> sp), but kept on attributes. */
export interface XNode {
  name: string
  attrs: Record<string, string>
  children: XNode[]
  /** Text directly inside this element. */
  text: string
}

export function parseXmlTree(xml: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, children: [], text: '' }
  const stack: XNode[] = [root]
  walkXml(
    xml,
    (t) => {
      const top = stack[stack.length - 1]
      if (t.closing) {
        // Pop back to the matching element; tolerate small mistakes in the file.
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].name === t.name) {
            stack.length = i
            break
          }
        }
        return
      }
      const node: XNode = { name: t.name, attrs: t.attrs, children: [], text: '' }
      top.children.push(node)
      if (!t.selfClosing) stack.push(node)
    },
    (text) => {
      stack[stack.length - 1].text += text
    }
  )
  return root.children.length === 1 ? root.children[0] : root
}

/** The first child with this name, or a path of names ("spPr/xfrm/off"). */
export function child(n: XNode | undefined, path: string): XNode | undefined {
  let cur = n
  for (const name of path.split('/')) {
    if (!cur) return undefined
    cur = cur.children.find((c) => c.name === name)
  }
  return cur
}

export function children(n: XNode | undefined, name: string): XNode[] {
  return n ? n.children.filter((c) => c.name === name) : []
}

/** Every element with this name anywhere below n, in document order. */
export function descendants(n: XNode | undefined, name: string, out: XNode[] = []): XNode[] {
  if (!n) return out
  for (const c of n.children) {
    if (c.name === name) out.push(c)
    descendants(c, name, out)
  }
  return out
}

/** Resolve a relative path inside a zip ("../media/image1.png" from "ppt/slides/slide1.xml"). */
export function resolveZipPath(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = from.split('/')
  parts.pop()
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}
