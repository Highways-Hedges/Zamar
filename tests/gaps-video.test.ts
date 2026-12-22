// Old-format videos (.wmv, .avi…) inside a PowerPoint file are made into MP4s as the file comes in.
import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { migrate } from '../src/main/migrations'
import { Importer } from '../src/main/import'
import { deckVideos } from '../src/main/importers/pptx-video'
import { readPptx } from '../src/main/importers/pptx'
import { videoHook } from '../src/main/importers/video-hook'
import { convertFile } from '../src/main/next/keep-convert'
import { buildItem } from '../src/main/items'
import { searchPresentations } from '../src/main/presentations'
import type { BibleStore } from '../src/main/bibles'
import { DEFAULT_THEME } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-gaps-video-'))
const SERMON = path.join(__dirname, 'fixtures', 'sermon.pptx')
const T = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const fakeBibles = () => ({ list: () => [], newFileFor: () => ({ id: 'x', file: 'x' }), refresh() {}, remove() {} }) as unknown as BibleStore

const videoPic = (id: number) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Video ${id}"/><p:cNvPicPr/><p:nvPr><a:videoFile r:link="rIdV${id}"/></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="rIdP${id}"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic>`

/** The sermon deck with an old-format video on slide 2 and a kind nobody can convert on slide 3. */
function sermonWithOldVideo(old: { name: string; bytes: Uint8Array }): string {
  const files = unzipSync(new Uint8Array(fs.readFileSync(SERMON)))
  const add = (slide: number, id: number, target: string) => {
    files[`ppt/slides/slide${slide}.xml`] = strToU8(new TextDecoder().decode(files[`ppt/slides/slide${slide}.xml`]).replace('</p:spTree>', videoPic(id) + '</p:spTree>'))
    const rel = `ppt/slides/_rels/slide${slide}.xml.rels`
    files[rel] = strToU8(
      new TextDecoder().decode(files[rel]).replace('</Relationships>', `<Relationship Id="rIdV${id}" Type="${T}/video" Target="../media/${target}"/><Relationship Id="rIdP${id}" Type="${T}/image" Target="../media/image9.png"/></Relationships>`)
    )
  }
  files['ppt/media/image9.png'] = new Uint8Array([137, 80, 78, 71])
  files[`ppt/media/${old.name}`] = new Uint8Array(old.bytes)
  files['ppt/media/clip.swf'] = new Uint8Array([1, 2, 3])
  add(2, 30, old.name)
  add(3, 31, 'clip.swf')
  const file = path.join(tmp(), 'sermon old video.pptx')
  fs.writeFileSync(file, zipSync(files))
  return file
}

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}

afterEach(() => {
  videoHook.ready = null
  videoHook.convert = null
})

