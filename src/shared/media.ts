// Pictures, videos and sound: helpers shared by the main process and both windows.

import type { CropRect, MediaKind, SlideContent, StageSize } from './types'

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg', 'avif']
export const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mov', 'ogv']
export const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac']

/** The address both windows use to load a file from the library's media folder. */
export function mediaUrl(file: string): string {
  return `zamar-media://media/${encodeURIComponent(file)}`
}

export function mediaKindOf(fileName: string): MediaKind | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  if (IMAGE_EXTENSIONS.includes(ext)) return 'image'
  if (VIDEO_EXTENSIONS.includes(ext)) return 'video'
  if (AUDIO_EXTENSIONS.includes(ext)) return 'audio'
  return null
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac'
}

export function mimeOf(fileName: string): string {
  return MIME[fileName.toLowerCase().split('.').pop() ?? ''] ?? 'application/octet-stream'
}

/** File extension for a downloaded picture, from its content type. */
export function extensionForImageType(contentType: string): string | null {
  const t = contentType.toLowerCase().split(';')[0].trim()
  const found = Object.entries(MIME).find(([ext, m]) => m === t && IMAGE_EXTENSIONS.includes(ext))
  return found ? (found[0] === 'jpeg' ? 'jpg' : found[0]) : null
}

/** Recognise a picture by its first bytes, for downloads that do not say what they are. */
export function sniffImage(bytes: Uint8Array): string | null {
  const b = bytes
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp'
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 && b[8] === 0x61 && b[9] === 0x76 && b[10] === 0x69) return 'avif'
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp'
  const head = new TextDecoder().decode(b.slice(0, 256)).trimStart().toLowerCase()
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg'
  return null
}

/**
 * The largest box with the screen's shape that fits inside a picture, centred,
 * then zoomed in by `zoom` (1 = as large as possible) and moved by (cx, cy),
 * the centre as a share of the picture's width and height.
 */
export function cropToScreen(img: { width: number; height: number }, stage: StageSize, zoom = 1, cx = 0.5, cy = 0.5): CropRect {
  const target = stage.width / stage.height
  let w = img.width
  let h = w / target
  if (h > img.height) {
    h = img.height
    w = h * target
  }
  const z = Math.max(1, zoom)
  w /= z
  h /= z
  const x = Math.min(Math.max(cx * img.width - w / 2, 0), img.width - w)
  const y = Math.min(Math.max(cy * img.height - h / 2, 0), img.height - h)
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) }
}

/** Parse an HTTP Range header ("bytes=100-199", "bytes=100-", "bytes=-500") for a file of `size` bytes. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  if (!header) return null
  const m = header.match(/^bytes=(\d*)-(\d*)$/)
  if (!m || (m[1] === '' && m[2] === '')) return 'invalid'
  let start: number
  let end: number
  if (m[1] === '') {
    const n = Number(m[2])
    start = Math.max(0, size - n)
    end = size - 1
  } else {
    start = Number(m[1])
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  }
  if (start > end || start >= size) return 'invalid'
  return { start, end }
}

const STOP = new Set(
  `a an and are as at be but by for from he her him his i in is it its me my of on or our she so that the their them they this to up us was we were what when where who will with you your yours thy thee thou hath unto shall not all no yes oh o lord god jesus christ amen let let's into out over can will has have had do did does just than then there these those which while how why ever never more most some any each every one two three own same too very`.split(
    /\s+/
  )
)

/** Search words for a picture, taken from the words on a slide: "The Lord is my shepherd" gives "shepherd". */
export function suggestWords(slide: SlideContent | null | undefined, max = 5): string[] {
  if (!slide) return []
  const text = slide.kind === 'song' ? slide.text : slide.kind === 'bible' ? slide.chunks.map((c) => c.text).join(' ') : ''
  const counts = new Map<string, number>()
  for (const raw of text.toLowerCase().match(/[\p{L}']+/gu) ?? []) {
    const w = raw.replace(/^'+|'+$/g, '').replace(/'s$/, '')
    if (w.length < 4 || STOP.has(w)) continue
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, max)
    .map(([w]) => w)
}
