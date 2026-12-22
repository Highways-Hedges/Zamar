// More of other programs' service files: ProPresenter 6 playlists, PowerPoint
// items inside OpenLP services, and several service files at once.
// The other programs' files are made here by hand in the layouts they use.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { migrate } from '../src/main/migrations'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { Importer, type PictureMaker } from '../src/main/import'
import { APP_EXTENSIONS } from '../src/main/importers/apps'
import { readOpenLpService } from '../src/main/importers/openlp-service'
import { readPro6Playlist } from '../src/main/importers/pro6-playlist'
import { getPresentation } from '../src/main/presentations'
import { listServices, serviceItems } from '../src/main/services'
import { getSong, saveSong, searchSongs } from '../src/main/songs'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-gaps-bring-'))
const SERMON = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'sermon.pptx')))
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 7, 7])

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  d.exec('PRAGMA foreign_keys = ON')
  migrate(d)
  return d
}

/** A library with one small Bible, short name TST. */
function bibles(): BibleStore {
  const dir = path.join(tmp(), 'bibles')
  fs.mkdirSync(dir)
  writeBibleFile(path.join(dir, 'test.zbible'), {
    meta: { name: 'Test Bible', abbreviation: 'TST', language: 'en' },
    books: [{ code: 'JHN', name: '', verses: Array.from({ length: 36 }, (_, i) => ({ chapter: 3, verse: i + 1, text: `John three verse ${i + 1}.` })) }]
  } as never)
  return new BibleStore(null, dir)
}

// ---------------------------------------------------------------- ProPresenter 6

const b64 = (t: string) => Buffer.from(t, 'utf8').toString('base64')
const slide = (...texts: string[]) =>
  `<RVDisplaySlide enabled="true"><array rvXMLIvarName="displayElements">${texts.map((t) => `<RVTextElement><NSString rvXMLIvarName="PlainText">${b64(t)}</NSString></RVTextElement>`).join('')}</array></RVDisplaySlide>`

function pro6Song(title: string, verses: string[]): Uint8Array {
  return strToU8(
    `<?xml version="1.0" encoding="utf-8"?><RVPresentationDocument versionNumber="600" category="Song" CCLISongTitle="${title}"><array rvXMLIvarName="groups">${verses
      .map((v, i) => `<RVSlideGrouping name="Verse ${i + 1}" uuid="G${i}"><array rvXMLIvarName="slides">${slide(v)}</array></RVSlideGrouping>`)
      .join('')}</array></RVPresentationDocument>`
  )
}

/** A passage as ProPresenter 6's Bible panel makes it: the verse, and the reference in a text box of its own. */
function pro6Passage(): Uint8Array {
  return strToU8(
    `<?xml version="1.0" encoding="utf-8"?><RVPresentationDocument versionNumber="600" category="Bible"><array rvXMLIvarName="groups"><RVSlideGrouping name="" uuid="B1"><array rvXMLIvarName="slides">${slide('For God so loved the world', 'John 3:16 (TST)')}${slide(
      'For God sent not his Son',
      'John 3:17 (TST)'
    )}</array></RVSlideGrouping></array></RVPresentationDocument>`
  )
}

