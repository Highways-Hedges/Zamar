// Words for the version 2 "backrow" feature. Every key needs a pro and a simple
// version; tests/words.test.ts checks them like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const BACKROW_WORDS = {
  // room
  'backrow.title': { pro: 'Back-row readability', simple: 'How it looks from the back row' },
  'backrow.hint': {
    pro: 'Measure the projected picture (not the screen frame) and the distance from the screen to the farthest seat.',
    simple: 'Measure how wide the picture is on the wall, and how far the back row is from it.'
  },
  'backrow.width': { pro: 'Picture width', simple: 'Picture width on the wall' },
  'backrow.distance': { pro: 'Distance to back row', simple: 'Distance to the back row' },
  'backrow.metres': same('metres'),
  'backrow.feet': same('feet'),
  'backrow.units': same('Measure in'),
  'backrow.needRoom': { pro: 'Enter the picture width and back-row distance to check text size.', simple: 'Enter the two measurements to check if the words are big enough.' },
  // check
  'backrow.ok': { pro: 'Text is big enough for the back row (capitals {cm} cm tall).', simple: 'Words are big enough for the back row.' },
  'backrow.tight': {
    pro: 'Readable from the back row, but small. {good} or more is comfortable.',
    simple: 'The back row can read the words, but only just. Size {good} or more is easier.'
  },
  'backrow.small': {
    pro: 'Text may be too small for the back row: set the size to at least {min} ({good} is comfortable).',
    simple: 'Words may be too small for the back row. Make them at least {min}.'
  },
  'backrow.bigger': {
    pro: 'Even the largest text is small for this room: a bigger projected picture helps most.',
    simple: 'Even the biggest words are small for this room. A bigger picture on the wall helps most.'
  },
  'backrow.shrinkNote': {
    pro: 'Long slides shrink to fit, and verses are 80% of this size: keep slides short.',
    simple: 'Long slides get smaller to fit, so keep slides short.'
  },
  'backrow.warn': { pro: 'Text may be too small for the back row', simple: 'Words may be too small for the back row' },
  'backrow.fix': { pro: 'Size {min}+ needed. Change it in Settings.', simple: 'Make them size {min} or more in Settings.' },
  // back-row view
  'backrow.view': { pro: 'Back-row view', simple: 'How it looks from the back row' },
  'backrow.viewHide': { pro: 'Hide back-row view', simple: 'Hide back row' },
  'backrow.viewHint': {
    pro: 'Sit about an arm’s length (60 cm) from this display: the slide is shown at the size the back row sees it.',
    simple: 'Sit about an arm’s length from this computer. The slide is shown as small as the back row sees it.'
  },
  'backrow.blur': { pro: 'Soften for typical eyesight', simple: 'Make it a little blurry, like most eyes see it' },
  'backrow.viewNeedsRoom': { pro: 'Enter the room size in Settings first.', simple: 'Enter the room size in Settings first.' },
  // test patterns
  'patterns.button': same('Test patterns…'),
  'patterns.title': { pro: 'Test patterns', simple: 'Test pictures for setting up the big screen' },
  'patterns.hint': {
    pro: 'Drawn by the projector at its own resolution. Switches off when you show a slide, close Settings, or after 10 minutes.',
    simple: 'Use these to set up the big screen. They go away when you show a slide or close Settings.'
  },
  'patterns.needScreen': { pro: 'Turn on the projector first.', simple: 'Turn on the big screen first.' },
  'patterns.on': { pro: 'Test pattern is on the projector', simple: 'Test pattern is on the big screen' },
  'patterns.off': same('Turn off'),
  'patterns.close': same('Close'),
  'patterns.grid': { pro: 'Focus grid', simple: 'Focus grid (sharpness)' },
  'patterns.bars': same('Colour bars'),
  'patterns.grey': { pro: 'Grey steps (brightness/contrast)', simple: 'Grey steps (brightness)' },
  'patterns.edges': { pro: 'Edges and safe area', simple: 'Edges: is anything cut off?' },
  'patterns.circle': { pro: 'Circle (aspect ratio)', simple: 'Circle (is it squashed?)' },
  'patterns.ladder': { pro: 'Text-size ladder', simple: 'Text sizes (read from the back)' },
  'patterns.white': same('White'),
  'patterns.black': same('Black'),
  'patterns.red': same('Red'),
  'patterns.green': same('Green'),
  'patterns.blue': same('Blue'),
  'patterns.locked': { pro: 'Test patterns are off while the Sunday lock is on.', simple: 'Test pictures cannot be shown while Zamar is locked.' },
  // help
  'help.backrow.title': { pro: 'Back-row readability', simple: 'Can the back row read the words?' },
  'help.backrow.body': {
    pro:
      'Settings → Back-row readability: enter the projected picture width and the distance to the farthest seat (metres or feet).\n\nZamar uses the common signage rule: capital letters 1 inch tall per 10 feet of distance is comfortable (about 8 mm per metre); 1 inch per 15 feet is the least that can be read. Next to the text size it says if the size is enough, and the live panel warns when it is too small.\n\n"Back-row view" shows the slide at the size the back row sees it, when you sit about 60 cm from your display. Long slides shrink to fit, so short slides read best.',
    simple:
      'Open Settings and find "How it looks from the back row". Enter how wide the picture is on the wall, and how far away the back row is.\n\nZamar then tells you if the words are big enough. If they are too small, make the size bigger.\n\nPress "How it looks from the back row" under the big screen copy. Sit about an arm’s length from the computer to see what the back row sees.'
  },
  'help.patterns.title': { pro: 'Projector test patterns', simple: 'Test pictures for the big screen' },
  'help.patterns.body': {
    pro:
      'Settings → Test patterns… puts a pattern on the projector, drawn at its real resolution:\n• Focus grid: adjust focus until the fine lines are sharp everywhere.\n• Colour bars and solid colours: check colours and dead pixels.\n• Grey steps: set brightness so the darkest steps are still different, and contrast so the brightest are.\n• Edges and safe area: arrows must touch every corner; if not, turn off overscan on the TV or projector.\n• Circle: it must be round, not oval.\n• Text-size ladder: walk to the back row and see which line you can read.\nThe pattern goes off when a slide, black or logo is shown, a countdown starts, Settings closes, or after 10 minutes. It is never saved.',
    simple:
      'Open Settings and press "Test patterns…". Pick one to show it on the big screen.\n\nFocus grid: turn the focus until the lines are sharp.\n\nEdges: the arrows must touch every corner. If not, the TV is cutting off the edges.\n\nCircle: it must be round, not squashed.\n\nText sizes: stand at the back and see which line you can read.\n\nIt goes away when you show a slide or close Settings.'
  }
} satisfies Record<string, Word>
