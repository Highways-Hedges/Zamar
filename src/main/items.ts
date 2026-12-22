// Turn a song or a Bible passage into the slides the projector shows.

import type { DatabaseSync } from 'node:sqlite'
import type { ItemRef, PresentItem, Slide, Theme } from '../shared/types'
import { buildSongSlides } from '../shared/song'
import { fitVersions, fitVerses } from '../shared/bible'
import { getSong } from './songs'
import { getPresentation } from './presentations'
import type { BibleStore } from './bibles'
import { getMedia } from './media'
import { songKey, transposeKey as transposeKeyFor, transposeText } from '../shared/chords'
import { cleanSongExtras } from '../shared/song-usage'

/** The song settings, read straight from the library (Settings > Songs). */
function songSettings(db: DatabaseSync) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'songs.extra'").get() as { value: string } | undefined
  try {
    return cleanSongExtras(row ? JSON.parse(row.value) : null)
  } catch {
    return cleanSongExtras(null)
  }
}
import { applyFixes, cleanTextRef, textSlides, textTitle, type TodayFix } from '../shared/v1a'

/**
 * Set once at start-up (src/main/v1a.ts): today's typo fixes, the theme of a
 * saved look, and the words for typed slides. Every caller of buildItem then
 * gets the same slides, whether it is the window, the phone remote or the check.
 */
export const itemHooks: {
  fixes(): TodayFix[]
  look(id: string): Theme | null
  blankName: string
  textName: string
  slideLabel(n: number): string
  /** An item's own word effects (src/main/next/edit-fx.ts). */
  fx(db: DatabaseSync, ref: ItemRef): ItemFx | null
} = { fixes: () => [], look: () => null, blankName: 'Blank', textName: 'Words', slideLabel: (n) => String(n), fx: () => null }
import { mediaKindOf } from '../shared/media'
import { attachFx, type ItemFx } from '../shared/next/edit-fx'

export function buildItem(db: DatabaseSync, bibles: BibleStore, ref: ItemRef, theme: Theme): PresentItem | null {
  // A saved look for this one item replaces the usual look, also for how verses are split.
  const own = ref.look ? itemHooks.look(ref.look) : null
  const item = buildPlain(db, bibles, ref, own ?? theme)
  if (item && own) item.theme = own
  return item ? attachFx(item, itemHooks.fx(db, ref)) : item
}

function buildPlain(db: DatabaseSync, bibles: BibleStore, ref: ItemRef, theme: Theme): PresentItem | null {
  if (ref.kind === 'text') {
    const t = cleanTextRef(ref)
    return { ref, title: textTitle(t, itemHooks.blankName, itemHooks.textName), subtitle: '', slides: textSlides(t, itemHooks.slideLabel) }
  }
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
    const extra = songSettings(db)
    const raw = buildSongSlides(song.lyrics, song.arrangement, song.linesPerSlide, extra.second === 'off' ? '' : song.lyrics2)
    const credit = [song.author, song.copyright].filter(Boolean).join(' · ')
    const key = songKey(song.lyrics, song.key)
    const built: Slide[] = raw.map((s, i) => {
      const content: Extract<Slide['content'], { kind: 'song' }> = {
        kind: 'song',
        text: s.text,
        // Song credit on the first and last slides, as licences usually ask.
        footer: i === 0 || i === raw.length - 1 ? [song.title, credit].filter(Boolean).join(' · ') : undefined
      }
      // Chords travel with the slide for the singers' screen, already in the band's key.
      if (s.chords) content.chords = transposeText(s.chords, song.transpose, key)
      if (s.second) {
        content.second = s.second
        content.secondLayout = extra.second === 'block' ? 'block' : 'lines'
      }
      return { label: s.parts > 1 ? `${s.code} ${s.part}/${s.parts}` : s.code, content }
    })
    // Words fixed on screen "for today only" (src/shared/v1a.ts).
    const slides = applyFixes(built, song.id, itemHooks.fixes())
    return {
      ref,
      title: song.title,
      subtitle: [song.author, song.copyright].filter(Boolean).join(' · '),
      slides,
      ...(key ? { key: transposeKeyFor(key, song.transpose) } : {}),
      ...(key && song.capo && slides.some((s) => s.content.kind === 'song' && s.content.chords) ? { capo: song.capo } : {})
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
        // A slide with a video (from a PowerPoint file) plays it full screen.
        content: s.file
          ? mediaKindOf(s.file) === 'video'
            ? { kind: 'video', file: s.file, loop: false, sound: true }
            : { kind: 'image', file: s.file }
          : { kind: 'song', text: s.text ?? '' }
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
