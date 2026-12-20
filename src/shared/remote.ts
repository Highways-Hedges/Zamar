// The phone remote: shapes shared by the main process, the settings screen and the tests.

import type { LiveState, PresentItem, SlideContent } from './types'

/** What Settings shows about the phone remote. */
export interface RemoteStatus {
  /** The church turned the remote on. */
  on: boolean
  /** The remote is really running and phones can connect. */
  running: boolean
  /** Why it is not running although it is on. */
  problem: '' | 'no-network' | 'port'
  port: number
  /** Six digits to type on a phone that did not scan the code. */
  pin: string
  /** One entry per network the computer is on. */
  links: RemoteLink[]
  /** Phones connected right now. */
  phones: number
}

export interface RemoteLink {
  /** What to type in the phone's browser, e.g. http://192.168.1.20:4810 */
  address: string
  /** The same address with the pass key, as QR code rows of '1' (dark) and '0'. */
  qr: string[]
}

export interface RemoteApi {
  status(): Promise<RemoteStatus>
  setOn(on: boolean): Promise<RemoteStatus>
  /** Make a new PIN and pass key; phones already connected are signed out. */
  newCode(): Promise<RemoteStatus>
  /** Tell the remote which list the main window has open. */
  setService(id: number | null): void
  onStatus(cb: (s: RemoteStatus) => void): () => void
}

/** Saved in the library settings under the key 'remote'. */
export interface RemoteSettings {
  on: boolean
  pin: string
  token: string
  port: number
}

export const DEFAULT_REMOTE_PORT = 4810

export interface RemoteSlide {
  label: string
  text: string
}

export interface RemoteListItem {
  id: number
  title: string
  kind: 'song' | 'bible' | 'media' | 'other'
}

/** Everything the phone page draws. */
export interface RemoteView {
  title: string
  slides: RemoteSlide[]
  index: number
  black: boolean
  clear: boolean
  logo: boolean
  hasLogo: boolean
  /** A video or sound is on screen, so the phone offers pause and play. */
  playing: 'video' | 'audio' | null
  paused: boolean
  serviceItemId: number | null
  listName: string
  list: RemoteListItem[]
}

/** What a phone may ask for. */
export type RemoteCommand =
  | { do: 'next' }
  | { do: 'prev' }
  | { do: 'go'; index: number }
  | { do: 'black'; on: boolean }
  | { do: 'clear'; on: boolean }
  | { do: 'logo'; on: boolean }
  | { do: 'pause'; on: boolean }
  | { do: 'restart' }
  | { do: 'showItem'; id: number }
  | { do: 'showSong'; id: number }
  | { do: 'showVerse'; pick: string }

export interface RemoteFound {
  songs: { id: number; title: string; line: string }[]
  verses: { pick: string; label: string; text: string }[]
}

/** The words of a slide, as plain text for a small screen. */
export function slideText(c: SlideContent, names: { picture: string; video: string; sound: string }): string {
  switch (c.kind) {
    case 'song':
      return c.text
    case 'bible':
      return c.chunks.map((v) => v.text).join(' ')
    case 'image':
      return names.picture
    case 'video':
      return names.video
    case 'audio':
      return `${names.sound}: ${c.title}`
    default:
      // Kinds added by later versions (e.g. presentation slides).
      return typeof (c as { text?: unknown }).text === 'string' ? (c as { text: string }).text : names.picture
  }
}

export function buildView(
  live: LiveState,
  extra: { hasLogo: boolean; listName: string; list: RemoteListItem[]; names: { picture: string; video: string; sound: string } }
): RemoteView {
  const item: PresentItem | null = live.item
  const current = item?.slides[live.index]?.content
  return {
    title: item?.title ?? '',
    slides: (item?.slides ?? []).map((s) => ({ label: s.label, text: slideText(s.content, extra.names) })),
    index: live.index,
    black: live.black,
    clear: live.clear,
    logo: live.logo,
    hasLogo: extra.hasLogo,
    playing: current?.kind === 'video' ? 'video' : current?.kind === 'audio' ? 'audio' : null,
    paused: !!live.paused,
    serviceItemId: live.serviceItemId,
    listName: extra.listName,
    list: extra.list
  }
}

/** Check and tidy a command from a phone. Returns null when it is not one Zamar knows. */
export function parseCommand(body: unknown): RemoteCommand | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null)
  switch (b.do) {
    case 'next':
    case 'prev':
    case 'restart':
      return { do: b.do }
    case 'black':
    case 'clear':
    case 'logo':
    case 'pause':
      return typeof b.on === 'boolean' ? { do: b.do, on: b.on } : null
    case 'go': {
      const index = int(b.index)
      return index === null ? null : { do: 'go', index }
    }
    case 'showItem':
    case 'showSong': {
      const id = int(b.id)
      return id === null ? null : { do: b.do, id }
    }
    case 'showVerse':
      return typeof b.pick === 'string' && b.pick.length < 200 ? { do: 'showVerse', pick: b.pick } : null
    default:
      return null
  }
}

/** True for addresses on the same building's network (and this computer itself). */
export function isLocalAddress(address: string | undefined): boolean {
  if (!address) return false
  let a = address.toLowerCase()
  if (a.startsWith('::ffff:')) a = a.slice(7)
  if (a === '::1') return true
  const m = a.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/)
  if (m) {
    const [x, y] = [Number(m[1]), Number(m[2])]
    return x === 127 || x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 169 && y === 254) || (x === 100 && y >= 64 && y <= 127)
  }
  // IPv6 link-local and unique local addresses.
  return /^fe[89ab][0-9a-f]:/.test(a) || /^f[cd][0-9a-f]{2}:/.test(a)
}

/** The Host header must be a plain address, so a web page elsewhere cannot aim a made-up name at Zamar. */
export function hostAllowed(host: string | undefined): boolean {
  if (!host) return false
  const name = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '')
  return name === 'localhost' || isLocalAddress(name)
}

/** The computer's addresses a phone on the same Wi-Fi can reach, the likeliest first. */
export function localAddresses(interfaces: Record<string, { address: string; family: string | number; internal: boolean }[] | undefined>): string[] {
  const found: { address: string; rank: number }[] = []
  for (const [name, list] of Object.entries(interfaces)) {
    for (const i of list ?? []) {
      if (i.internal || (i.family !== 'IPv4' && i.family !== 4) || !isLocalAddress(i.address)) continue
      let rank = i.address.startsWith('192.168.') ? 0 : i.address.startsWith('10.') ? 1 : i.address.startsWith('172.') ? 2 : 4
      if (i.address.startsWith('169.254.')) rank = 6
      // Virtual adapters (VMs, containers, VPNs) are rarely the church Wi-Fi.
      if (/virtual|vmware|vbox|docker|veth|hyper-v|wsl|tailscale|zerotier|utun|tun\d|bridge/i.test(name)) rank += 3
      found.push({ address: i.address, rank })
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.address)
}
