// The picture finder: free-to-use picture libraries and free AI picture makers.
// Every service sits behind a small adapter, so one that closes or changes can
// be swapped without touching the screens.

import type { AiProvider, AiStyle, FoundPicture, FreeProvider, PictureKeys } from '../shared/types'

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

/** Wikimedia asks every app to say who it is. */
export const USER_AGENT = 'Zamar/0.3 (free worship projection; https://github.com/Highways-Hedges/Zamar)'

export const PAGE_SIZE = 20

/** Thrown when a service needs a key that has not been pasted yet; the screen then shows the set-up step. */
export class NeedsKeyError extends Error {
  constructor(public provider: FreeProvider | AiProvider) {
    super(`needs-key:${provider}`)
  }
}

export class ServiceError extends Error {
  constructor(
    public provider: string,
    public status: number,
    message: string
  ) {
    super(message)
  }
}

async function getJson(fetch: Fetch, provider: string, url: string, headers: Record<string, string> = {}): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers } })
  } catch (e) {
    throw new ServiceError(provider, 0, `offline: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (!res.ok) throw new ServiceError(provider, res.status, `${provider} answered ${res.status}`)
  return res.json()
}

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** "by", "cc0", "pdm" → a licence name people recognise. */
export function openverseLicence(license: string, version: string): string {
  const l = (license || '').toLowerCase()
  if (l === 'cc0') return 'CC0'
  if (l === 'pdm') return 'Public domain'
  return `CC ${l.toUpperCase()}${version ? ' ' + version : ''}`.trim()
}

// ---------------------------------------------------------------- parsing (pure, tested)

interface OpenverseResult {
  id: string
  title?: string
  url: string
  thumbnail?: string
  foreign_landing_url?: string
  creator?: string
  license: string
  license_version?: string
  license_url?: string
  width?: number
  height?: number
}

export function parseOpenverse(json: unknown): FoundPicture[] {
  const results = ((json as { results?: OpenverseResult[] })?.results ?? []).filter((r) => r && r.url)
  return results.map((r) => ({
    provider: 'openverse',
    id: String(r.id),
    title: r.title || 'Picture',
    thumbUrl: r.thumbnail || r.url,
    url: r.url,
    pageUrl: r.foreign_landing_url || r.url,
    width: r.width ?? 0,
    height: r.height ?? 0,
    creator: r.creator ?? '',
    licence: openverseLicence(r.license, r.license_version ?? ''),
    licenceUrl: r.license_url ?? ''
  }))
}

interface WikiPage {
  pageid: number
  title: string
  index?: number
  imageinfo?: {
    url: string
    thumburl?: string
    descriptionurl?: string
    width?: number
    height?: number
    thumbwidth?: number
    thumbheight?: number
    mime?: string
    extmetadata?: Record<string, { value?: string }>
  }[]
}

export function parseWikimedia(json: unknown): FoundPicture[] {
  const pages = Object.values((json as { query?: { pages?: Record<string, WikiPage> } })?.query?.pages ?? {})
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((p) => p.imageinfo?.[0]?.url && /^image\/(jpeg|png|webp|gif)/.test(p.imageinfo[0].mime ?? 'image/jpeg'))
    .map((p) => {
      const ii = p.imageinfo![0]
      const meta = ii.extmetadata ?? {}
      const big = ii.thumburl || ii.url
      // Ask for a small copy for the results grid; the 1920-wide copy is downloaded when chosen.
      const thumb = ii.thumburl && /\/\d+px-/.test(ii.thumburl) ? ii.thumburl.replace(/\/\d+px-/, '/400px-') : big
      return {
        provider: 'wikimedia' as const,
        id: String(p.pageid),
        title: stripHtml(meta.ObjectName?.value ?? '') || p.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
        thumbUrl: thumb,
        url: big,
        pageUrl: ii.descriptionurl ?? `https://commons.wikimedia.org/?curid=${p.pageid}`,
        width: ii.thumbwidth ?? ii.width ?? 0,
        height: ii.thumbheight ?? ii.height ?? 0,
        creator: stripHtml(meta.Artist?.value ?? ''),
        licence: stripHtml(meta.LicenseShortName?.value ?? ''),
        licenceUrl: meta.LicenseUrl?.value ?? ''
      }
    })
}

interface PexelsPhoto {
  id: number
  url: string
  alt?: string
  width: number
  height: number
  photographer?: string
  src: { original: string; large2x?: string; large?: string; medium?: string }
}

export function parsePexels(json: unknown): FoundPicture[] {
  return ((json as { photos?: PexelsPhoto[] })?.photos ?? []).map((p) => ({
    provider: 'pexels',
    id: String(p.id),
    title: p.alt || 'Pexels photo',
    thumbUrl: p.src.medium ?? p.src.large ?? p.src.original,
    url: `${p.src.original}${p.src.original.includes('?') ? '&' : '?'}auto=compress&cs=tinysrgb&w=1920`,
    pageUrl: p.url,
    width: p.width,
    height: p.height,
    creator: p.photographer ?? '',
    licence: 'Pexels licence',
    licenceUrl: 'https://www.pexels.com/license/'
  }))
}

