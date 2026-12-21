// Words for the v1 leftovers, area "safety". Spread into WORDS in words.ts.
// Each entry needs pro and simple versions (see tests/words.test.ts).

const same = (text: string) => ({ pro: text, simple: text })

export const V1B_SAFETY_WORDS = {
  // ---- check before the service: videos and fonts
  'check.mediaOk': { pro: 'All {n} videos and sound files play.', simple: 'The videos and sounds all work ({n}).' },
  'check.videoCodec': {
    pro: '“{title}” will not play: this computer cannot decode {ext} files. Convert it to MP4 (H.264), e.g. with HandBrake.',
    simple: '“{title}” will not play on this computer. Change it into an MP4 file, for example with the free HandBrake app.'
  },
  'check.videoNoPicture': {
    pro: '“{title}” plays sound but no picture: its video codec is not supported. Convert it to MP4 (H.264).',
    simple: '“{title}” has sound but no picture here. Change it into an MP4 file, for example with the free HandBrake app.'
  },
  'check.videoBroken': { pro: '“{title}” could not be opened: the file looks damaged.', simple: '“{title}” will not open. The file may be broken.' },
  'check.videoSlow': {
    pro: '“{title}” took too long to start. Play it once before the service to be sure.',
    simple: '“{title}” was slow to start. Play it once before the service to be sure.'
  },
  'check.backgroundVideo': { pro: 'Background video', simple: 'Moving background' },
  'check.fontsOk': { pro: 'The fonts in use are installed.', simple: 'The letters will look as chosen.' },
  'check.fontMissing': {
    pro: 'Font “{font}” is not installed; {fallback} will be used instead.',
    simple: 'The letter style “{font}” is not on this computer, so {fallback} is used instead.'
  },
  'check.fontFallback': { pro: 'the default font', simple: 'a plain style' },
  // ---- service file: Bible verses and fonts inside it
  'file.fontsPacked': { pro: 'Fonts included: {fonts}', simple: 'Letter styles packed in: {fonts}' },
  'file.fontsNotAllowed': {
    pro: 'Fonts not included (their licence does not allow it): {fonts}',
    simple: 'These letter styles could not be packed in, because their owners do not allow it: {fonts}'
  },
  'file.biblesFromFile': {
    pro: 'Not installed here, so the verses saved in the file are used: {bibles}',
    simple: 'This computer does not have {bibles}, so the verses that came in the file are used.'
  },
  'file.fontsAdded': { pro: 'Fonts added: {fonts}', simple: 'Letter styles added: {fonts}' },
  'file.partialBible': { pro: '{name} (service file verses only)', simple: '{name} (only verses from list files)' },
  // ---- menu bar
  'menu.file': same('File'),
  'menu.openLibrary': { pro: 'Open Library Folder', simple: 'Open the Zamar folder' },
  'menu.quit': { pro: 'Quit Zamar', simple: 'Close Zamar' },
  'menu.close': { pro: 'Close Window', simple: 'Close this window' },
  'menu.edit': same('Edit'),
  'menu.undo': same('Undo'),
  'menu.redo': same('Redo'),
  'menu.cut': same('Cut'),
  'menu.copy': same('Copy'),
  'menu.paste': same('Paste'),
  'menu.selectAll': same('Select All'),
  'menu.view': same('View'),
  'menu.resetZoom': { pro: 'Actual Size', simple: 'Normal size' },
  'menu.zoomIn': { pro: 'Zoom In', simple: 'Bigger' },
  'menu.zoomOut': { pro: 'Zoom Out', simple: 'Smaller' },
  'menu.fullScreen': { pro: 'Toggle Full Screen', simple: 'Fill the whole screen' },
  'menu.devTools': { pro: 'Toggle Developer Tools', simple: 'Tools for fixing Zamar' },
  'menu.window': same('Window'),
  'menu.minimize': same('Minimize'),
  'menu.help': same('Help'),
  'menu.github': { pro: 'Zamar on GitHub', simple: 'Zamar website' }
} satisfies Record<string, { pro: string; simple: string }>

export type V1bSafetyWordKey = keyof typeof V1B_SAFETY_WORDS