describe('old-format videos in PowerPoint files', () => {
  it('knows an old-format video inside the file from one it can do nothing with', () => {
    const deck = readPptx(new Uint8Array(fs.readFileSync(sermonWithOldVideo({ name: 'media1.wmv', bytes: new Uint8Array([9, 9]) }))))
    expect(deckVideos(deck)).toEqual([
      { slide: 2, name: 'media1.wmv', problem: 'format', path: 'ppt/media/media1.wmv' },
      { slide: 3, name: 'clip.swf', problem: 'format' }
    ])
  })

  it('without the converter they are left out, as before', async () => {
    const d = db()
    const imp = new Importer(d, fakeBibles(), tmp())
    const preview = await imp.previewPresentation(sermonWithOldVideo({ name: 'media1.wmv', bytes: new Uint8Array([9, 9]) }))
    expect(preview.presentation!.videos).toEqual({ count: 0, missing: [], odd: ['media1.wmv', 'clip.swf'] })
    const batch = await imp.commit(preview.id, [], { words: true })
    expect(batch.notes).toEqual(expect.arrayContaining(['videoFormat:media1.wmv', 'videoFormat:clip.swf']))
    expect(d.prepare("SELECT COUNT(*) AS n FROM media WHERE kind = 'video'").get()).toEqual({ n: 0 })
  })

  it('says so before and after when the video tool is not on this computer yet', async () => {
    const d = db()
    let asked = 0
    videoHook.ready = () => false
    videoHook.convert = async () => (asked++, { ok: false, reason: 'noTool' })
    const imp = new Importer(d, fakeBibles(), tmp())
    const preview = await imp.previewPresentation(sermonWithOldVideo({ name: 'media1.avi', bytes: new Uint8Array([9, 9]) }))
    expect(preview.presentation!.videos).toEqual({ count: 0, missing: [], odd: ['clip.swf'], convert: ['media1.avi'], toolReady: false })
    const batch = await imp.commit(preview.id, [], { words: true })
    expect(batch.notes).toEqual(expect.arrayContaining(['videoNeedsTool:media1.avi', 'videoFormat:clip.swf']))
    expect(asked).toBe(0)
    // The slide show itself still comes in.
    expect(searchPresentations(d, '')).toHaveLength(1)
  })

  it('a video that will not convert does not stop the slides coming in', async () => {
    const d = db()
    const seen: string[] = []
    videoHook.ready = () => true
    videoHook.convert = async (input) => {
      seen.push(path.basename(input) + ':' + fs.readFileSync(input).length)
      return { ok: false, reason: 'failed', detail: 'not a video' }
    }
    const imp = new Importer(d, fakeBibles(), tmp())
    const preview = await imp.previewPresentation(sermonWithOldVideo({ name: 'media1.mpg', bytes: new Uint8Array([9, 9, 9]) }))
    expect(preview.presentation!.videos).toMatchObject({ convert: ['media1.mpg'], toolReady: true })
    const batch = await imp.commit(preview.id, [], { words: true })
    expect(seen).toEqual(['video.mpg:3'])
    expect(batch.notes).toContain('videoFormat:media1.mpg')
    expect(searchPresentations(d, '')).toHaveLength(1)
  })

  const ffmpeg = ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg'].find((p) => fs.existsSync(p))
  it.skipIf(!ffmpeg)('really converts a small .avi from a slide and makes the slide play the MP4', async () => {
    const d = db()
    const media = tmp()
    const avi = path.join(tmp(), 'clip.avi')
    execFileSync(ffmpeg!, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=1', '-c:v', 'mpeg4', avi])
    const temps: string[] = []
    videoHook.ready = () => true
    videoHook.convert = (input) => {
      temps.push(input)
      return convertFile(ffmpeg!, media, input).done
    }
    const imp = new Importer(d, fakeBibles(), media)
    const preview = await imp.previewPresentation(sermonWithOldVideo({ name: 'media1.avi', bytes: new Uint8Array(fs.readFileSync(avi)) }))
    const batch = await imp.commit(preview.id, [], { words: true })
    expect(batch.notes).toEqual(expect.arrayContaining(['videoConverted:media1.avi', 'videos:1', 'videoFormat:clip.swf']))
    const videos = d.prepare("SELECT file, name FROM media WHERE kind = 'video'").all() as { file: string; name: string }[]
    expect(videos).toHaveLength(1)
    expect(videos[0].file).toMatch(/^[0-9a-f]{32}\.mp4$/)
    expect(fs.statSync(path.join(media, videos[0].file)).size).toBeGreaterThan(1000)
    const show = searchPresentations(d, '')[0]
    const item = buildItem(d, fakeBibles(), { kind: 'presentation', presentationId: show.id }, DEFAULT_THEME)!
    expect(item.slides[1].content).toMatchObject({ kind: 'video', file: videos[0].file })
    // The temporary copy made for the converter is gone, and nothing but the MP4 is left in the media folder.
    expect(temps).toHaveLength(1)
    expect(fs.existsSync(temps[0])).toBe(false)
    expect(fs.readdirSync(media)).toEqual([videos[0].file])
  }, 60_000)
})
