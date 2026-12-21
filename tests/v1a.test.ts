import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong, searchSongs, songTags } from '../src/main/songs'
import { addServiceItem, createService, moveServiceItem, serviceItems } from '../src/main/services'
import { buildItem, itemHooks } from '../src/main/items'
import { LiveController } from '../src/main/live'
import { openServiceFile, saveServiceFile } from '../src/main/safety/servicefile'
import { BibleStore } from '../src/main/bibles'
import { DEFAULT_LOGO, DEFAULT_THEME, type PresentItem, type Slide } from '../src/shared/types'
import { blockedWhenLocked, cleanOverlay, roomOverlay } from '../src/shared/safety'
import {
  addFix,
  applyFixes,
  cleanFixes,
  cleanLooks,
  cleanTextRef,
  countTags,
  hasTags,
  isBlankText,
  localDay,
  outlineShadow,
  parseSongQuery,
  slideWithoutBackground,
  splitTags,
  textTitle,
  uniqueLookName,
  withoutBackground
} from '../src/shared/v1a'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-v1a-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

const noBibles = () => new BibleStore(tmp(), path.join(tmp(), 'none'))

describe('typed and blank slides', () => {
  it('tidies what was typed and keeps at least one slide', () => {
    expect(cleanTextRef({ kind: 'text', title: '  Notices ', slides: ['\n\nWelcome!  \nTea after  \n\n', ''] })).toEqual({ kind: 'text', title: 'Notices', slides: ['Welcome!\nTea after', ''] })
    expect(cleanTextRef(null)).toEqual({ kind: 'text', title: '', slides: [''] })
    expect(cleanTextRef({ slides: Array.from({ length: 80 }, () => 'x') }).slides).toHaveLength(50)
    expect(isBlankText(cleanTextRef({ slides: ['', '  '] }))).toBe(true)
  })

  it('names itself from the title, the first line or "blank"', () => {
    expect(textTitle(cleanTextRef({ title: 'Offering', slides: ['x'] }), 'Blank', 'Words')).toBe('Offering')
    expect(textTitle(cleanTextRef({ slides: ['', '\nWelcome to church\nToday'] }), 'Blank', 'Words')).toBe('Welcome to church')
    expect(textTitle(cleanTextRef({ slides: [''] }), 'Blank', 'Words')).toBe('Blank')
  })

  it('builds slides every screen can draw, one per box', () => {
    const d = db()
    const item = buildItem(d, noBibles(), { kind: 'text', title: 'Notices', slides: ['Welcome', '', 'Tea after'] }, DEFAULT_THEME)!
    expect(item.title).toBe('Notices')
    expect(item.slides.map((s) => s.content)).toEqual([
      { kind: 'song', text: 'Welcome' },
      { kind: 'song', text: '' },
      { kind: 'song', text: 'Tea after' }
    ])
    expect(item.slides.map((s) => s.label)).toEqual(['1', '2', '3'])
  })

  it('travels inside the service file', () => {
    const a = db()
    const svc = createService(a, 'Today')
    addServiceItem(a, svc.id, { kind: 'text', title: 'Welcome', slides: ['Hello', ''] }, 'Welcome')
    addServiceItem(a, svc.id, { kind: 'text', title: '', slides: [''] }, 'Blank slide')
    const dir = tmp()
    const media = path.join(dir, 'media')
    fs.mkdirSync(media)
    const file = path.join(dir, 'today.zamar')
    const bibles = noBibles()
    const packed = saveServiceFile({ db: a, bibles, mediaDir: media, appVersion: '1.0.0', theme: DEFAULT_THEME, logo: DEFAULT_LOGO }, svc.id, file)
    expect(packed.skipped).toEqual([])
    const b = db()
    const bMedia = path.join(tmp(), 'media')
    fs.mkdirSync(bMedia)
    const r = openServiceFile({ db: b, bibles, mediaDir: bMedia }, file)
    expect(r.items).toBe(2)
    expect(serviceItems(b, r.serviceId).map((x) => [x.title, x.ref])).toEqual([
      ['Welcome', { kind: 'text', title: 'Welcome', slides: ['Hello', ''] }],
      ['Blank slide', { kind: 'text', title: '', slides: [''] }]
    ])
  })

  it('is allowed while the Sunday lock is on, like adding to the list', () => {
    for (const c of ['services:addText', 'services:editText', 'services:useLook', 'live:rehearse', 'live:noBackground', 'live:fixToday', 'live:unfixToday', 'looks:apply', 'looks:list', 'v1a:songTags'])
      expect(blockedWhenLocked(c), c).toBe(false)
    for (const c of ['looks:saveCurrent', 'looks:saveOver', 'looks:rename', 'looks:remove']) expect(blockedWhenLocked(c), c).toBe(true)
  })
})

