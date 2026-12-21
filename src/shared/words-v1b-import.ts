// Words for the v1 leftovers, area "import". Spread into WORDS in words.ts.
// Each entry needs pro and simple versions (see tests/words.test.ts).
export const V1B_IMPORT_WORDS = {
  'import.serviceWill': {
    pro: 'This schedule also becomes the service order “{name}” ({n} items).',
    simple: 'You also get a list for the service called “{name}”, with these songs in order.'
  },
  'import.serviceSkipped': {
    pro: 'Left out (not songs): {names}',
    simple: 'These parts are not songs, so they were left out: {names}'
  },
  'import.serviceMade': {
    pro: 'The service order “{name}” is ready, with the songs in order.',
    simple: 'Your list “{name}” is ready, with the songs in order.'
  },
  'import.videos': {
    pro: '{n} videos come along and play on their slides.',
    simple: '{n} videos will play on their slides.'
  },
  'import.videosMissing': {
    pro: 'These videos are not inside the file, so they cannot come along: {names}. Add them in Media.',
    simple: 'These videos are not inside the file: {names}. Add them yourself under Pictures.'
  },
  'import.videosOdd': {
    pro: 'Zamar cannot play these videos: {names}. Save them as .mp4 and add them in Media.',
    simple: 'Zamar cannot play these videos: {names}. Save them as .mp4 and add them under Pictures.'
  },
  'import.videosAdded': {
    pro: '{n} videos from the slides were added to Media.',
    simple: '{n} videos from the slides were added to Pictures.'
  }
} satisfies Record<string, { pro: string; simple: string }>
