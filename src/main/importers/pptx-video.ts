// Videos inside PowerPoint files. A video on a slide is a picture (its first
// frame) with a link to the video: <a:videoFile r:link="rId2"/> and, since
// PowerPoint 2010, <p14:media r:embed="rId3"/>. Embedded videos live in
// ppt/media/ inside the .pptx; linked ones are somewhere else on the computer
// that made the file, so they cannot come along.

import { children, decodeText, descendants, parseXmlTree, resolveZipPath } from './common'
import type { Deck } from './pptx'
import { VIDEO_EXTENSIONS } from '../../shared/media'
import { isOldVideo } from '../../shared/next/keep-logic'

export interface SlideVideo {
  /** 1-based slide number, as in DeckSlide.number. */
  slide: number
  /** Path inside the zip, for a video that is inside the file. */
  path?: string
  /** File name of the video. */
  name: string
  /**
   * Why it cannot be played as it is: 'linked' (not inside the file) or 'format'
   * (a kind of video Zamar cannot play). An old-format video that can be made
   * into an MP4 (.wmv, .avi, .mpg…) has 'format' and still says where it is (path).
   */
  problem?: 'linked' | 'format'
}

interface Rel {
  target: string
  external: boolean
  type: string
}

function rels(files: Record<string, Uint8Array>, part: string): Map<string, Rel> {
  const parts = part.split('/')
  const name = parts.pop()!
  const data = files[[...parts, '_rels', name + '.rels'].join('/')]
  const map = new Map<string, Rel>()
  if (!data) return map
  for (const r of children(parseXmlTree(decodeText(data)), 'Relationship')) {
    const external = r.attrs.TargetMode === 'External'
    map.set(r.attrs.Id, {
      target: external ? r.attrs.Target : resolveZipPath(part, r.attrs.Target),
      external,
      type: (r.attrs.Type ?? '').split('/').pop() ?? ''
    })
  }
  return map
}

function fileNameOf(target: string): string {
  let t = target
  try {
    t = decodeURIComponent(target)
  } catch {
    // keep as is
  }
  return t.split(/[\\/]/).pop() || target
}

/** The first video on each slide of a deck, in slide order. */
export function deckVideos(deck: Deck): SlideVideo[] {
  const files = deck.files
  const presRels = rels(files, 'ppt/presentation.xml')
  const pres = files['ppt/presentation.xml'] ? parseXmlTree(decodeText(files['ppt/presentation.xml'])) : undefined
  const ids = descendants(pres, 'sldId')
  const out: SlideVideo[] = []
  ids.forEach((sid, i) => {
    const part = presRels.get(sid.attrs['r:id'])?.target
    if (!part || !files[part]) return
    const tree = parseXmlTree(decodeText(files[part]))
    const slideRels = rels(files, part)
    for (const pic of descendants(tree, 'pic')) {
      // Sound clips use the same <p14:media> link: leave them out.
      if (!descendants(pic, 'videoFile').length && (descendants(pic, 'audioFile').length || descendants(pic, 'wavAudioFile').length)) continue
      // Every relationship id the picture points to as a video.
      const refs = [...descendants(pic, 'videoFile'), ...descendants(pic, 'media')]
        .flatMap((n) => [n.attrs['r:embed'], n.attrs['r:link']])
        .filter((x): x is string => !!x)
      if (!refs.length) continue
      const targets = refs.map((r) => slideRels.get(r)).filter((r): r is Rel => !!r)
      const inside = targets.find((t) => !t.external && files[t.target])
      if (inside) {
        const name = fileNameOf(inside.target)
        const ext = name.toLowerCase().split('.').pop() ?? ''
        if (VIDEO_EXTENSIONS.includes(ext)) out.push({ slide: i + 1, path: inside.target, name })
        else out.push({ slide: i + 1, name, problem: 'format', ...(isOldVideo(name) ? { path: inside.target } : {}) })
      } else if (targets.length) {
        out.push({ slide: i + 1, name: fileNameOf(targets[0].target), problem: 'linked' })
      } else continue
      break
    }
  })
  return out
}