describe('drag to reorder', () => {
  it('moves an item any distance in one go', () => {
    const d = db()
    const svc = createService(d, 'Today')
    for (const t of ['a', 'b', 'c', 'd', 'e']) addServiceItem(d, svc.id, { kind: 'text', title: t, slides: [t] }, t)
    const ids = serviceItems(d, svc.id).map((x) => x.id)
    expect(moveServiceItem(d, ids[4], -3).map((x) => x.title)).toEqual(['a', 'e', 'b', 'c', 'd'])
    expect(moveServiceItem(d, ids[0], 4).map((x) => x.title)).toEqual(['e', 'b', 'c', 'd', 'a'])
  })
})

describe('songs by tag', () => {
  it('splits and tidies tags', () => {
    expect(splitTags(' Hymn, christmas;  Good   Friday #youth, hymn')).toEqual(['hymn', 'christmas', 'good friday', 'youth'])
    expect(splitTags('')).toEqual([])
  })

  it('reads #tags and tag: out of a search', () => {
    expect(parseSongQuery('#christmas joy')).toEqual({ tags: ['christmas'], words: 'joy' })
    expect(parseSongQuery('tag:Hymn grace #"good friday"')).toEqual({ tags: ['hymn', 'good friday'], words: 'grace' })
    expect(parseSongQuery('amazing grace')).toEqual({ tags: [], words: 'amazing grace' })
    expect(parseSongQuery('C# minor')).toEqual({ tags: [], words: 'C# minor' })
  })

  it('matches a tag by its start', () => {
    expect(hasTags('Christmas, Advent', ['christ'])).toBe(true)
    expect(hasTags('Christmas, Advent', ['christmas', 'advent'])).toBe(true)
    expect(hasTags('Christmas', ['easter'])).toBe(false)
    expect(hasTags('', [])).toBe(true)
  })

  it('counts tags, most used first', () => {
    expect(countTags(['hymn, christmas', 'Hymn', 'easter'])).toEqual([
      { tag: 'hymn', count: 2 },
      { tag: 'christmas', count: 1 },
      { tag: 'easter', count: 1 }
    ])
  })

  it('finds songs by tag in search, with or without other words', () => {
    const d = db()
    saveSong(d, { ...base, title: 'Silent Night', tags: 'Christmas, carol', lyrics: 'Silent night, holy night\nAll is calm' })
    saveSong(d, { ...base, title: 'Joy to the World', tags: 'christmas', lyrics: 'Joy to the world the Lord is come' })
    saveSong(d, { ...base, title: 'Joyful Joyful', tags: 'hymn', lyrics: 'Joyful joyful we adore thee' })
    saveSong(d, { ...base, title: 'Christ Arose', tags: 'easter', lyrics: 'Low in the grave he lay' })
    expect(searchSongs(d, '#christmas').map((s) => s.title)).toEqual(['Joy to the World', 'Silent Night'])
    expect(searchSongs(d, '#christmas joy').map((s) => s.title)).toEqual(['Joy to the World'])
    expect(searchSongs(d, 'tag:hymn').map((s) => s.title)).toEqual(['Joyful Joyful'])
    expect(searchSongs(d, '#nothing')).toEqual([])
    // Plain words that are a tag also find songs tagged with it, after the word matches.
    expect(searchSongs(d, 'carol').map((s) => s.title)).toEqual(['Silent Night'])
    expect(searchSongs(d, 'easter').map((s) => s.title)).toEqual(['Christ Arose'])
    expect(searchSongs(d, '#christmas')[1].tags).toEqual(['christmas', 'carol'])
    expect(songTags(d)).toEqual([
      { tag: 'christmas', count: 2 },
      { tag: 'carol', count: 1 },
      { tag: 'easter', count: 1 },
      { tag: 'hymn', count: 1 }
    ])
  })
})

