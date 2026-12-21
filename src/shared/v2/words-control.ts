// Words for the version 2 "control" feature. Every key needs a pro and a simple
// version; tests/words.test.ts checks them like all other words.
// Setting this up is Pro-only, so most simple versions are only there for completeness.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const CONTROL_WORDS = {
  'control.title': same('Control from other devices'),
  'control.simple': {
    pro: 'Stream Deck, MIDI and OSC control can be set up here.',
    simple: 'A Stream Deck, a foot pedal or a lighting desk can change the slides. A church helper can set this up in Pro.'
  },
  'control.intro': {
    pro: 'Run Zamar from an Elgato Stream Deck, Bitfocus Companion, a MIDI pad or foot pedal, or anything that sends OSC (lighting desks, QLab, TouchOSC). Each one is off until you turn it on.',
    simple: 'Change slides with a Stream Deck, a foot pedal or a lighting desk. Each one is off until you turn it on.'
  },
  'control.port': same('Port'),
  'control.last': same('Last command: {what} (from {from})'),
  'control.from.http': same('web link'),
  'control.from.osc': same('OSC'),
  'control.from.midi': same('MIDI'),
  'control.copied': same('Copied'),
  'control.apply': same('Apply'),
  // ---- web links: Stream Deck and Companion
  'control.http.title': same('Stream Deck and Companion (web links)'),
  'control.http.on': same('Turn on web links'),
  'control.http.listening': same('Listening on {address}'),
  'control.http.inUse': same('Port {port} is already used by another program. Choose another port.'),
  'control.http.failed': same('Web links could not start. Try another port.'),
  'control.http.lan': same('Allow other computers on this network (for example Companion on another computer)'),
  'control.http.lanAddress': same('From another computer: {address}'),
  'control.key': same('Key'),
  'control.keyHint': {
    pro: 'Every link carries this key, so a web page or a stranger cannot work the projector.',
    simple: 'Every link carries this key, so a web page or a stranger cannot change the big screen.'
  },
  'control.copyKey': same('Copy key'),
  'control.newKey': same('New key'),
  'control.newKeyHint': same('Every link copied before stops working. Copy the links again afterwards.'),
  'control.copyLink': same('Copy link'),
  'control.http.howTo': same(
    'Stream Deck: drag a “Website” action onto a key, paste the link and tick “GET request in background” so no browser opens. Companion: add a “Generic HTTP” connection and a GET action with the link. The “What is showing” link answers with the slide number, black and so on, for button feedback.'
  ),
  // ---- OSC
  'control.osc.title': same('OSC (lighting desks, QLab, TouchOSC, Companion)'),
  'control.osc.on': same('Turn on OSC'),
  'control.osc.listening': same('Listening for OSC on UDP port {port}'),
  'control.osc.inUse': same('UDP port {port} is already used by another program. Choose another port.'),
  'control.osc.failed': same('OSC could not start. Try another port.'),
  'control.osc.localOnly': same('Only accept OSC from this computer'),
  'control.osc.openHint': same('OSC has no password: any device on this network can send commands. Only untick this on a network you trust.'),
  'control.osc.addresses': same('Send to {address}'),
  'control.osc.feedback': same('Send what is showing to (optional)'),
  'control.osc.feedbackHost': same('Address'),
  'control.osc.feedbackHint': same('After each change Zamar sends /zamar/state/slide, /zamar/state/black and more to this address. Sending /zamar/state asks for them once.'),
  'control.osc.howTo': same('Send /zamar/next, /zamar/prev, /zamar/slide 3, /zamar/item 2, /zamar/black 1 or 0, /zamar/clear, /zamar/logo. The full list is in Help.'),
  // ---- MIDI
  'control.midi.title': same('MIDI (pads, keyboards, foot pedals)'),
  'control.midi.on': same('Turn on MIDI'),
  'control.midi.devices': same('Connected: {names}'),
  'control.midi.none': same('No MIDI device found. Plug one in and it shows here.'),
  'control.midi.unsupported': same('MIDI is not available on this computer.'),
  'control.midi.failed': same('Zamar could not open MIDI on this computer.'),
  'control.midi.learn': same('Learn'),
  'control.midi.press': same('Press it now…'),
  'control.midi.forget': same('Forget'),
  'control.midi.unset': same('Not set'),
  'control.midi.note': same('Note {name} (channel {ch})'),
  'control.midi.cc': same('CC {n} (channel {ch})'),
  'control.midi.pc': same('Program {n} (channel {ch})'),
  'control.midi.last': same('Last press: {what}'),
  'control.midi.howTo': same(
    'Click Learn, then press the pad, key or pedal. Notes, control changes and program changes all work. Zamar listens while its main window is open, even behind other windows.'
  ),
  // ---- the actions
  'control.btn.next': same('Next slide'),
  'control.btn.prev': same('Previous slide'),
  'control.btn.slide1': same('First slide'),
  'control.btn.itemNext': { pro: 'Next service item', simple: "Next in today's list" },
  'control.btn.itemPrev': { pro: 'Previous service item', simple: "Back in today's list" },
  'control.btn.black': { pro: 'Black on/off', simple: 'Blank screen on/off' },
  'control.btn.clear': { pro: 'Clear text on/off', simple: 'Hide words on/off' },
  'control.btn.logo': same('Logo on/off'),
  'control.btn.pause': same('Pause or play video and sound'),
  'control.btn.restart': same('Restart video or sound'),
  'control.btn.countdownStop': { pro: 'Stop the countdown', simple: 'Take the countdown away' },
  'control.btn.messageHide': same('Hide the message'),
  'control.btn.state': same('What is showing (for feedback)'),
  // ---- help
  'help.control.title': { pro: 'Stream Deck, MIDI and OSC control', simple: 'Change slides with buttons or a pedal' },
  'help.control.body': {
    pro: [
      'Zamar can be run from an Elgato Stream Deck, Bitfocus Companion, a MIDI pad, keyboard or foot pedal, or anything that sends OSC (lighting desks, QLab, TouchOSC). Each one is off until you turn it on in Settings, under “Control from other devices”.',
      'Stream Deck: turn on web links. Next to an action press “Copy link”. In the Stream Deck app drag a “Website” action onto a key, paste the link and tick “GET request in background”, so no browser opens. Web request plugins such as API Ninja work too.',
      'Companion: add a “Generic HTTP Requests” connection and give a button a GET action with the copied link. For buttons that light up when the screen is black, poll /api/state: it answers in JSON with showing, title, slide, slides, black, clear, logo, paused, item, items, nextItem, countdown and message.',
      'Companion on another computer: tick “Allow other computers on this network” and use the address Settings shows. The key is still needed. Every link carries the key (?key=…), so a web page cannot change the screen; “New key” stops every old link.',
      'Web link and OSC address for each action (add ?key=… to each web link; GET and POST both work):',
      'Next slide: /api/next · /zamar/next',
      'Previous slide: /api/prev · /zamar/prev',
      'Go to slide 3: /api/slide/3 · /zamar/slide 3',
      'Next or previous service item: /api/item/next, /api/item/prev · /zamar/item/next, /zamar/item/prev',
      'Show service item 2: /api/item/2 · /zamar/item 2',
      'Black: /api/black/on, /api/black/off, /api/black/toggle · /zamar/black 1, /zamar/black 0, /zamar/black (no value switches it)',
      'Clear text and Logo: the same as Black, with clear or logo in place of black',
      'Pause, play, switch, restart a video or sound: /api/pause, /api/play, /api/playpause, /api/restart · /zamar/pause, /zamar/play, /zamar/playpause, /zamar/restart',
      'Countdown for 5 minutes, or stop it: /api/countdown/5, /api/countdown/stop · /zamar/countdown 5, /zamar/countdown/stop',
      'Message along the bottom, or hide it: /api/message?text=Car ABC 123, /api/message/hide · /zamar/message "Car ABC 123", /zamar/message/hide',
      'Talk timer for 30 minutes, or stop it: /api/timer/30, /api/timer/stop · /zamar/timer 30, /zamar/timer/stop',
      'What is showing: /api/state · /zamar/state (the answer goes back to the sender as /zamar/state/slide, /zamar/state/black and so on)',
      'Slide and item numbers count from 1. OSC numbers may be whole or decimal. A 0 sent when a button is let go is ignored, so TouchOSC push buttons work as expected.',
      'MIDI pedal or pad: plug it in, turn on MIDI, click Learn next to an action and press the pedal. Notes, control changes (a value above 63 counts as a press) and program changes work. Zamar’s main window must be open; it can be behind other windows.',
      'OSC: Zamar listens on UDP port 4813, only from this computer to start with. For a lighting desk or tablet, untick “Only from this computer”. OSC has no password, so only do that on a network you trust.',
      'The Sunday lock does not stop these buttons changing slides, but it does stop anyone changing these settings.'
    ].join('\n'),
    simple: [
      'A Stream Deck, a foot pedal or the lighting desk can change the slides for you.',
      'A church helper sets this up once. It is in Pro, in Settings, under “Control from other devices”.',
      'After that, pressing the button does the same as pressing Next, Back or Blank screen in Zamar.',
      'Zamar must be open on this computer for the buttons to work.'
    ].join('\n')
  }
} satisfies Record<string, Word>
