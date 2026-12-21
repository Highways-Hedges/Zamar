// Words for the v1 leftovers, area "effects". Spread into WORDS in words.ts.
// Each entry needs pro and simple versions (see tests/words.test.ts).
export const V1B_EFFECTS_WORDS = {
  // ---- letter by letter
  'trs.byLetter': { pro: 'By letter', simple: 'Letter by letter' },
  'fx.typewriter': same('Typewriter'),
  'fx.letterFade': { pro: 'Letter Fade', simple: 'Letters fade in' },
  'fx.letterDrop': { pro: 'Letter Drop', simple: 'Letters drop in' },
  // ---- emphasis that restyles the words
  'fx.underline': same('Underline'),
  'fx.boldReveal': { pro: 'Bold Reveal', simple: 'Turn bold' },
  'fx.fontColor': { pro: 'Font Colour', simple: 'Change colour' },
  'fx.fillColor': { pro: 'Fill Colour', simple: 'Highlight' },
  'fx.lineColor': { pro: 'Line Colour', simple: 'Coloured outline' },
  'fx.colorWave': { pro: 'Colour Wave', simple: 'Colour wave' },
  // ---- motion paths
  'fx.pathLoop': { pro: 'Loop', simple: 'Loop the loop' },
  'fx.pathZigzag': { pro: 'Zig-Zag', simple: 'Zig-zag' },
  'fx.pathBounceIn': { pro: 'Bounce In', simple: 'Bounce in' },
  'fx.pathCustom': { pro: 'Custom Path', simple: 'Draw my own path' },
  // ---- effect options
  'trs.repeat': { pro: 'Repeat', simple: 'How many times' },
  'trs.repeatOnce': same('Once'),
  'trs.repeatTimes': same('{n} times'),
  'trs.repeatNext': { pro: 'Until next slide', simple: 'Until the next slide' },
  'trs.color': { pro: 'Effect colour', simple: 'Colour' },
  'trs.colorDefault': { pro: 'Gold (default)', simple: 'Back to gold' },
  'trs.path': { pro: 'Motion path', simple: 'The way the words travel' },
  'trs.pathHint': {
    pro: 'Drag the dots to shape the path. The words follow the line and settle at the gold dot; only the shape counts, so they still end in their usual place.',
    simple: 'Drag the dots to change the way. The words follow the line and stop at the gold dot.'
  },
  'trs.pathAdd': { pro: 'Add point', simple: 'Add a dot' },
  'trs.pathRemove': { pro: 'Remove point', simple: 'Take away a dot' },
  'trs.pathReset': { pro: 'Reset path', simple: 'Start again' },
  'trs.pathPoint': { pro: 'Point {n}', simple: 'Dot {n}' },
  // ---- Unsplash in the picture finder
  'finder.unsplashCredit': same('Photo by {name} on Unsplash'),
  'finder.unsplashKey': { pro: 'Paste the Access Key (not the Secret Key)', simple: 'Paste the Access Key here, not the Secret Key' },
  'finder.unsplashSteps': {
    pro: 'At Unsplash, choose New Application, accept the terms, give it a name (e.g. your church), then copy its Access Key.',
    simple: 'At Unsplash, press New Application and accept the terms. Give it your church name. Then copy the Access Key.'
  }
} satisfies Record<string, { pro: string; simple: string }>

function same(text: string): { pro: string; simple: string } {
  return { pro: text, simple: text }
}
