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
  },
  // ---- more of other programs' service files
  'bring.kind.slides': { pro: 'Presentation', simple: 'Slide show' },
  'more.slides.count': {
    pro: '{n} slides, from the PowerPoint file inside the service file',
    simple: '{n} slides, from the PowerPoint inside the file'
  },
  'more.slides.note': {
    pro: 'From the presentation file inside the service file. Needs PowerPoint or LibreOffice on this computer.',
    simple: 'From the slide show inside the file. This computer needs PowerPoint or LibreOffice to open it.'
  },
  'more.slides.failed': {
    pro: 'These presentations could not be opened, so they are not in the service order: {names}. Bring them in on their own under “PowerPoint, Keynote or PDF”.',
    simple: 'These slide shows could not be opened: {names}. Bring them in on their own under “PowerPoint slides”.'
  },
  'more.lists.several': {
    pro: 'You chose {n} service files. Each becomes a service order of its own. A song that is in more than one is added once.',
    simple: 'You chose {n} service files. Each one becomes its own list. A song that is in more than one is added once.'
  },
  'more.lists.made': {
    pro: '{n} service orders are ready: {names}.',
    simple: '{n} lists are ready: {names}.'
  }
})

export const MORE_HELP: HelpTopic[] = []
