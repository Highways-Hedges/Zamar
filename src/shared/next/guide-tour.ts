// Tours for the Pro screens: three short chapters, each walking through one
// part of Settings. They use the same tour as the first-start one
// (src/renderer/operator/system/Tour.tsx), with parts found by data-tour.

import type { TourStep } from '../tour'
import type { WordKey } from '../words'

export type ChapterId = 'remote' | 'singers' | 'stream'

export interface TourChapter {
  id: ChapterId
  name: WordKey
  steps: TourStep[]
}

// Some parts only appear once the feature is on (the square code, the link to
// copy). Each step therefore names the part first and the on/off box as a
// fallback, and is marked `always`, so a chapter has the same steps before and
// after set-up, and still reads through when that part of Settings is hidden.
export const PRO_CHAPTERS: TourChapter[] = [
  {
    id: 'remote',
    name: 'guide.tour.remote.name',
    steps: [
      { targets: ['remote-on', 'remote'], title: 'guide.tour.remote.on.title', body: 'guide.tour.remote.on.body', always: true },
      { targets: ['remote-code', 'remote-on', 'remote'], title: 'guide.tour.remote.code.title', body: 'guide.tour.remote.code.body', always: true },
      { targets: ['remote-newcode', 'remote-on', 'remote'], title: 'guide.tour.remote.safe.title', body: 'guide.tour.remote.safe.body', always: true }
    ]
  },
  {
    id: 'singers',
    name: 'guide.tour.singers.name',
    steps: [
      { targets: ['stage-on', 'stage'], title: 'guide.tour.singers.on.title', body: 'guide.tour.singers.on.body', always: true },
      { targets: ['stage-screen', 'stage-on', 'stage'], title: 'guide.tour.singers.screen.title', body: 'guide.tour.singers.screen.body', always: true },
      { targets: ['stage-extras', 'stage-on', 'stage'], title: 'guide.tour.singers.extras.title', body: 'guide.tour.singers.extras.body', always: true }
    ]
  },
  {
    id: 'stream',
    name: 'guide.tour.stream.name',
    steps: [
      { targets: ['stream-on', 'stream'], title: 'guide.tour.stream.on.title', body: 'guide.tour.stream.on.body', always: true },
      { targets: ['stream-link', 'stream-on', 'stream'], title: 'guide.tour.stream.link.title', body: 'guide.tour.stream.link.body', always: true },
      { targets: ['stream-look', 'stream-window', 'stream'], title: 'guide.tour.stream.look.title', body: 'guide.tour.stream.look.body', always: true }
    ]
  }
]

/** Every data-tour name the chapters point at, for the test that checks the screens still have them. */
export function chapterTargets(): string[] {
  return [...new Set(PRO_CHAPTERS.flatMap((c) => c.steps.flatMap((s) => s.targets)))]
}
