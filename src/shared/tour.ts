// The guided tour's steps. Each lights up one part of the window, found by its
// data-tour attribute; a step whose part is not on screen is skipped.

import type { WordKey } from './words'

export interface TourStep {
  /** data-tour values to light up, the first one on screen wins. */
  targets: string[]
  title: WordKey
  body: WordKey
  /** Show this step even when its part is not on screen, with the words in the middle of the window. */
  always?: boolean
}

export const TOUR_STEPS: TourStep[] = [
  { targets: ['find'], title: 'sys.tour.find.title', body: 'sys.tour.find.body' },
  { targets: ['add', 'list'], title: 'sys.tour.add.title', body: 'sys.tour.add.body' },
  { targets: ['slides'], title: 'sys.tour.show.title', body: 'sys.tour.show.body' },
  { targets: ['bible'], title: 'sys.tour.bible.title', body: 'sys.tour.bible.body' },
  { targets: ['screen-buttons'], title: 'sys.tour.screen.title', body: 'sys.tour.screen.body' },
  { targets: ['help'], title: 'sys.tour.help.title', body: 'sys.tour.help.body' }
]

/** The next step from `from` going `dir` (1 or -1) whose part is on screen; -1 when there is none. */
export function nextVisibleStep(visible: boolean[], from: number, dir: 1 | -1): number {
  for (let i = from; i >= 0 && i < visible.length; i += dir) if (visible[i]) return i
  return -1
}
