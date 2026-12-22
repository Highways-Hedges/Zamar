// "What's new": a short page shown once, the first time Zamar starts after an
// update. The notes are ordinary words (src/shared/next/guide.ts), so they come
// in Simple and Pro wording and can be translated like everything else.

import { compareVersions } from '../system'
import type { WordKey } from '../words'

export interface WhatsNewItem {
  title: WordKey
  body: WordKey
}

export interface WhatsNewNote {
  /** The version these things arrived in. */
  version: string
  items: WhatsNewItem[]
}

/**
 * Newest first. To announce something, add an item to the version it ships in
 * (or a new version at the top) and its two words to a words file.
 */
export const WHATS_NEW: WhatsNewNote[] = [
  {
    version: '1.1.0',
    items: [
      { title: 'guide.new.autocheck.title', body: 'guide.new.autocheck.body' },
      { title: 'guide.new.oldvideo.title', body: 'guide.new.oldvideo.body' },
      { title: 'guide.new.backup.title', body: 'guide.new.backup.body' },
      { title: 'guide.new.undo.title', body: 'guide.new.undo.body' },
      { title: 'guide.new.lists.title', body: 'guide.new.lists.body' },
      { title: 'guide.new.passages.title', body: 'guide.new.passages.body' },
      { title: 'guide.new.sword.title', body: 'guide.new.sword.body' },
      { title: 'guide.new.ownfx.title', body: 'guide.new.ownfx.body' },
      { title: 'guide.new.accent.title', body: 'guide.new.accent.body' },
      { title: 'guide.new.stagebibles.title', body: 'guide.new.stagebibles.body' },
      { title: 'guide.new.urdu.title', body: 'guide.new.urdu.body' },
      { title: 'guide.new.clicker.title', body: 'guide.new.clicker.body' },
      { title: 'guide.new.tours.title', body: 'guide.new.tours.body' },
      { title: 'guide.new.translate.title', body: 'guide.new.translate.body' },
      { title: 'guide.new.whatsnew.title', body: 'guide.new.whatsnew.body' }
    ]
  }
]

/** Notes for versions after `seen`, up to and including `current`. Newest first. */
export function notesSince(notes: WhatsNewNote[], seen: string, current: string): WhatsNewNote[] {
  return notes
    .filter((n) => compareVersions(n.version, seen) > 0 && compareVersions(n.version, current) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version))
}

/** For "What's new" opened by hand: the newest notes this version has, or the newest there are. */
export function latestNotes(notes: WhatsNewNote[], current: string): WhatsNewNote[] {
  const sorted = [...notes].sort((a, b) => compareVersions(b.version, a.version))
  const have = sorted.filter((n) => compareVersions(n.version, current) <= 0)
  return (have.length ? have : sorted).slice(0, 1)
}

export interface StartDecision {
  /** Notes to show now; empty when there is nothing to show. */
  show: WhatsNewNote[]
  /** The version to remember as seen, or null to leave it alone. */
  remember: string | null
}

/**
 * What to do when Zamar starts.
 * - A brand-new copy of Zamar shows nothing: everything is new to that person, and the tour covers it.
 * - The same version as last time shows nothing.
 * - A newer version shows what arrived since the version last seen.
 * - An older version than last time (someone put an old copy back) shows nothing and remembers nothing.
 */
export function decideAtStart(notes: WhatsNewNote[], opts: { seen: string | null; current: string; firstStart: boolean }): StartDecision {
  const { seen, current, firstStart } = opts
  if (!seen) {
    if (firstStart) return { show: [], remember: current }
    // Zamar was in use before this page existed: show what is new in this version only.
    return { show: notesSince(notes, '0.0.0', current).slice(0, 1), remember: current }
  }
  const order = compareVersions(current, seen)
  if (order <= 0) return { show: [], remember: null }
  return { show: notesSince(notes, seen, current), remember: current }
}

export interface WhatsNewState {
  version: string
  /** Notes waiting to be shown at start. */
  pending: WhatsNewNote[]
  /** Notes for the button in Help. */
  latest: WhatsNewNote[]
}