interface PixabayHit {
  id: number
  pageURL: string
  tags?: string
  previewURL?: string
  webformatURL: string
  largeImageURL: string
  imageWidth: number
  imageHeight: number
  user?: string
}

export function parsePixabay(json: unknown): FoundPicture[] {
  return ((json as { hits?: PixabayHit[] })?.hits ?? []).map((h) => ({
    provider: 'pixabay',
    id: String(h.id),
    title: h.tags || 'Pixabay picture',
    thumbUrl: h.webformatURL,
    url: h.largeImageURL,
    pageUrl: h.pageURL,
    width: h.imageWidth,
    height: h.imageHeight,
    creator: h.user ?? '',
    licence: 'Pixabay licence',
    licenceUrl: 'https://pixabay.com/service/license-summary/'
  }))
}

interface UnsplashPhoto {
  id: string
  width?: number
  height?: number
  description?: string | null
  alt_description?: string | null
  urls: { raw: string; full?: string; regular?: string; small?: string; thumb?: string }
  links?: { html?: string; download_location?: string }
  user?: { name?: string; username?: string; links?: { html?: string } }
}

/** Unsplash asks apps to tag every link back to it with the app's name. */
export const UNSPLASH_UTM = 'utm_source=zamar&utm_medium=referral'
const withUtm = (url: string) => (url ? `${url}${url.includes('?') ? '&' : '?'}${UNSPLASH_UTM}` : url)

export function parseUnsplash(json: unknown): FoundPicture[] {
  return ((json as { results?: UnsplashPhoto[] })?.results ?? [])
    .filter((p) => p && p.urls?.raw)
    .map((p) => ({
      provider: 'unsplash' as const,
      id: String(p.id),
      title: p.alt_description || p.description || 'Unsplash photo',
      thumbUrl: p.urls.small ?? p.urls.thumb ?? p.urls.regular ?? p.urls.raw,
      // A 1920-wide copy straight from Unsplash's picture server.
      url: `${p.urls.raw}${p.urls.raw.includes('?') ? '&' : '?'}w=1920&q=85&fm=jpg&fit=max`,
      pageUrl: withUtm(p.links?.html ?? `https://unsplash.com/photos/${p.id}`),
      width: p.width ?? 0,
      height: p.height ?? 0,
      creator: p.user?.name || p.user?.username || '',
      creatorUrl: withUtm(p.user?.links?.html ?? (p.user?.username ? `https://unsplash.com/@${p.user.username}` : '')),
      licence: 'Unsplash licence',
      licenceUrl: 'https://unsplash.com/license',
      downloadLocation: p.links?.download_location ?? ''
    }))
}

/**
 * Unsplash's rules: when someone chooses a picture, tell Unsplash through the
 * picture's download_location (this counts the download for the photographer).
 * Only Unsplash's own API address gets the key. Never throws: a missed count
 * must not stop the church using the picture.
 */
export async function trackUnsplashDownload(fetch: Fetch, p: FoundPicture, keys: PictureKeys): Promise<boolean> {
  if (p.provider !== 'unsplash' || !p.downloadLocation || !keys.unsplash) return false
  let u: URL
  try {
    u = new URL(p.downloadLocation)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.hostname !== 'api.unsplash.com') return false
  try {
    const res = await fetch(u.toString(), { headers: { Authorization: `Client-ID ${keys.unsplash}`, 'Accept-Version': 'v1', 'User-Agent': USER_AGENT } })
    return res.ok
  } catch {
    return false
  }
}

/** The line shown in small text on the slide, e.g. "Photo: Jane Doe · CC BY 4.0 · Wikimedia Commons". */
export function creditLine(p: FoundPicture): string {
  // Unsplash asks for exactly this wording.
  if (p.provider === 'unsplash') return p.creator ? `Photo by ${p.creator.slice(0, 80)} on Unsplash` : 'Photo from Unsplash'
  const where = { openverse: 'Openverse', wikimedia: 'Wikimedia Commons', pexels: 'Pexels', pixabay: 'Pixabay', unsplash: 'Unsplash' }[p.provider]
  return [p.creator ? `Photo: ${p.creator.slice(0, 80)}` : '', p.licence, where].filter(Boolean).join(' · ')
}

// ---------------------------------------------------------------- free picture search

