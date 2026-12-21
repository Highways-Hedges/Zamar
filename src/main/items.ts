// Turn a song or a Bible passage into the slides the projector shows.

import type { DatabaseSync } from 'node:sqlite'
import type { ItemRef, PresentItem, Slide, Theme } from '../shared/types'
import { buildSongSlides } from '../shared/song'
import { fitVersions, fitVerses } from '../shared/bible'
import { getSong } from './songs'
import { getPresentation } from './presentations'
import type { BibleStore } from './bibles'
import { getMedia } from './media'

export function buildItem(db: DatabaseSync, bibles: BibleStore, ref: ItemRef, theme: Theme): PresentItem | null {
  if (ref.kind === 'media') {
    const m = getMedia(db, ref.mediaId)
    if (!m) return null
    const credit = m.showCredit && m.credit ? m.credit : undefined
    const content: Slide['content'] =
      m.kind === 'image'
        ? { kind: 'image', file: m.file, dim: m.dim, credit }
        : m.kind === 'video'
          ? { kind: 'video', file: m.file, loop: m.loop, sound: m.sound, dim: m.dim, credit }
          : { kind: 'audio', file: m.file, title: m.name }
    return { ref, title: m.name, subtitle: m.credit, slides: [{ label: m.name, content }] }
  }
  if (ref.kind === 'song') {
    const song = getSong(db, ref.songId)
    if (!song) return null
    const raw = buildSongSlides(song.lyrics, song.arrangement, song.linesPerSlide)
    const credit = [song.author, song.copyright].filter(Boolean).join(' · ')
    const slides: Slide[] = raw.map((s, i) => ({
      label: s.parts > 1 ? `${s.code} ${s.part}/${s.parts}` : s.code,
      content: {
        kind: 'song',
        text: s.text,
        // Song credit on the first and last slides, as licences usually ask.
        footer: i === 0 || i === raw.length - 1 ? [song.title, credit].filter(Boolean).join(' · ') : undefined
      }
    }))
    return {
      ref,
      title: song.title,
      subtitle: [song.author, song.copyright].filter(Boolean).join(' · '),
      slides
    }
  }
  if (ref.kind === 'presentation') {
    const p = getPresentation(db, ref.presentationId)
    if (!p) return null
    return {
      ref,
      title: p.title,
      subtitle: p.source,
      slides: p.slides.map((s) => ({
        label: s.label,
        content: s.file ? { kind: 'image', file: s.file } : { kind: 'song', text: s.text ?? '' }
      }))
    }
  }
  if (ref.kind !== 'bible') return null
  const info = bibles.get(ref.bibleId)
  if (!info) return null
  const verses = bibles.verses(ref.bibleId, ref.ref)
  if (!verses.length) return null
  const bookName = bibles.bookName(ref.bibleId, ref.ref.book)
  const footer = [info.abbreviation || info.name, info.copyright].filter(Boolean).join(' · ')
  // Two or three Bibles together: the same verses from each, under each other or side by side.
  const extra = [ref.parallelBibleId, ref.thirdBibleId]
    .filter((x, i, all): x is string => !!x && x !== ref.bibleId && all.indexOf(x) === i)
    .map((x) => bibles.get(x))
    .filter((b): b is NonNullable<typeof b> => !!b)
  if (extra.length) {
    const layout = ref.versionsLayout === 'side' ? 'side' : 'under'
    const all = [info, ...extra]
    const parts = fitVersions(
      verses,
      extra.map((b) => bibles.verses(b.id, ref.ref)),
      theme.bibleMaxChars,
      bookName,
      layout
    )
    const short = (b: typeof info) => b.abbreviation || b.name
    const names = all.map(short).join(' + ')
    return {
      ref,
      title: `${bibles.label(ref.bibleId, ref.ref)} (${names})`,
      subtitle: all.map((b) => b.name).join(' + '),
      slides: parts.map((p) => ({
        label: p.reference.replace(`${bookName} `, ''),
        content: {
          kind: 'bible',
          chunks: p.chunks,
          reference: p.reference,
          footer: [names, ...all.map((b) => b.copyright)].filter(Boolean).join(' · '),
          ...(p.others[0]?.length ? { parallel: { chunks: p.others[0], abbreviation: short(extra[0]) } } : {}),
          ...(p.others[1]?.length ? { third: { chunks: p.others[1], abbreviation: short(extra[1]) } } : {}),
          ...(layout === 'side' ? { columns: true, abbreviation: short(info) } : {})
        }
      }))
    }
  }
  const parts = fitVerses(verses, theme.bibleMaxChars, bookName)
  return {
    ref,
    title: `${bibles.label(ref.bibleId, ref.ref)} (${info.abbreviation})`,
    subtitle: info.name,
    slides: parts.map((p) => ({
      label: p.reference.replace(`${bookName} `, ''),
      content: { kind: 'bible', chunks: p.chunks, reference: p.reference, footer }
    }))
  }
}
