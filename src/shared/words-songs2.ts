// Words for the version 2 song features: songs in two languages, chords and key
// for the band, and song history with the CCLI report.
// Same rule as words.ts: every word twice, Pro terms and plain Simple words.

export interface Word {
  pro: string
  simple: string
}

const same = (text: string): Word => ({ pro: text, simple: text })

export const SONGS2_WORDS = {
  // ---- song editor: second language
  'editor2.first': { pro: 'Main language', simple: 'Words' },
  'editor2.second': { pro: 'Second language', simple: 'Second language' },
  'editor2.secondHint': {
    pro: 'Type the same song in another language with the same section names ([Verse 1], [Chorus]). Each slide shows the matching lines of both.',
    simple: 'Type the song again in another language. Use the same part names, like [Verse 1] and [Chorus]. Each slide then shows both.'
  },
  'editor2.copyParts': { pro: 'Start from the section names', simple: 'Copy the part names to start' },
  'editor2.uneven': {
    pro: '{part}: {a} lines here, {b} in the main language. The lines are spread out evenly.',
    simple: '{part} has {a} lines here and {b} in the first language. Zamar shares them out evenly.'
  },
  'editor2.missing': { pro: 'No second-language text for: {parts}', simple: 'Not typed yet: {parts}' },
  'editor2.secondOff': {
    pro: 'Second languages are hidden in Settings, so slides show the main language only.',
    simple: 'Settings say to show only the first language, so this is not on the slides.'
  },
  // ---- song editor: chords and key
  'editor2.chords': same('Chords for the band'),
  'editor2.chordsHint': {
    pro: 'Put each chord in square brackets before its syllable: [G]Amazing [D]grace. Chords show only on the singers’ screen, never on the big screen.',
    simple: 'Chords go in square brackets, like [G]Amazing [D]grace. Only the band sees them, never the people in the room.'
  },
  'editor2.keepChords': { pro: 'Keep chords when cleaning up', simple: 'Keep the chords when tidying' },
  'editor2.hasChords': {
    pro: 'This song has chords. They are kept on every line you do not change.',
    simple: 'This song has chords for the band. They stay on every line you do not change.'
  },
  'editor2.key': same('Key'),
  'editor2.keyAuto': { pro: 'auto ({key})', simple: 'found: {key}' },
  'editor2.keyNone': same('not set'),
  'editor2.plays': { pro: 'Band plays in {key}', simple: 'The band plays in {key}' },
  'editor2.steps': { pro: '{n} half steps', simple: '{n} steps' },
  'editor2.down': { pro: 'Down a half step', simple: 'Lower' },
  'editor2.up': { pro: 'Up a half step', simple: 'Higher' },
  'editor2.original': { pro: 'Original key', simple: 'Back to how it was written' },
  'editor2.showChords': { pro: 'Show chords', simple: 'Show the chords' },
  // ---- live: key change during the service
  'live2.key': same('Key {key}'),
  'live2.keyHint': { pro: 'Move the band’s chords up or down a half step', simple: 'Make the band’s chords higher or lower' },
  // ---- song history
  'use.today': same('today'),
  'use.days': same('{n} days ago'),
  'use.weeks': same('{n} weeks ago'),
  'use.months': same('{n} months ago'),
  'use.years': same('{n} years ago'),
  'use.last': { pro: 'Last used {ago}', simple: 'Last sung {ago}' },
  'use.never': { pro: 'Not used yet', simple: 'Not sung yet' },
  'use.count': { pro: 'Used {n} times', simple: 'Sung {n} times' },
  'use.history': { pro: 'Usage', simple: 'When we sang it' },
  'use.historyHide': { pro: 'Hide usage', simple: 'Hide the dates' },
  'use.songTitle': { pro: 'Usage (newest first)', simple: 'Days this song was shown' },
  'use.inService': same('in {name}'),
  'use.remove': { pro: 'Remove', simple: 'Take away' },
  'use.add': { pro: 'Add a use', simple: 'Add a day' },
  'use.addHint': { pro: 'For a service where the song was sung without Zamar', simple: 'For a day the song was sung without the screen' },
  // ---- the report
  'use.button': { pro: 'CCLI report', simple: 'Songs we sang' },
  'use.title': { pro: 'Song usage and CCLI report', simple: 'Songs we sang' },
  'use.intro': {
    pro: 'Zamar counts a song once per service when it goes on the projector. Enter these counts on CCLI’s reporting site, under Digital.',
    simple: 'Zamar writes down each song shown on the big screen, once per service. Your church may need these numbers for its song licence.'
  },
  'use.period': { pro: 'Period', simple: 'Time' },
  'use.pMonth': same('Last month'),
  'use.pQuarter': same('Last 3 months'),
  'use.pHalf': same('Last 6 months'),
  'use.pYear': same('This year'),
  'use.pLastYear': same('Last year'),
  'use.pAll': same('Everything'),
  'use.from': same('From'),
  'use.to': same('To'),
  'use.colSong': same('Song'),
  'use.colNumber': { pro: 'CCLI #', simple: 'Licence number' },
  'use.colTimes': { pro: 'Digital', simple: 'Times shown' },
  'use.colTranslated': { pro: 'Translated', simple: 'Two languages' },
  'use.colLast': { pro: 'Last used', simple: 'Last sung' },
  'use.total': { pro: '{n} uses of {songs} songs', simple: '{songs} songs, shown {n} times' },
  'use.missing': {
    pro: '{n} songs have no CCLI song number. Add it in the song editor so they can be reported.',
    simple: '{n} songs have no licence number yet. Add it when you change the song.'
  },
  'use.none': { pro: 'No songs were used in this period.', simple: 'No songs were shown in this time.' },
  'use.export': { pro: 'Save as CSV…', simple: 'Save as a spreadsheet…' },
  'use.saved': same('Saved: {file}'),
  'use.copy': same('Copy as text'),
  'use.copied': same('Copied'),
  'use.openCcli': { pro: 'Open CCLI reporting', simple: 'Open the CCLI website' },
  'use.saveTitle': same('Save song report'),
  'use.fileName': same('Song report'),
  'use.edit': { pro: 'Edit song', simple: 'Change song' },
  // ---- settings
  'songs2.settings': { pro: 'Songs', simple: 'Songs' },
  'songs2.secondTitle': same('Songs in two languages'),
  'songs2.lines': { pro: 'Under each line', simple: 'Under each line' },
  'songs2.block': { pro: 'Under the whole slide', simple: 'All together under the first language' },
  'songs2.off': { pro: 'Hidden (main language only)', simple: 'Show only the first language' },
  'songs2.record': { pro: 'Count songs shown on the projector (song history and CCLI report)', simple: 'Write down the songs we show' },
  'songs2.recordHint': {
    pro: 'Counts only while the projector is on and not black. A song shown again within 4 hours counts once.',
    simple: 'Only counts when the big screen is on. Showing a song again the same morning counts once.'
  },
  // ---- singers' screen (always shown with the simple words)
  'stage2.chords': { pro: 'Show chords for the band', simple: 'Show chords for the band (when a song has them)' },
  'stage2.key': same('Key {key}')
} satisfies Record<string, Word>

export type Songs2WordKey = keyof typeof SONGS2_WORDS
