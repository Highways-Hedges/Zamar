// Words for the version 2 "starter" feature. Every key needs a pro and a simple
// version; tests/words.test.ts checks them like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const STARTER_WORDS = {
  // media panel
  'starter.offerTitle': same('Free starter pack'),
  'starter.offerBody': {
    pro: '{n} backgrounds made for Zamar: soft colours, lights, sky and water, plus 5 moving loops. Free to use, no internet needed.',
    simple: '{n} backgrounds made for Zamar, including 5 that move gently. Free to use. No internet needed.'
  },
  'starter.add': { pro: 'Add the free starter pack', simple: 'Add the free backgrounds' },
  'starter.adding': same('Adding…'),
  'starter.addedN': { pro: 'Added {n} backgrounds to Media.', simple: 'Added {n} backgrounds. They are in this list now.' },
  'starter.already': { pro: 'The starter pack is already in Media.', simple: 'The free backgrounds are already in this list.' },
  'starter.addMissing': { pro: 'Add the rest of the starter pack ({n})', simple: 'Add the rest of the free backgrounds ({n})' },
  'starter.later': same('Not now'),
  'starter.tip': {
    pro: 'Tip: pick one, then press "Use as background" to put it behind every song and verse.',
    simple: 'Tip: pick one, then press "Use behind songs and verses".'
  },
  // settings
  'starter.settingsTitle': { pro: 'Quick backgrounds (starter pack)', simple: 'Quick backgrounds' },
  'starter.settingsHint': {
    pro: 'Click one to use it behind every song and verse. Moving ones are marked ▶.',
    simple: 'Click one to put it behind every song and Bible verse. Moving ones are marked ▶.'
  },
  'starter.inUse': same('In use'),
  // countdowns
  'starter.cdTitle': same('Ready-made countdowns'),
  'starter.cdHint': {
    pro: 'One click starts a full-screen countdown with a moving background.',
    simple: 'One click starts a countdown on the big screen, with a gentle moving background.'
  },
  'starter.cdMinutes': same('Minutes'),
  'starter.cdLabel': { pro: 'Service begins in', simple: 'Service begins in' },
  'starter.cd.lights': same('Gentle lights'),
  'starter.cd.dust': same('Golden dust'),
  'starter.cd.stars': same('Starry night'),
  'starter.cd.plain': same('Big numbers'),
  'starter.cdStart': { pro: 'Start {n}-minute countdown: {look}', simple: 'Start a {n} minute countdown: {look}' },
  // help
  'help.starter.title': { pro: 'Free starter pack and countdowns', simple: 'Free backgrounds and countdowns' },
  'help.starter.body': {
    pro:
      'Zamar comes with its own backgrounds: 16 pictures and 5 moving loops, made for Zamar and free to use anywhere.\n\nAdd them in Media with "Add the free starter pack". Pressing it again adds nothing twice. Pick one and press "Use as background", or click one under Settings → Quick backgrounds (starter pack).\n\nReady-made countdowns: open "Countdown, timer and message" and click a look under "Ready-made countdowns". It fills the projector with a moving background and "Service begins in 5:00". It stops by itself at zero, when you press Stop, or start another countdown.',
    simple:
      'Zamar comes with its own backgrounds: 16 pictures and 5 that move gently. They are free to use.\n\nIn Media, press "Add the free backgrounds". Pressing it again adds nothing twice.\n\nPick one and press "Use behind songs and verses". Or open Settings and click one under Quick backgrounds.\n\nFor a countdown before the service, open "Countdown and messages". Click a look under "Ready-made countdowns". It stops by itself at zero.'
  }
} satisfies Record<string, Word>