describe('saved looks', () => {
  it('keeps only well-formed looks, each id once', () => {
    const t = DEFAULT_THEME
    expect(cleanLooks([{ id: 'a', name: ' Christmas ', theme: t }, { id: 'a', name: 'dup', theme: t }, { id: '', theme: t }, null, { id: 'b', theme: null }]).map((l) => l.name)).toEqual(['Christmas'])
    expect(cleanLooks('nope')).toEqual([])
  })

  it('never gives two looks the same name', () => {
    const looks = cleanLooks([{ id: 'a', name: 'Christmas', theme: DEFAULT_THEME }, { id: 'b', name: 'Christmas (2)', theme: DEFAULT_THEME }])
    expect(uniqueLookName(looks, 'christmas')).toBe('christmas (3)')
    expect(uniqueLookName(looks, 'Easter')).toBe('Easter')
    expect(uniqueLookName(looks, '  ')).toBe('Look')
  })

  it('gives an item in the list its own look', () => {
    const d = db()
    const own = { ...DEFAULT_THEME, background: '#7A0000', bibleMaxChars: 100 }
    itemHooks.look = (id) => (id === 'xmas' ? own : null)
    try {
      const song = saveSong(d, { ...base, title: 'Silent Night', lyrics: 'Silent night' })
      expect(buildItem(d, noBibles(), { kind: 'song', songId: song.id, look: 'xmas' }, DEFAULT_THEME)!.theme).toEqual(own)
      expect(buildItem(d, noBibles(), { kind: 'song', songId: song.id }, DEFAULT_THEME)!.theme).toBeUndefined()
      // A look that was deleted falls back to the usual one.
      expect(buildItem(d, noBibles(), { kind: 'song', songId: song.id, look: 'gone' }, DEFAULT_THEME)!.theme).toBeUndefined()
    } finally {
      itemHooks.look = () => null
    }
  })

  it('draws an outline all round the letters', () => {
    expect(outlineShadow(0, '#000')).toBe('')
    const parts = outlineShadow(3, '#000').split(', ')
    expect(parts).toHaveLength(16)
    expect(parts[0]).toBe('3.00px 0.00px 0 #000')
  })
})

describe('clear only the background', () => {
  it('drops the picture and video, keeps the colour, words and sound', () => {
    const t = { ...DEFAULT_THEME, backgroundImage: 'a.jpg', backgroundVideo: 'b.mp4', background: '#123456' }
    expect(withoutBackground(t)).toMatchObject({ backgroundImage: null, backgroundVideo: null, background: '#123456' })
    expect(slideWithoutBackground({ kind: 'image', file: 'x.png' })).toBeNull()
    expect(slideWithoutBackground({ kind: 'video', file: 'x.mp4', loop: true, sound: true })).toBeNull()
    expect(slideWithoutBackground({ kind: 'song', text: 'hi' })).toEqual({ kind: 'song', text: 'hi' })
    expect(slideWithoutBackground({ kind: 'audio', file: 'x.mp3', title: 'x' })).toEqual({ kind: 'audio', file: 'x.mp3', title: 'x' })
  })

  it('stays on for words, and goes when a new picture is shown', () => {
    const live = new LiveController(path.join(tmp(), 'live.json'))
    const words: PresentItem = { ref: { kind: 'text', title: '', slides: ['a'] }, title: 'a', subtitle: '', slides: [{ label: '1', content: { kind: 'song', text: 'a' } }] }
    const picture: PresentItem = { ref: { kind: 'media', mediaId: 1 }, title: 'p', subtitle: '', slides: [{ label: 'p', content: { kind: 'image', file: 'p.png' } }] }
    live.show(words, 0, null)
    live.setNoBackground(true)
    live.show(words, 0, null)
    expect(live.state.noBackground).toBe(true)
    live.show(picture, 0, null)
    expect(live.state.noBackground).toBe(false)
  })
})

