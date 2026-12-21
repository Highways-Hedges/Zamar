// Version 2 "starter" feature: the free starter pack of backgrounds and moving
// backgrounds that ships with Zamar, and ready-made countdowns that use them.
// Shapes and plain logic shared by the main process, the windows and the tests.
// No Electron here.
//
// The files are made by scripts/make-starter-pack.py (Zamar's own work, drawn
// from maths: no third-party pictures) and live in resources/starter.

import type { MediaInfo } from '../types'

export interface StarterAsset {
  /** File name inside resources/starter. */
  file: string
  kind: 'image' | 'video'
  /** Name shown in the media list. */
  name: string
  /** Extra search words. */
  tags: string
}

export const STARTER_CREDIT = 'Zamar starter pack'
export const STARTER_LICENCE = 'Free to use'

const still = (file: string, name: string, tags = ''): StarterAsset => ({ file: file + '.jpg', kind: 'image', name, tags })
const motion = (file: string, name: string, tags = ''): StarterAsset => ({ file: file + '.mp4', kind: 'video', name, tags })

/** Everything in the pack, in the order it is shown. Moving ones first: they are the ones people look for. */
export const STARTER_PACK: StarterAsset[] = [
  motion('motion-bokeh', 'Gentle lights (moving)', 'bokeh'),
  motion('motion-gradient', 'Colour flow (moving)', 'gradient'),
  motion('motion-particles', 'Golden dust (moving)', 'particles'),
  motion('motion-waves', 'Gentle waves (moving)', 'water sea'),
  motion('motion-stars', 'Starry night (moving)', 'stars sky'),
  still('calm-blue', 'Calm blue', 'gradient'),
  still('evening-purple', 'Evening purple', 'gradient'),
  still('warm-amber', 'Warm amber', 'gradient orange'),
  still('deep-green', 'Deep green', 'gradient'),
  still('soft-charcoal', 'Soft charcoal', 'grey gray dark'),
  still('light-leak', 'Light leak', 'glow'),
  still('bokeh-blue', 'Blue lights', 'bokeh'),
  still('bokeh-gold', 'Gold lights', 'bokeh'),
  still('light-rays', 'Light rays', 'heaven sun'),
  still('linen', 'Linen', 'texture paper cloth'),
  still('night-sky', 'Night sky', 'stars'),
  still('sunrise', 'Sunrise', 'morning dawn'),
  still('water-ripple', 'Water ripple', 'baptism'),
  still('flowing-silk', 'Flowing silk', 'abstract'),
  still('christmas-lights', 'Christmas lights', 'advent christmas season'),
  still('spring-morning', 'Spring morning', 'easter spring season')
]

/** A ready-made countdown look: a starter background behind the big numbers, or plain. */
export interface StarterCountdownLook {
  id: string
  /** A file from STARTER_PACK, or null for the plain dark screen. */
  asset: string | null
}

export const STARTER_COUNTDOWNS: StarterCountdownLook[] = [
  { id: 'lights', asset: 'motion-bokeh.mp4' },
  { id: 'dust', asset: 'motion-particles.mp4' },
  { id: 'stars', asset: 'motion-stars.mp4' },
  { id: 'plain', asset: null }
]

/** Countdown lengths offered, in minutes. */
export const STARTER_MINUTES = [2, 5, 10, 15]

export interface StarterStatus {
  /** The pack's files were found (always, unless the install is damaged). */
  available: boolean
  total: number
  /** How many of the pack's files are in the media list now. */
  added: number
}

export interface StarterAddResult {
  /** Every item of the pack, as it is in the media list now. */
  items: MediaInfo[]
  /** How many were new this time (0 on a second click). */
  added: number
}

/** When a countdown that starts now ends. Minutes are kept between 1 and 600. */
export function countdownEnd(now: number, minutes: number): number {
  const m = Math.max(1, Math.min(600, Math.round(Number(minutes) || 5)))
  return now + m * 60_000
}

/** What the main window may ask of this feature (window.zamar.v2.starter). */
export interface StarterApi {
  status(): Promise<StarterStatus>
  /** Copy the pack into the media list. Safe to press twice: nothing is added twice. */
  add(): Promise<StarterAddResult>
  /** Add one item of the pack to the media list (if it is not there) and return it. */
  addOne(file: string): Promise<MediaInfo | null>
  /** Pack file name -> its file name in the media folder, for small pictures of the looks. */
  files(): Promise<Record<string, string>>
  /** Start a ready-made countdown on the big screen. */
  countdown(lookId: string, minutes: number, label: string): Promise<void>
}
