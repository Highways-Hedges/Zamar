import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { addMedia, addMediaFile, decodeDataUrl, getMedia, listMedia, pictureExtension, removeMedia, replaceMediaFile, storeBytes, updateMedia } from '../src/main/media'
import { buildItem } from '../src/main/items'
import { cropToScreen, mediaKindOf, mimeOf, parseRange, sniffImage, suggestWords } from '../src/shared/media'
import { logoShows } from '../src/shared/logo'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../src/shared/types'
import type { BibleStore } from '../src/main/bibles'

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-media-'))

describe('media collection', () => {
  it('stores a file once, by its contents', () => {
    const dir = tmp()
    const a = storeBytes(dir, PNG, 'png')
    const b = storeBytes(dir, PNG, '.PNG')
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{32}\.png$/)
    expect(fs.readdirSync(dir)).toEqual([a])
  })

  it('adds files from the computer and keeps one entry per file', () => {
    const d = db()
    const dir = tmp()
    const src = path.join(tmp(), 'Easter_sunrise.png')
    fs.writeFileSync(src, PNG)
    const m = addMediaFile(d, dir, src)!
    expect(m.kind).toBe('image')
    expect(m.name).toBe('Easter sunrise')
    expect(m.source).toBe('file')
    expect(addMediaFile(d, dir, src)!.id).toBe(m.id)
    expect(addMediaFile(d, dir, path.join(dir, 'notes.txt'))).toBeNull()
  })

  it('lists, searches, updates, replaces and removes', () => {
    const d = db()
    const a = addMedia(d, { file: 'a.jpg', kind: 'image', name: 'Calm lake', credit: 'Photo: Ann · CC BY 4.0', freeToUse: true, source: 'free' })
    addMedia(d, { file: 'b.mp4', kind: 'video', name: 'Clouds loop' })
    expect(listMedia(d).map((m) => m.name)).toEqual(['Clouds loop', 'Calm lake'])
    expect(listMedia(d, 'lake').map((m) => m.id)).toEqual([a.id])
    expect(listMedia(d, 'ann').map((m) => m.id)).toEqual([a.id])
    expect(listMedia(d, '100%')).toEqual([])
    const u = updateMedia(d, a.id, { dim: 150, loop: true, showCredit: false })!
    expect(u.dim).toBe(80)
    expect(u.loop).toBe(true)
    expect(u.showCredit).toBe(false)
    expect(u.freeToUse).toBe(true)
    expect(replaceMediaFile(d, a.id, 'c.jpg')!.file).toBe('c.jpg')
    removeMedia(d, a.id)
    expect(getMedia(d, a.id)).toBeNull()
  })

  it('turns pictures, videos and sound into slides', () => {
    const d = db()
    const bibles = {} as BibleStore
    const pic = addMedia(d, { file: 'p.jpg', kind: 'image', name: 'Cross', credit: 'Photo: Bo · CC0 · Openverse', freeToUse: true })
    updateMedia(d, pic.id, { dim: 30 })
    const item = buildItem(d, bibles, { kind: 'media', mediaId: pic.id }, DEFAULT_THEME)!
    expect(item.slides).toHaveLength(1)
    expect(item.slides[0].content).toEqual({ kind: 'image', file: 'p.jpg', dim: 30, credit: 'Photo: Bo · CC0 · Openverse' })
    updateMedia(d, pic.id, { showCredit: false })
    expect(buildItem(d, bibles, { kind: 'media', mediaId: pic.id }, DEFAULT_THEME)!.slides[0].content).toMatchObject({ credit: undefined })

    const vid = addMedia(d, { file: 'v.mp4', kind: 'video', name: 'Waves' })
    updateMedia(d, vid.id, { loop: true, sound: false })
    expect(buildItem(d, bibles, { kind: 'media', mediaId: vid.id }, DEFAULT_THEME)!.slides[0].content).toMatchObject({ kind: 'video', loop: true, sound: false })

    const snd = addMedia(d, { file: 's.mp3', kind: 'audio', name: 'Prelude' })
    expect(buildItem(d, bibles, { kind: 'media', mediaId: snd.id }, DEFAULT_THEME)!.slides[0].content).toEqual({ kind: 'audio', file: 's.mp3', title: 'Prelude' })
    expect(buildItem(d, bibles, { kind: 'media', mediaId: 999 }, DEFAULT_THEME)).toBeNull()
  })
})

describe('media helpers', () => {
  it('knows file kinds and types', () => {
    expect(mediaKindOf('A.JPG')).toBe('image')
    expect(mediaKindOf('loop.webm')).toBe('video')
    expect(mediaKindOf('hymn.mp3')).toBe('audio')
    expect(mediaKindOf('song.txt')).toBeNull()
    expect(mimeOf('x.mp4')).toBe('video/mp4')
  })

  it('recognises pictures by their first bytes', () => {
    expect(sniffImage(PNG)).toBe('png')
    expect(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg')
    expect(sniffImage(new TextEncoder().encode('<html>'))).toBeNull()
    expect(pictureExtension('text/html', new TextEncoder().encode('<html>'))).toBeNull()
    expect(pictureExtension('image/webp', new Uint8Array(16))).toBe('webp')
  })

  it('reads data: addresses', () => {
    const d = decodeDataUrl('data:image/png;base64,' + Buffer.from(PNG).toString('base64'))!
    expect(d.ext).toBe('png')
    expect(d.bytes.length).toBe(PNG.length)
    expect(decodeDataUrl('data:text/plain,hello')).toBeNull()
    expect(decodeDataUrl('https://example.com/x.png')).toBeNull()
  })

  it('answers byte ranges for video', () => {
    expect(parseRange(null, 100)).toBeNull()
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 })
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 })
    expect(parseRange('bytes=100-', 100)).toBe('invalid')
    expect(parseRange('items=1-2', 100)).toBe('invalid')
  })

  it('crops to the screen shape', () => {
    const stage = { width: 1920, height: 1080 }
    // A square picture: full width, centred band.
    expect(cropToScreen({ width: 1600, height: 1600 }, stage)).toEqual({ x: 0, y: 350, width: 1600, height: 900 })
    // A very wide picture: full height.
    expect(cropToScreen({ width: 4000, height: 1000 }, stage)).toEqual({ x: 1111, y: 0, width: 1778, height: 1000 })
    // Zoomed in and pushed to a corner: stays inside the picture.
    const r = cropToScreen({ width: 1600, height: 1600 }, stage, 2, 0, 1)
    expect(r).toEqual({ x: 0, y: 1150, width: 800, height: 450 })
  })

  it('suggests picture words from the words on a slide', () => {
    expect(suggestWords({ kind: 'song', text: 'The Lord is my shepherd\nI shall not want\nHe makes me lie down in green pastures' })).toEqual([
      'shepherd',
      'pastures',
      'makes',
      'green',
      'want'
    ])
    expect(suggestWords({ kind: 'image', file: 'x.jpg' })).toEqual([])
    expect(suggestWords(null)).toEqual([])
  })

  it('shows the logo on pictures but not videos by default', () => {
    const logo = { ...DEFAULT_LOGO, file: 'logo.png' }
    expect(logoShows(logo, 'image')).toBe(true)
    expect(logoShows(logo, 'video')).toBe(false)
    expect(logoShows({ ...logo, onVideos: true }, 'video')).toBe(true)
    expect(logoShows({ ...logo, onClear: false }, 'audio')).toBe(false)
  })
})