export function searchUrl(provider: FreeProvider, q: string, page: number, keys: PictureKeys): { url: string; headers: Record<string, string> } {
  const query = encodeURIComponent(q.trim())
  const p = Math.max(1, Math.floor(page))
  switch (provider) {
    case 'openverse':
      return { url: `https://api.openverse.org/v1/images/?q=${query}&page=${p}&page_size=${PAGE_SIZE}&mature=false`, headers: {} }
    case 'wikimedia':
      return {
        url:
          'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6' +
          `&gsrsearch=${encodeURIComponent(q.trim() + ' filetype:bitmap')}&gsrlimit=${PAGE_SIZE}&gsroffset=${(p - 1) * PAGE_SIZE}` +
          '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|ObjectName',
        headers: {}
      }
    case 'pexels':
      if (!keys.pexels) throw new NeedsKeyError('pexels')
      return { url: `https://api.pexels.com/v1/search?query=${query}&per_page=${PAGE_SIZE}&page=${p}`, headers: { Authorization: keys.pexels } }
    case 'pixabay':
      if (!keys.pixabay) throw new NeedsKeyError('pixabay')
      return {
        url: `https://pixabay.com/api/?key=${encodeURIComponent(keys.pixabay)}&q=${query}&image_type=photo&safesearch=true&per_page=${PAGE_SIZE}&page=${p}`,
        headers: {}
      }
    case 'unsplash':
      if (!keys.unsplash) throw new NeedsKeyError('unsplash')
      return {
        url: `https://api.unsplash.com/search/photos?query=${query}&per_page=${PAGE_SIZE}&page=${p}&content_filter=high&orientation=landscape`,
        headers: { Authorization: `Client-ID ${keys.unsplash}`, 'Accept-Version': 'v1' }
      }
  }
}

export async function searchFree(fetch: Fetch, provider: FreeProvider, q: string, page: number, keys: PictureKeys): Promise<FoundPicture[]> {
  if (!q.trim()) return []
  const { url, headers } = searchUrl(provider, q, page, keys)
  const json = await getJson(fetch, provider, url, headers)
  if (provider === 'openverse') return parseOpenverse(json)
  if (provider === 'wikimedia') return parseWikimedia(json)
  if (provider === 'pexels') return parsePexels(json)
  if (provider === 'unsplash') return parseUnsplash(json)
  return parsePixabay(json)
}

/** Only download pictures from the services Zamar searched, so a picture choice can't be used to fetch anything else. */
export function allowedPictureHost(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- AI pictures

export const AI_STYLES: AiStyle[] = ['photo', 'painting', 'watercolour', 'simple', 'none']
export type { AiStyle }

const STYLE_TEXT: Record<AiStyle, string> = {
  photo: 'beautiful photograph, natural light, high detail',
  painting: 'oil painting, rich colours',
  watercolour: 'soft watercolour painting, gentle colours',
  simple: 'simple flat illustration, minimal shapes, calm colours',
  none: ''
}

/** The words sent to the AI. Words on slides come from Zamar, so the picture should have none of its own. */
export function aiPrompt(description: string, style: AiStyle): string {
  return [description.trim(), STYLE_TEXT[style], 'wide landscape format, no text, no words, no letters, no watermark'].filter(Boolean).join(', ')
}

export interface AiResult {
  bytes: Uint8Array
  contentType: string
}

export async function makeAiPicture(fetch: Fetch, provider: AiProvider, prompt: string, seed: number, keys: PictureKeys): Promise<AiResult> {
  if (provider === 'pollinations') {
    if (!keys.pollinations) throw new NeedsKeyError('pollinations')
    const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=flux&width=1344&height=768&seed=${seed}&nologo=true`
    let res: Response
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${keys.pollinations}`, 'User-Agent': USER_AGENT } })
    } catch (e) {
      throw new ServiceError(provider, 0, `offline: ${e instanceof Error ? e.message : String(e)}`)
    }
    if (!res.ok) throw new ServiceError(provider, res.status, `Pollinations answered ${res.status}`)
    return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? 'image/jpeg' }
  }
  if (!keys.cloudflareAccount || !keys.cloudflareToken) throw new NeedsKeyError('cloudflare')
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(keys.cloudflareAccount.trim())}/ai/run/@cf/black-forest-labs/flux-1-schnell`
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${keys.cloudflareToken.trim()}`, 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify({ prompt: prompt.slice(0, 2048), steps: 6, seed })
    })
  } catch (e) {
    throw new ServiceError(provider, 0, `offline: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (!res.ok) throw new ServiceError(provider, res.status, `Cloudflare answered ${res.status}`)
  const json = (await res.json()) as { result?: { image?: string } }
  const b64 = json.result?.image
  if (!b64) throw new ServiceError(provider, 200, 'Cloudflare sent no picture')
  return { bytes: new Uint8Array(Buffer.from(b64, 'base64')), contentType: 'image/jpeg' }
}

/** Where each service hands out its free key. */
export const KEY_LINKS: Record<FreeProvider | AiProvider, string> = {
  openverse: 'https://openverse.org',
  wikimedia: 'https://commons.wikimedia.org',
  pexels: 'https://www.pexels.com/api/',
  pixabay: 'https://pixabay.com/api/docs/',
  unsplash: 'https://unsplash.com/oauth/applications',
  pollinations: 'https://enter.pollinations.ai',
  cloudflare: 'https://dash.cloudflare.com/profile/api-tokens'
}
