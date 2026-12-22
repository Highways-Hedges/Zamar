// The small gaps closed after the 15 new features: old videos inside PowerPoint
// files, more of other programs' service files, capo, number chords and
// printed chord charts. Words and help pages of these additions.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w
const same = (text: string) => ({ pro: text, simple: text })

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
  },
  // ---- capo and number chords
  'more.capo.label': same('Capo'),
  'more.capo.none': { pro: 'No capo', simple: 'None' },
  'more.capo.fret': same('Fret {n}'),
  'more.capo.shapes': { pro: 'Guitar plays {key} shapes', simple: 'The guitar plays as if in {key}' },
  'more.capo.hint': {
    pro: 'The singers’ screen and printed charts show the capo next to the key.',
    simple: 'The band sees the capo next to the key.'
  },
  'more.stage.capo': same('Capo {n} · {key} shapes'),
  'more.stage.style': { pro: 'Write chords as', simple: 'Show the chords as' },
  'more.stage.letters': { pro: 'Chord names (G, Am7)', simple: 'Chord names (G, Am7)' },
  'more.stage.numbers': { pro: 'Nashville numbers (1, 2m7)', simple: 'Numbers (1, 2m7)' },
  'more.stage.capoShapes': {
    pro: 'For songs with a capo, show the shapes the guitarist plays',
    simple: 'When a song has a capo, show the chords the guitar player fingers'
  },
  // ---- printed chord charts
  'more.chart.button': { pro: 'Chord chart…', simple: 'Print the chords…' },
  'more.chart.title': { pro: 'Chord chart', simple: 'Chords on paper' },
  'more.chart.intro': {
    pro: 'One page for the band, in the key they play. Unsaved changes in the editor are included.',
    simple: 'One page for the band, in the key they play.'
  },
  'more.chart.style': { pro: 'Chords', simple: 'Chords' },
  'more.chart.capoShapes': { pro: 'Capo {n}: write the {key} shapes', simple: 'Capo {n}: write the chords the guitar fingers' },
  'more.chart.columns': { pro: 'Two columns', simple: 'Two columns' },
  'more.chart.size': { pro: 'Text size', simple: 'Size of the words' },
  'more.chart.print': { pro: 'Print…', simple: 'Print…' },
  'more.chart.pdf': { pro: 'Save as PDF…', simple: 'Save as a PDF…' },
  'more.chart.saved': same('Saved: {file}'),
  'more.chart.printed': { pro: 'Sent to the printer.', simple: 'Sent to the printer.' },
  'more.chart.failed': { pro: 'The chart could not be made. {detail}', simple: 'That did not work. {detail}' },
  'more.chart.noKey': {
    pro: 'Numbers need a key. Type the key in the editor first.',
    simple: 'To show numbers, first type the key next to the chords.'
  },
  'more.chart.saveTitle': { pro: 'Save chord chart', simple: 'Save the chords' },
  'more.chart.fileWord': same('chords'),
  'more.chart.labelKey': same('Key {key}'),
  'more.chart.labelCapo': same('Capo {n}'),
  'more.chart.labelShapes': same('{key} shapes'),
  'more.chart.labelNumbers': { pro: 'Nashville numbers', simple: 'numbers' },
  'more.chart.labelOrder': same('Order'),
  'more.chart.labelCcli': same('CCLI song number {n}'),

  // ---- help
  'help.more.title': { pro: 'Capo, number chords and printed chord charts', simple: 'Capo, number chords and chords on paper' },
  'help.more.body': {
    pro: 'Capo: open a song, and under “Chords for the band” choose the fret. The singers’ screen then shows “Capo 2 · G shapes” beside the key. In Settings, under the singers’ screen, tick the capo box to write the chords as the shapes the guitarist fingers.\nNashville numbers: in the same place, choose to write chords as numbers (1, 4, 5, 6m). The song needs a key for this.\nChord chart: in the song editor press “Chord chart…”. Choose chord names or numbers, one or two columns and the text size, then print it or save it as a PDF.\nShared folder and service files: a song’s or slide’s own effect and a song’s capo now travel with it.\nOther programs: ProPresenter 6 playlists (.pro6plx) come in as a service order, PowerPoint files inside an OpenLP service come in as presentations, and you can choose several service files at once. Old videos inside a PowerPoint file are converted to MP4 when the video tool is downloaded.',
    simple: 'Capo: open a song and choose the fret beside “Capo”. The singers’ screen then shows the capo next to the key.\nNumber chords: in Settings you can show the chords as numbers, such as 1, 4 and 5. The song needs a key first.\nChords on paper: open a song and press “Print the chords…”. Pick how it should look. Then print it, or save it as a PDF.\nA song’s own effect and its capo now go with it to your other computers.\nYou can now bring in ProPresenter 6 playlists, and choose more than one service file at a time.\nOld videos inside PowerPoint slides are made ready to play, once you have the video tool from Settings.'
  }
})

export const MORE_HELP: HelpTopic[] = [
  {
    id: 'more',
    title: 'help.more.title',
    body: 'help.more.body',
    also: 'capo fret guitar shapes nashville numbers number system chord chart lead sheet print pdf paper band pro6plx propresenter 6 playlist openlp powerpoint several service files wmv avi old video inside powerpoint own effect shared folder'
  }
]
