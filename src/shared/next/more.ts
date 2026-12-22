// The small gaps closed after the 15 new features: old videos inside PowerPoint
// files, more of other programs' service files, capo, number chords and
// printed chord charts. Words and help pages of these additions.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

export const MORE_WORDS = word({
  // ---- old videos inside PowerPoint files
  'more.videos.willConvert': {
    pro: 'Old-format videos on the slides are converted to MP4 as the file comes in: {names}. This can take a few minutes.',
    simple: 'These old videos are made ready to play as the file comes in: {names}. It can take a few minutes.'
  },
  'more.videos.needTool': {
    pro: 'These videos are in an old format: {names}. To bring them along, first download the video tool under Settings, “Old video formats”. Without it they are left out.',
    simple: 'These old videos will not play yet: {names}. Open Settings and get the video tool under “Old videos” first. Without it they are left out.'
  },
  'more.videos.converted': {
    pro: 'Converted to MP4 and playing on their slides: {names}.',
    simple: 'These old videos were made ready and play on their slides: {names}.'
  },
  'more.videos.leftOut': {
    pro: 'Left out because the video tool is not downloaded yet: {names}. Get it under Settings, “Old video formats”, then bring the file in again.',
    simple: 'These old videos were left out: {names}. Get the video tool in Settings under “Old videos”. Then bring the file in again.'
  }
})

export const MORE_HELP: HelpTopic[] = []