describe('rehearse', () => {
  const item = (title: string, n: number): PresentItem => ({
    ref: { kind: 'text', title, slides: [] },
    title,
    subtitle: '',
    slides: Array.from({ length: n }, (_, i): Slide => ({ label: String(i + 1), content: { kind: 'song', text: `${title} ${i + 1}` } }))
  })

  it('keeps the big screen where it was while the operator moves, and comes back to it', () => {
    const file = path.join(tmp(), 'live.json')
    const live = new LiveController(file)
    live.show(item('Countdown', 1), 0, 7)
    live.setRehearse(true)
    expect(live.rehearsing).toBe(true)
    expect(live.state.onAir).toEqual({ title: 'Countdown', label: '1', hidden: '' })
    live.show(item('Song', 4), 0, 8)
    live.step(1)
    live.setBlack(true)
    expect(live.state).toMatchObject({ index: 1, black: true, rehearse: true })
    expect(live.onAir()).toMatchObject({ index: 0, black: false, serviceItemId: 7 })
    expect(live.onAir().item?.title).toBe('Countdown')
    // A crash now must bring back what the room saw, not the practice.
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).item.title).toBe('Countdown')
    live.setRehearse(false)
    expect(live.rehearsing).toBe(false)
    expect(live.state).toMatchObject({ index: 0, black: false, serviceItemId: 7, rehearse: false })
    expect(live.state.item?.title).toBe('Countdown')
    expect(live.onAir()).toBe(live.state)
  })

  it('says what the big screen shows when it is blank', () => {
    const live = new LiveController(path.join(tmp(), 'live.json'))
    live.setBlack(true)
    live.setRehearse(true)
    expect(live.state.onAir?.hidden).toBe('black')
    live.setRehearse(true)
    live.setRehearse(false)
    live.setRehearse(false)
    expect(live.state.black).toBe(true)
  })
})

describe('fix a typo for today only', () => {
  const slides: Slide[] = [
    { label: 'V1', content: { kind: 'song', text: 'Amazing grace how sweet the sond\nThat saved a wretch like me' } },
    { label: 'V2', content: { kind: 'song', text: 'Twas grace that taught' } }
  ]
  const day = localDay(new Date(2026, 11, 27))

  it('changes only the matching slide of that song', () => {
    const fixes = addFix([], { songId: 1, from: slides[0].content.kind === 'song' ? slides[0].content.text : '', to: 'Amazing grace how sweet the sound\nThat saved a wretch like me', day })
    const out = applyFixes(slides, 1, fixes)
    expect(out[0].content).toMatchObject({ text: 'Amazing grace how sweet the sound\nThat saved a wretch like me' })
    expect(out[1]).toBe(slides[1])
    expect(applyFixes(slides, 2, fixes)).toBe(slides)
  })

  it('chains a second fix back to the song’s own words, and drops a fix that undoes itself', () => {
    let fixes = addFix([], { songId: 1, from: 'a', to: 'b', day })
    fixes = addFix(fixes, { songId: 1, from: 'b', to: 'c', day })
    expect(fixes).toEqual([{ songId: 1, from: 'a', to: 'c', day }])
    expect(addFix(fixes, { songId: 1, from: 'c', to: 'a', day })).toEqual([])
  })

  it('forgets yesterday’s fixes', () => {
    expect(cleanFixes([{ songId: 1, from: 'a', to: 'b', day: '2026-12-26' }, { songId: 1, from: 'c', to: 'd', day }, 'junk'], day)).toEqual([{ songId: 1, from: 'c', to: 'd', day }])
    expect(localDay(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('is used when the song is built, without touching the song', () => {
    const d = db()
    const song = saveSong(d, { ...base, title: 'Grace', lyrics: '[Verse 1]\nAmazing grace how sweet the sond' })
    itemHooks.fixes = () => [{ songId: song.id, from: 'Amazing grace how sweet the sond', to: 'Amazing grace how sweet the sound', day }]
    try {
      const item = buildItem(d, noBibles(), { kind: 'song', songId: song.id }, DEFAULT_THEME)!
      expect(item.slides[0].content).toMatchObject({ text: 'Amazing grace how sweet the sound' })
      expect(searchSongs(d, 'sond')[0].title).toBe('Grace')
    } finally {
      itemHooks.fixes = () => []
    }
  })
})

describe('a message for the singers only', () => {
  it('keeps who it is for, and stays off the big screen', () => {
    const o = cleanOverlay({ banner: { text: 'Two more choruses', place: 'top', until: null, to: 'stage' } })
    expect(o.banner).toMatchObject({ text: 'Two more choruses', to: 'stage' })
    expect(roomOverlay(o).banner).toBeNull()
    const all = cleanOverlay({ banner: { text: 'Car AB 123', place: 'bottom', until: null } })
    expect(all.banner?.to).toBeUndefined()
    expect(roomOverlay(all)).toBe(all)
  })
})