function pro6Playlist(): Uint8Array {
  const lib = 'C%3A%5CUsers%5Cav%5CDocuments%5CProPresenter6%5C'
  const doc = (name: string, file: string) => `<RVDocumentCue UUID="u-${file}" displayName="${name}" filePath="${lib}${encodeURIComponent(file)}" selectedArrangementID="" actionType="0" timeStamp="0" delayTime="0"/>`
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<RVPlaylistDocument versionNumber="600" os="1" buildNumber="6016">
 <RVPlaylistNode displayName="root" UUID="r" smartDirectoryURL="" modifiedDate="2026-12-20T10:00:00+00:00" type="0" isExpanded="true" hotFolderType="2" rvXMLIvarName="rootNode">
  <array rvXMLIvarName="children">
   <RVPlaylistNode displayName="Old folder" UUID="f" type="2" isExpanded="false" hotFolderType="2"><array rvXMLIvarName="children"/><array rvXMLIvarName="events"/></RVPlaylistNode>
   <RVPlaylistNode displayName="Sunday 28 Dec" UUID="p" type="3" isExpanded="false" hotFolderType="2">
    <array rvXMLIvarName="children">
     <RVHeaderCue UUID="h" displayName="Worship" actionType="0" timeStamp="0" delayTime="0" timerType="0"/>
     ${doc('Amazing Grace', 'Amazing Grace.pro6')}
     ${doc('John 3:16-17 (TST)', 'John 3_16-17 (TST).pro6')}
     <RVMediaCue UUID="m" displayName="Offering loop" actionType="0"><RVVideoElement displayName="Offering loop" source="file:///C:/Users/av/Videos/Offering%20loop.mp4" format="mp4"/></RVMediaCue>
     ${doc('Sermon slides', 'Sermon slides.pro6')}
     ${doc('Announcements', 'Announcements.pro6')}
     ${doc('Amazing Grace', 'Amazing Grace.pro6')}
    </array>
    <array rvXMLIvarName="events"/>
   </RVPlaylistNode>
  </array>
  <array rvXMLIvarName="events"/>
 </RVPlaylistNode>
 <array rvXMLIvarName="deletions"/><array rvXMLIvarName="tags"/>
</RVPlaylistDocument>`
  return zipSync({
    'data.pro6pl': strToU8(xml),
    'Amazing Grace.pro6': pro6Song('Amazing Grace', ['Amazing grace, how sweet the sound', 'Through many dangers, toils and snares']),
    'John 3_16-17 (TST).pro6': pro6Passage(),
    // A document with no words at all (pictures only).
    'Announcements.pro6': strToU8('<RVPresentationDocument versionNumber="600" category="Presentation"><array rvXMLIvarName="groups"/></RVPresentationDocument>'),
    'media/Offering loop.mp4': MP4,
    'media/Blue hills.jpg': JPG,
    '__MACOSX/._data.pro6pl': new Uint8Array([0])
  })
}

describe('ProPresenter 6 playlists', () => {
  it('reads the playlist in order, with passages, media and backgrounds', () => {
    const list = readPro6Playlist(pro6Playlist(), 'export.pro6plx')
    expect(list.name).toBe('Sunday 28 Dec')
    expect(list.entries.map((e) => (e.kind === 'song' ? e.song.title : e.kind))).toEqual(['Amazing Grace', 'bible', 'media', 'Amazing Grace'])
    // The reference ProPresenter shows on each slide is not part of the verse.
    expect(list.entries[1]).toEqual({ kind: 'bible', title: 'John 3:16-17 (TST)', reference: 'John 3:16-17', version: 'TST', slides: ['For God so loved the world', 'For God sent not his Son'] })
    expect(list.entries[2]).toMatchObject({ media: { name: 'Offering loop', kind: 'video', data: MP4 } })
    // The same song twice is one song.
    expect((list.entries[0] as { song: unknown }).song).toBe((list.entries[3] as { song: unknown }).song)
    // One document is not in the file, one has no words. The header "Worship" is only a divider.
    expect(list.skipped).toEqual(['Sermon slides', 'Announcements'])
    expect(list.backgrounds.map((m) => [m.name, m.kind])).toEqual([['Blue hills', 'image']])
  })

  it('falls back to the documents in the file, and says what is wrong with other files', () => {
    const list = readPro6Playlist(zipSync({ 'data.pro6pl': strToU8('<broken'), 'b/Second.pro6': pro6Song('Second', ['two']), 'a/First.pro6': pro6Song('First', ['one']) }), 'Evening.pro6plx')
    expect(list.name).toBe('Evening')
    expect(list.entries).toHaveLength(2)
    expect(() => readPro6Playlist(zipSync({ 'readme.txt': strToU8('x') }), 'x.pro6plx')).toThrow(/no playlist inside/)
    expect(() => readPro6Playlist(strToU8('nope'), 'x.pro6plx')).toThrow(/could not be opened/)
  })

  it('makes the service list: the passage from the same Bible in Zamar, the video in Media', async () => {
    const d = db()
    const store = bibles()
    const imp = new Importer(d, store, tmp())
    expect(APP_EXTENSIONS).toContain('pro6plx')
    const preview = imp.previewApps([{ name: 'C:\\exports\\Sunday.pro6plx', data: pro6Playlist() }])
    expect(preview.songs.map((s) => s.title)).toEqual(['Amazing Grace'])
    expect(preview.service).toMatchObject({ name: 'Sunday 28 Dec', items: 4, skipped: ['Sermon slides', 'Announcements'] })
    expect(preview.service!.lines!.map((l) => l.kind)).toEqual(['song', 'bible', 'media', 'song'])
    expect(preview.service!.lines![1]).toMatchObject({ passage: 'same', bible: 'TST' })
    const batch = await imp.commit(preview.id, [0])
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => i.ref.kind)).toEqual(['song', 'bible', 'media', 'song'])
    expect(items[1].ref).toMatchObject({ kind: 'bible', ref: { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 17 } })
    expect(batch.mediaAdded).toBe(2)
    imp.undo(batch.id)
    expect(listServices(d).some((s) => s.name === 'Sunday 28 Dec')).toBe(false)
    store.closeAll()
  })
})

// ---------------------------------------------------------------- PowerPoint items in OpenLP services

const olpItem = (header: Record<string, unknown>, data: unknown[]) => ({ serviceitem: { header: { footer: [], ...header }, data } })
const olpSong = (title: string, words: string) => olpItem({ name: 'songs', plugin: 'songs', title }, [{ title, raw_slide: words, verseTag: 'V1' }])

/** An OpenLP service with a PowerPoint item. OpenLP 2 keeps the file under its own name, OpenLP 3 under its checksum. */
function oszWithSlides(version: 2 | 3, deck: Uint8Array = SERMON): Uint8Array {
  const hash = 'c0ffee'.repeat(10) + 'abcd'
  const frames = [1, 2, 3].map((n) =>
    version === 3
      ? { title: 'Sermon notes.pptx', image: `thumbnails/${hash}/slide${n}.png`, path: 'C:/Users/pc/Documents/Sermon notes.pptx', display_title: `Slide ${n}`, notes: '', file_hash: hash }
      : { title: 'Sermon notes.pptx', image: `C:/Users/pc/AppData/openlp/presentations/thumbnails/slide${n}.png`, path: 'C:/Users/pc/Documents' }
  )
  const header = { name: 'presentations', plugin: 'presentations', title: 'Sermon notes.pptx', processor: 'Powerpoint', ...(version === 3 ? { sha256_file_hash: hash, stored_filename: `${hash}.pptx` } : {}) }
  const osj = [{ openlp_core: { 'lite-service': false } }, olpSong('Amazing Grace', 'Amazing grace, how sweet the sound'), olpItem(header, frames), olpItem({ name: 'presentations', plugin: 'presentations', title: 'Left at home.pptx' }, [{ title: 'Left at home.pptx' }])]
  return zipSync({
    'service_data.osj': strToU8(JSON.stringify(osj)),
    [version === 3 ? `${hash}.pptx` : 'Sermon notes.pptx']: deck,
    [`thumbnails/${hash}/slide1.png`]: new Uint8Array([137, 80, 78, 71])
  })
}

describe('PowerPoint items inside OpenLP services', () => {
  it('finds the file under its own name (OpenLP 2) and under its checksum (OpenLP 3)', () => {
    for (const version of [2, 3] as const) {
      const list = readOpenLpService(oszWithSlides(version), 'Sunday.osz')
      expect(list.entries.map((e) => e.kind)).toEqual(['song', 'slides'])
      expect(list.entries[1]).toMatchObject({ kind: 'slides', title: 'Sermon notes', file: { name: 'Sermon notes.pptx', ext: 'pptx' } })
      expect((list.entries[1] as { file: { data: Uint8Array } }).file.data).toEqual(SERMON)
      // A PowerPoint that was not saved inside the service file cannot come along. Thumbnails are not backgrounds.
      expect(list.skipped).toEqual(['Left at home.pptx'])
      expect(list.backgrounds).toEqual([])
    }
  })

  it('brings it in as pictures of the slides when this computer can make them, in its place in the list', async () => {
    const d = db()
    const media = tmp()
    const seen: string[] = []
    const maker: PictureMaker = {
      tools: async () => ['zamar'],
      toPptx: async () => null,
      pictures: async (file, _tool, deck) => {
        seen.push(path.basename(file) + ':' + fs.existsSync(file))
        return deck!.slides.filter((s) => !s.hidden).map((_, i) => new Uint8Array([137, 80, 78, 71, i]))
      }
    }
    const imp = new Importer(d, bibles(), media, maker)
    const preview = imp.previewApps([{ name: 'Sunday.osz', data: oszWithSlides(3) }])
    expect(preview.service).toMatchObject({ items: 2, skipped: ['Left at home.pptx'] })
    expect(preview.service!.lines![1]).toEqual({ kind: 'slides', title: 'Sermon notes', slides: 3 })
    const batch = await imp.commit(preview.id, [0])
    expect(seen).toEqual(['Sermon notes.pptx:true'])
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => [i.ref.kind, i.title])).toEqual([['song', 'Amazing Grace'], ['presentation', 'Sermon notes']])
    const show = getPresentation(d, (items[1].ref as { presentationId: number }).presentationId)!
    expect(show).toMatchObject({ mode: 'pictures', title: 'Sermon notes' })
    expect(show.slides).toHaveLength(3)
    expect(show.slides.every((s) => !!s.file && fs.existsSync(path.join(media, s.file)))).toBe(true)
    // The choice made for this service is not remembered as the person's own choice for PowerPoint files.
    expect(d.prepare("SELECT value FROM settings WHERE key = 'import.presentationChoice'").get()).toBeUndefined()
    // Undo takes the slide show away with the list and the song.
    imp.undo(batch.id)
    expect(getPresentation(d, show.id)).toBeNull()
    expect(listServices(d).some((s) => s.name === 'Sunday')).toBe(false)
    expect(searchSongs(d, 'amazing')).toHaveLength(0)
  })

  it('uses the words when pictures cannot be made, and leaves a broken file out with a note', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const preview = imp.previewApps([{ name: 'Sunday.osz', data: oszWithSlides(2) }])
    const batch = await imp.commit(preview.id, [0])
    const items = serviceItems(d, batch.serviceId!)
    expect(items.map((i) => i.ref.kind)).toEqual(['song', 'presentation'])
    const show = getPresentation(d, (items[1].ref as { presentationId: number }).presentationId)!
    expect(show.mode).toBe('words')
    expect(show.slides.some((s) => (s.text ?? '').trim().length > 0)).toBe(true)

    // A file that is not a PowerPoint at all is known before anything is saved.
    const broken = imp.previewApps([{ name: 'Broken.osz', data: oszWithSlides(2, strToU8('not a zip')) }])
    expect(broken.service).toMatchObject({ items: 1, skipped: ['Left at home.pptx', 'Sermon notes'] })
  })
})

// ---------------------------------------------------------------- several service files at once

describe('several service files at once', () => {
  const osz = (...items: unknown[]) => zipSync({ 'service_data.osj': strToU8(JSON.stringify([{ openlp_core: {} }, ...items])) })

  it('makes one list per file, adds a shared song once, and undoes all of it in one go', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const already = saveSong(d, { title: 'Be Thou My Vision', author: '', copyright: '', ccli: '', tags: '', lyrics: '[Verse 1]\nBe thou my vision', arrangement: '', linesPerSlide: 2 })
    const preview = imp.previewApps([
      { name: 'Morning.osz', data: osz(olpSong('Amazing Grace', 'Amazing grace, how sweet the sound'), olpSong('Be Thou My Vision', 'Be thou my vision'), olpItem({ name: 'custom', plugin: 'custom', title: 'Notices' }, [{ raw_slide: 'Welcome!' }])) },
      { name: 'Evening.osz', data: osz(olpSong('Abide With Me', 'Abide with me, fast falls the eventide'), olpSong('Amazing Grace', 'Amazing grace, how sweet the sound')) },
      { name: 'Sunday.pro6plx', data: pro6Playlist() },
      { name: 'Empty.osz', data: osz(olpItem({ name: 'presentations', plugin: 'presentations', title: 'x.pptx' }, [])) }
    ])
    expect(preview.services!.map((s) => [s.name, s.items])).toEqual([['Morning', 3], ['Evening', 2], ['Sunday 28 Dec', 4]])
    expect(preview.service).toEqual(preview.services![0])
    // "Amazing Grace" is in all three files: new once, then a duplicate.
    expect(preview.songs.map((s) => [s.title, s.status, s.sourceFile])).toEqual([
      ['Amazing Grace', 'new', 'Morning.osz'],
      ['Be Thou My Vision', 'duplicate', 'Morning.osz'],
      ['Abide With Me', 'new', 'Evening.osz'],
      ['Amazing Grace', 'duplicate', 'Evening.osz'],
      ['Amazing Grace', 'duplicate', 'Sunday.pro6plx'],
      ['Empty.osz', 'error', 'Empty.osz']
    ])
    const batch = await imp.commit(preview.id, [0, 2])
    expect(batch.serviceIds).toHaveLength(3)
    expect(batch.serviceId).toBe(batch.serviceIds![0])
    const lists = batch.serviceIds!.map((id) => serviceItems(d, id))
    expect(lists.map((l) => l.map((i) => i.title))).toEqual([
      ['Amazing Grace', 'Be Thou My Vision', 'Notices'],
      ['Abide With Me', 'Amazing Grace'],
      ['Amazing Grace', expect.stringContaining('John 3:16'), 'Offering loop', 'Amazing Grace']
    ])
    // One "Amazing Grace" in the library, used by all three lists; the song Zamar already had is used as it is.
    expect(searchSongs(d, 'amazing')).toHaveLength(1)
    const grace = searchSongs(d, 'amazing')[0].id
    expect(lists.flat().filter((i) => i.ref.kind === 'song' && i.ref.songId === grace)).toHaveLength(4)
    expect(lists[0][1].ref).toEqual({ kind: 'song', songId: already.id })
    const before = listServices(d).length
    imp.undo(batch.id)
    expect(listServices(d)).toHaveLength(before - 3)
    expect(searchSongs(d, 'amazing')).toHaveLength(0)
    expect(getSong(d, already.id)).not.toBeNull()
  })

  it('tells two files with the same name apart, and one file still works as before', async () => {
    const d = db()
    const imp = new Importer(d, bibles(), tmp())
    const two = imp.previewApps([
      { name: '/a/Sunday.osz', data: osz(olpSong('One', 'one')) },
      { name: '/b/Sunday.osz', data: osz(olpSong('Two', 'two')) }
    ])
    expect(two.services!.map((s) => s.name)).toEqual(['Sunday', 'Sunday (2)'])
    const one = imp.previewApps([{ name: '/a/Sunday.osz', data: osz(olpSong('One', 'one')) }])
    expect(one.services).toHaveLength(1)
    const batch = await imp.commit(one.id, [0])
    expect(batch.serviceId).toBeGreaterThan(0)
    expect(batch.serviceIds).toBeUndefined()
    // What an older Zamar remembered about a batch (one number) is still understood.
    expect(JSON.parse((d.prepare("SELECT value FROM settings WHERE key = 'import.batchServices'").get() as { value: string }).value)).toEqual({ [batch.id]: batch.serviceId })
    imp.undo(batch.id)
    expect(listServices(d).some((s) => s.id === batch.serviceId)).toBe(false)
  })
})
