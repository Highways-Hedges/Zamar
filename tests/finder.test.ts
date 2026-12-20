import { describe, expect, it } from 'vitest'
import { aiPrompt, creditLine, makeAiPicture, NeedsKeyError, openverseLicence, parseOpenverse, parsePexels, parsePixabay, parseWikimedia, searchFree, searchUrl, ServiceError, type Fetch } from '../src/main/finder'
import { addressFor, googleImages } from '../src/main/webfinder'
import { EMPTY_KEYS } from '../src/shared/types'

const openverse = {
  result_count: 1,
  results: [
    {
      id: 'abc',
      title: 'Sunrise',
      url: 'https://live.staticflickr.com/1/sunrise.jpg',
      thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/',
      foreign_landing_url: 'https://www.flickr.com/photos/x/1',
      creator: 'Ann',
      license: 'by',
      license_version: '2.0',
      license_url: 'https://creativecommons.org/licenses/by/2.0/',
      width: 1600,
      height: 900
    },
    { id: 'pd', url: 'https://x/y.jpg', license: 'pdm', license_version: '' }
  ]
}

const wikimedia = {
  query: {
    pages: {
      '22': {
        pageid: 22,
        title: 'File:Lake at dawn.jpg',
        index: 2,
        imageinfo: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Lake_at_dawn.jpg',
            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Lake_at_dawn.jpg/1920px-Lake_at_dawn.jpg',
            thumbwidth: 1920,
            thumbheight: 1280,
            descriptionurl: 'https://commons.wikimedia.org/wiki/File:Lake_at_dawn.jpg',
            mime: 'image/jpeg',
            extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a href="//x">Bob &amp; Co</a>' } }
          }
        ]
      },
      '11': {
        pageid: 11,
        title: 'File:Cross.png',
        index: 1,
        imageinfo: [{ url: 'https://upload.wikimedia.org/c/Cross.png', mime: 'image/png', width: 800, height: 600, extmetadata: { LicenseShortName: { value: 'Public domain' } } }]
      },
      '33': { pageid: 33, title: 'File:Doc.pdf', index: 3, imageinfo: [{ url: 'https://upload.wikimedia.org/d.pdf', mime: 'application/pdf' }] }
    }
  }
}

describe('free picture libraries', () => {
  it('reads Openverse results', () => {
    const r = parseOpenverse(openverse)
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ provider: 'openverse', id: 'abc', licence: 'CC BY 2.0', creator: 'Ann', pageUrl: 'https://www.flickr.com/photos/x/1' })
    expect(r[1].licence).toBe('Public domain')
    expect(openverseLicence('cc0', '1.0')).toBe('CC0')
    expect(creditLine(r[0])).toBe('Photo: Ann · CC BY 2.0 · Openverse')
  })

  it('reads Wikimedia Commons results in search order, pictures only', () => {
    const r = parseWikimedia(wikimedia)
    expect(r.map((p) => p.id)).toEqual(['11', '22'])
    expect(r[1]).toMatchObject({
      title: 'Lake at dawn',
      creator: 'Bob & Co',
      licence: 'CC BY-SA 4.0',
      url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Lake_at_dawn.jpg/1920px-Lake_at_dawn.jpg',
      thumbUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Lake_at_dawn.jpg/400px-Lake_at_dawn.jpg'
    })
    expect(r[0].thumbUrl).toBe('https://upload.wikimedia.org/c/Cross.png')
  })

  it('reads Pexels and Pixabay results', () => {
    const px = parsePexels({ photos: [{ id: 5, url: 'https://www.pexels.com/photo/5/', alt: 'Hills', width: 4000, height: 3000, photographer: 'Cy', src: { original: 'https://images.pexels.com/5.jpeg', medium: 'https://images.pexels.com/5.jpeg?h=350' } }] })
    expect(px[0]).toMatchObject({ provider: 'pexels', title: 'Hills', url: 'https://images.pexels.com/5.jpeg?auto=compress&cs=tinysrgb&w=1920', licence: 'Pexels licence' })
    const pb = parsePixabay({ hits: [{ id: 9, pageURL: 'https://pixabay.com/p/9', tags: 'sky, clouds', webformatURL: 'https://cdn/9_640.jpg', largeImageURL: 'https://cdn/9_1280.jpg', imageWidth: 3000, imageHeight: 2000, user: 'Di' }] })
    expect(pb[0]).toMatchObject({ provider: 'pixabay', title: 'sky, clouds', url: 'https://cdn/9_1280.jpg', creator: 'Di' })
    expect(parsePexels({})).toEqual([])
  })

  it('needs a key for Pexels and Pixabay only', () => {
    expect(() => searchUrl('pexels', 'x', 1, EMPTY_KEYS)).toThrow(NeedsKeyError)
    expect(() => searchUrl('pixabay', 'x', 1, EMPTY_KEYS)).toThrow(NeedsKeyError)
    expect(searchUrl('openverse', 'calm lake', 2, EMPTY_KEYS).url).toBe('https://api.openverse.org/v1/images/?q=calm%20lake&page=2&page_size=20&mature=false')
    expect(searchUrl('wikimedia', 'lake', 3, EMPTY_KEYS).url).toContain('gsroffset=40')
    expect(searchUrl('pexels', 'x', 1, { ...EMPTY_KEYS, pexels: 'K' }).headers).toEqual({ Authorization: 'K' })
  })

  it('searches through the given fetch and reports failures', async () => {
    const calls: string[] = []
    const ok: Fetch = async (url) => {
      calls.push(url)
      return new Response(JSON.stringify(openverse), { status: 200 })
    }
    expect(await searchFree(ok, 'openverse', 'sunrise', 1, EMPTY_KEYS)).toHaveLength(2)
    expect(calls[0]).toContain('q=sunrise')
    expect(await searchFree(ok, 'openverse', '  ', 1, EMPTY_KEYS)).toEqual([])
    const down: Fetch = async () => {
      throw new Error('ENOTFOUND')
    }
    await expect(searchFree(down, 'wikimedia', 'x', 1, EMPTY_KEYS)).rejects.toMatchObject({ status: 0 })
    const refused: Fetch = async () => new Response('no', { status: 401 })
    await expect(searchFree(refused, 'openverse', 'x', 1, EMPTY_KEYS)).rejects.toBeInstanceOf(ServiceError)
  })
})

