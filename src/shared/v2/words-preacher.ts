// Words for the version 2 "preacher" feature. Every key needs a pro and a simple
// version; tests/words.test.ts checks them like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const PREACHER_WORDS = {
  // ---- Settings
  'preacher.title': { pro: "Preacher's remote", simple: "Preacher's phone" },
  'preacher.intro': {
    pro: "A separate phone page for the pulpit: the slide on screen and the next one, the time, the talk timer and the sermon verse list. It has its own PIN and cannot black out, show songs or reach the operator's controls.",
    simple: 'The preacher can see the words on the big screen, the time and their timer. They can also send you their verse list.'
  },
  'preacher.turnOn': { pro: "Allow the preacher's phone to connect", simple: "Let the preacher's phone connect" },
  'preacher.simpleOff': { pro: "The preacher's remote is off.", simple: "Switch to Pro at the top to set up the preacher's phone." },
  'preacher.phones': { pro: 'Preacher phones connected: {n}', simple: 'Preacher phones connected now: {n}' },
  'preacher.newCode': { pro: 'New preacher PIN', simple: 'Make a new number for the preacher' },
  'preacher.newCodeHint': {
    pro: "Signs out the preacher's phone. The operator phone remote keeps working.",
    simple: "The preacher's phone must connect again with the new number. Other phones are not touched."
  },
  'preacher.allow': same('Let the preacher change slides'),
  'preacher.allowHint': {
    pro: 'Next and Back work only on Bible passages and slide shows, never on songs, black or the logo.',
    simple: 'The preacher can move Bible verses and slides only. Never songs, and never a blank screen.'
  },
  'preacher.separate': {
    pro: 'Separate from the operator phone remote: its own address, PIN and code. Turning one off leaves the other alone.',
    simple: 'This is not the same as the phone remote. It has its own number.'
  },
  // ---- Preacher's verses (Bible tab)
  'preacher.verses.title': same("Preacher's verses"),
  'preacher.verses.paste': { pro: 'Paste a verse list…', simple: 'Type or paste a list of verses…' },
  'preacher.verses.box': same('e.g. John 3:16; Rom 8:28-30, Ps 23, 1 Cor 13:4-7'),
  'preacher.verses.boxHint': { pro: 'Any separators, or one per line.', simple: 'Put commas between them, or one on each line.' },
  'preacher.verses.add': { pro: 'Add', simple: 'Add to the list' },
  'preacher.verses.added': { pro: '{n} added.', simple: '{n} added.' },
  'preacher.verses.already': { pro: '{n} already on the list.', simple: '{n} already on the list.' },
  'preacher.verses.notUnderstood': { pro: 'Not understood: {list}', simple: 'Could not read: {list}' },
  'preacher.verses.show': { pro: 'Go live', simple: 'Show now' },
  'preacher.verses.showHint': { pro: 'Send to the projector now in {bible}', simple: 'Put it on the big screen now in {bible}' },
  'preacher.verses.pickHint': { pro: 'Click a reference to preview it first.', simple: 'Click a verse to see it in the middle first.' },
  'preacher.verses.addAll': { pro: 'Add all to service', simple: "Add all to today's list" },
  'preacher.verses.addedAll': { pro: 'Added to the service.', simple: "Added to today's list." },
  'preacher.verses.clear': { pro: 'Clear list', simple: 'Clear the list' },
  'preacher.verses.clearAsk': same('Remove all {n} verses from this list?'),
  'preacher.verses.remove': same('Remove'),
  'preacher.verses.asks': same('The preacher asks for this'),
  'preacher.verses.dismiss': same('Not now'),
  'preacher.verses.empty': same('Nothing yet. The preacher can send verses from their phone.'),
  'preacher.verses.connected': { pro: "Preacher's phone connected", simple: "The preacher's phone is connected" },
  'preacher.verses.fromYou': { pro: 'added here', simple: 'added here' },
  // ---- the note that pops up in the main window
  'preacher.toast.sent': same('The preacher sent {n} verses.'),
  'preacher.toast.sentBad': same('{n} could not be read.'),
  'preacher.toast.ask': same('The preacher asks for {label}'),
  'preacher.toast.open': { pro: 'Open Bible tab', simple: 'See the list' },
  'preacher.toast.show': { pro: 'Go live', simple: 'Show it now' },
  'preacher.toast.close': same('Close'),
  // ---- the preacher's phone page
  'preacher.phone.title': same("Zamar · Preacher"),
  'preacher.phone.who': same('Preacher'),
  'preacher.phone.pinTitle': { pro: 'Enter the preacher PIN', simple: 'Type the 6 numbers' },
  'preacher.phone.pinHint': same("Ask the person at the computer for the preacher's 6 numbers, shown in Settings."),
  'preacher.phone.connect': same('Connect'),
  'preacher.phone.pinShort': { pro: 'The PIN has 6 digits.', simple: 'Type all 6 numbers.' },
  'preacher.phone.pinWrong': { pro: 'Wrong PIN.', simple: 'Those numbers are not right.' },
  'preacher.phone.pinWait': same('Too many tries. Wait one minute.'),
  'preacher.phone.noAnswer': { pro: 'No answer from Zamar.', simple: 'Zamar did not answer.' },
  'preacher.phone.connected': same('Connected'),
  'preacher.phone.notConnected': same('Not connected'),
  'preacher.phone.reconnecting': { pro: 'Reconnecting…', simple: 'Connecting again…' },
  'preacher.phone.back': same('← Back'),
  'preacher.phone.next': same('Next →'),
  'preacher.phone.after': { pro: 'Next:', simple: 'Coming next:' },
  'preacher.phone.tabSlides': { pro: 'Screen', simple: 'Screen' },
  'preacher.phone.tabVerses': same('My verses ({n})'),
  'preacher.phone.onScreen': { pro: 'LIVE', simple: 'ON SCREEN' },
  'preacher.phone.isBlack': { pro: 'BLACK', simple: 'BLANK' },
  'preacher.phone.isLogo': same('LOGO'),
  'preacher.phone.isClear': { pro: 'TEXT CLEARED', simple: 'WORDS HIDDEN' },
  'preacher.phone.nothing': { pro: 'NOTHING LIVE', simple: 'NOTHING ON SCREEN' },
  'preacher.phone.timer': { pro: 'Talk timer', simple: 'Your time' },
  'preacher.phone.countdown': same('Countdown'),
  'preacher.phone.why.off': { pro: 'The operator is changing the slides.', simple: 'The person at the computer is changing the slides.' },
  'preacher.phone.why.nothing': { pro: 'Nothing is live yet.', simple: 'Nothing is on the big screen yet.' },
  'preacher.phone.why.hidden': { pro: 'The screen is black or showing the logo.', simple: 'The big screen is blank or showing the logo.' },
  'preacher.phone.why.kind': {
    pro: 'Only Bible passages and slide shows can be moved from here.',
    simple: 'You can move Bible verses and slides from here, but not songs.'
  },
  'preacher.phone.sendTitle': same('Send your verses'),
  'preacher.phone.sendHint': same('Type or paste them, e.g. John 3:16; Rom 8:28-30, Ps 23. Commas or one per line both work.'),
  'preacher.phone.sendBox': same('John 3:16; Rom 8:28-30, Ps 23'),
  'preacher.phone.send': same('Send'),
  'preacher.phone.sent': same('{n} added.'),
  'preacher.phone.already': same('{n} already on the list.'),
  'preacher.phone.notUnderstood': same('Not understood, please check:'),
  'preacher.phone.listFor': same('For: {name}'),
  'preacher.phone.askHint': same('Tap a verse to ask for it. It shows when the person at the computer puts it up.'),
  'preacher.phone.ask': same('Tap to ask for it'),
  'preacher.phone.asked': same('✓ Asked. Waiting for the computer.'),
  'preacher.phone.remove': same('Remove'),
  'preacher.phone.removeAsk': same('Remove {label} from your list?'),
  'preacher.phone.none': same('No verses yet.'),
  // ---- help page
  'help.preacher.title': { pro: "Preacher's remote and verse list", simple: "The preacher's phone and verse list" },
  'help.preacher.body': {
    pro: "The preacher gets a phone page of their own, separate from the operator phone remote. In Settings, turn on “Allow the preacher's phone to connect” and scan the QR code with the preacher's phone, or type the address and the preacher PIN.\nThe page shows the live slide and the next one in large type, the time of day, and the talk timer and countdown when they run. Next and Back are very large; they work only while “Let the preacher change slides” is on, and only on Bible passages and slide shows. The preacher can never black out, show songs or see your controls. “New preacher PIN” signs their phone out.\nUnder “My verses” the preacher types or pastes their sermon verses (John 3:16; Rom 8:28-30, Ps 23) and taps Send. Anything Zamar cannot read is shown back to them. The list appears at the top of the Bible tab as “Preacher's verses”, with a note when it arrives. Click a reference to preview it, Go live to show it at once in the chosen Bible, or Add all to service. You can paste a list yourself too, e.g. from an email.\nWhen the preacher taps a verse, it is marked for you (“The preacher asks for …”); it never goes on screen by itself. Each service keeps its own list, also after a restart.",
    simple: "The preacher can have their own phone page. It shows the words on the big screen, the time and their timer.\nIn Pro, open Settings and tick “Let the preacher's phone connect”. Point the preacher's phone camera at the square.\nThe preacher can send you their verses before or during the service. They appear at the top of the Bible tab.\nClick a verse to see it in the middle, or Show now to put it on the big screen.\nYou can also paste a list yourself, for example from an email.\nIf the preacher taps a verse, it is marked for you. Nothing goes on the big screen until you show it.\nThe preacher can never blank the screen or show songs."
  }
} satisfies Record<string, Word>