describe('AI pictures', () => {
  it('asks for pictures without words', () => {
    expect(aiPrompt(' calm lake ', 'watercolour')).toBe('calm lake, soft watercolour painting, gentle colours, wide landscape format, no text, no words, no letters, no watermark')
    expect(aiPrompt('cross', 'none')).toBe('cross, wide landscape format, no text, no words, no letters, no watermark')
  })

  it('calls Pollinations with the pasted key', async () => {
    let seen: { url: string; init?: RequestInit } | null = null
    const f: Fetch = async (url, init) => {
      seen = { url, init }
      return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200, headers: { 'content-type': 'image/jpeg' } })
    }
    await expect(makeAiPicture(f, 'pollinations', 'x', 1, EMPTY_KEYS)).rejects.toBeInstanceOf(NeedsKeyError)
    const r = await makeAiPicture(f, 'pollinations', 'a lake', 42, { ...EMPTY_KEYS, pollinations: 'sk_test' })
    expect(r.bytes.length).toBe(3)
    expect(seen!.url).toBe('https://gen.pollinations.ai/image/a%20lake?model=flux&width=1344&height=768&seed=42&nologo=true')
    expect((seen!.init!.headers as Record<string, string>).Authorization).toBe('Bearer sk_test')
  })

  it('calls Cloudflare and decodes its picture', async () => {
    let body = ''
    let url = ''
    const f: Fetch = async (u, init) => {
      url = u
      body = String(init?.body)
      return new Response(JSON.stringify({ success: true, result: { image: Buffer.from([1, 2, 3]).toString('base64') } }), { status: 200 })
    }
    await expect(makeAiPicture(f, 'cloudflare', 'x', 1, { ...EMPTY_KEYS, cloudflareToken: 't' })).rejects.toBeInstanceOf(NeedsKeyError)
    const r = await makeAiPicture(f, 'cloudflare', 'hills', 7, { ...EMPTY_KEYS, cloudflareAccount: 'acc', cloudflareToken: 't' })
    expect([...r.bytes]).toEqual([1, 2, 3])
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/acc/ai/run/@cf/black-forest-labs/flux-1-schnell')
    expect(JSON.parse(body)).toEqual({ prompt: 'hills', steps: 6, seed: 7 })
  })
})

describe('built-in web browser', () => {
  it('turns typing into an address or a Google Images search', () => {
    expect(addressFor('https://example.org/a')).toBe('https://example.org/a')
    expect(addressFor('unsplash.com')).toBe('https://unsplash.com')
    expect(addressFor('empty tomb')).toBe('https://www.google.com/search?tbm=isch&q=empty%20tomb')
    expect(addressFor('')).toBe('https://images.google.com/')
    expect(googleImages('cross')).toBe('https://www.google.com/search?tbm=isch&q=cross')
  })
})
