// Words added for version 1.0 (phone remote, help, looks, languages).
// Kept in their own file so the other word lists can grow without clashing;
// words.ts folds them into WORDS, and the same tests check them.

import type { Word } from './words'
import { HELP_WORDS } from './words-help'

const same = (text: string): Word => ({ pro: text, simple: text })

export const V1_WORDS = {
  // ---- phone remote: the part of Settings
  'remote.title': same('Phone remote'),
  'remote.intro': {
    pro: 'Control the slides from a phone or tablet on the same Wi-Fi. No app to install and no internet needed.',
    simple: 'Change slides from a phone on the same Wi-Fi. Nothing to install. No internet needed.'
  },
  'remote.turnOn': { pro: 'Allow phones to connect', simple: 'Let phones connect' },
  'remote.scan': { pro: 'Scan with the phone camera', simple: 'Point the phone camera at this square' },
  'remote.orType': { pro: 'Or open this address in the phone browser and enter the PIN:', simple: 'Or type this on the phone, then the number below:' },
  'remote.pin': same('PIN'),
  'remote.phones': { pro: 'Phones connected: {n}', simple: 'Phones connected now: {n}' },
  'remote.newCode': { pro: 'New PIN and code', simple: 'Make a new number' },
  'remote.newCodeHint': {
    pro: 'Signs out every phone. Use it if someone who should not have the remote has scanned the code.',
    simple: 'Every phone must connect again. Use this if the wrong person got the number.'
  },
  'remote.sameWifi': {
    pro: 'The phone must be on the same network as this computer. Guest Wi-Fi often blocks this.',
    simple: 'The phone must use the same Wi-Fi as this computer. Guest Wi-Fi often does not work.'
  },
  'remote.firewall': {
    pro: 'The first time, Windows or macOS may ask to allow Zamar on the network: choose Allow.',
    simple: 'The first time, the computer may ask if Zamar may use the network. Choose Allow.'
  },
  'remote.noNetwork': {
    pro: 'This computer is not on a network. Connect it to Wi-Fi or a cable, and the code appears here.',
    simple: 'This computer is not on Wi-Fi. Connect it, and the square shows up here.'
  },
  'remote.portBusy': {
    pro: 'The remote could not start: another program is using its network port. Close that program or restart the computer.',
    simple: 'The phone remote could not start. Restart the computer and try again.'
  },
  'remote.otherNetwork': { pro: 'Other network: {address}', simple: 'If that does not work, try {address}' },
  'remote.simpleOff': { pro: 'The phone remote is off.', simple: 'Switch to Pro at the top to set up the phone remote.' },
  'remote.plain': {
    pro: 'The connection is not encrypted, like most church-network remotes. Anyone with the PIN can change slides, so share it only with your team.',
    simple: 'Anyone with the number can change slides. Share it only with your team.'
  },
  // ---- phone remote: the page on the phone
  'phone.title': same('Zamar remote'),
  'phone.pinTitle': { pro: 'Enter the PIN', simple: 'Type the 6 numbers' },
  'phone.pinHint': {
    pro: 'It is shown in Zamar on the computer: Settings, Phone remote.',
    simple: 'They are on the computer, in Zamar: Settings, then Phone remote.'
  },
  'phone.connect': same('Connect'),
  'phone.pinShort': { pro: 'The PIN has 6 digits.', simple: 'Type all 6 numbers.' },
  'phone.pinWrong': { pro: 'Wrong PIN.', simple: 'Those numbers are not right.' },
  'phone.pinWait': same('Too many tries. Wait one minute.'),
  'phone.noAnswer': { pro: 'No answer from Zamar.', simple: 'Zamar did not answer.' },
  'phone.connected': same('Connected'),
  'phone.notConnected': same('Not connected'),
  'phone.reconnecting': { pro: 'Reconnecting…', simple: 'Connecting again…' },
  'phone.back': same('← Back'),
  'phone.next': same('Next →'),
  'phone.after': { pro: 'Next:', simple: 'Coming next:' },
  'phone.clear': { pro: 'Clear text', simple: 'Hide words' },
  'phone.black': { pro: 'Black', simple: 'Blank screen' },
  'phone.logo': { pro: 'Logo', simple: 'Show logo' },
  'phone.pause': same('Pause'),
  'phone.play': same('Play'),
  'phone.restart': { pro: 'Restart', simple: 'Start again' },
  'phone.slides': { pro: 'Slides', simple: 'All slides (tap one to show it)' },
  'phone.onScreen': { pro: 'LIVE', simple: 'ON SCREEN' },
  'phone.isBlack': { pro: 'BLACK', simple: 'BLANK' },
  'phone.isLogo': same('LOGO'),
  'phone.isClear': { pro: 'TEXT CLEARED', simple: 'WORDS HIDDEN' },
  'phone.nothing': { pro: 'NOTHING LIVE', simple: 'NOTHING ON SCREEN' },
  'phone.tabNow': { pro: 'Live', simple: 'Now' },
  'phone.tabList': { pro: 'Service', simple: "Today's list" },
  'phone.tabFind': { pro: 'Search', simple: 'Find' },
  'phone.listEmpty': {
    pro: 'This service has no items yet. Add them in Zamar on the computer.',
    simple: 'Nothing in the list yet. Add songs and verses on the computer.'
  },
  'phone.findBox': { pro: 'Song or Bible reference', simple: 'Song words or a verse, like John 3:16' },
  'phone.findHint': {
    pro: 'Search songs by any line, or type a reference such as John 3:16.',
    simple: 'Type any words from a song, or a verse like John 3:16.'
  },
  'phone.findTap': { pro: 'Tap a result to send it to the screen.', simple: 'Tap one to show it on the big screen.' },
  'phone.findNone': same('Nothing found.'),
  'phone.kind.song': same('Song'),
  'phone.kind.bible': { pro: 'Bible passage', simple: 'Bible verses' },
  'phone.kind.media': { pro: 'Media', simple: 'Picture, video or sound' },
  'phone.kind.other': { pro: 'Presentation', simple: 'Slides' },
  'phone.picture': same('Picture'),
  'phone.video': same('Video'),
  'phone.sound': same('Sound'),
  // ---- how the Zamar window looks
  'look.title': { pro: 'Operator window', simple: 'This window' },
  'look.label': { pro: 'Look', simple: 'Colours' },
  'look.system': { pro: 'Same as this computer', simple: 'Same as this computer' },
  'look.light': same('Light'),
  'look.dark': same('Dark'),
  'look.contrast': { pro: 'High contrast', simple: 'Strong colours' },
  'look.hint': {
    pro: '“Same as this computer” follows the light or dark setting of Windows or macOS, and changes with it. High contrast uses pure black, white and strong outlines. This changes only the Zamar window, never the slides.',
    simple: 'Light is easier to see in a bright room. Dark is gentler in a dark room. “Same as this computer” copies what your computer uses. The big screen does not change.'
  },
  // ---- languages
  'lang.label': same('Language'),
  'lang.english': same('English'),
  'lang.progress': { pro: '{name} ({done} of {total} words)', simple: '{name} ({done} of {total} words)' },
  'lang.hint': {
    pro: 'Changing the language reloads this window. The slide on the projector stays as it is.',
    simple: 'Zamar starts this window again in the new language. The big screen stays as it is.'
  },
  'lang.none': {
    pro: 'No other language is installed yet. Download one, or translate Zamar with the buttons below.',
    simple: 'Only English is here for now. Press “Get more languages” to look for others.'
  },
  'lang.more': { pro: 'Get more languages…', simple: 'Get more languages' },
  'lang.moreHint': { pro: 'Downloads from the Zamar project. Needs the internet once; afterwards the language works offline.', simple: 'Needs the internet once. After that it works without.' },
  'lang.looking': same('Looking for languages…'),
  'lang.offline': { pro: 'Could not reach the language collection. Check the internet connection.', simple: 'Could not get the languages. Check the internet.' },
  'lang.noneOnline': {
    pro: 'No other languages have been shared yet. A volunteer can translate Zamar with the buttons below and send the file to the Zamar project.',
    simple: 'No other languages are ready yet. Zamar is in English for now.'
  },
  'lang.get': { pro: 'Download', simple: 'Add' },
  'lang.have': { pro: 'Installed', simple: 'Added' },
  'lang.getting': { pro: 'Downloading…', simple: 'Adding…' },
  'lang.pick': { pro: 'Added {name}. Choose it under Language above.', simple: 'Added {name}. Now choose it under Language above.' },
  'lang.saveBlank': same('Save a blank language file…'),
  'lang.saveBlankHint': {
    pro: 'Saves every word of Zamar in a file. Translate the text after "pro" and "simple", keep anything in {curly brackets}, then add the file back.',
    simple: 'Saves all the words of Zamar in a file that someone can translate.'
  },
  'lang.add': same('Add a language file…'),
  'lang.added': { pro: 'Added {name}: {done} of {total} words translated.', simple: 'Added {name}: {done} of {total} words done.' },
  'lang.addedProblems': { pro: '{n} entries were skipped; the English words are used for those.', simple: '{n} words had mistakes. Zamar uses English for those.' },
  'lang.bad': { pro: 'That is not a Zamar language file.', simple: 'Zamar cannot use that file as a language.' },
  'lang.savedBlank': same('Saved. Translate it in any text editor, then add it here.'),
  'lang.blankName': same('zamar-language'),
  'lang.fileKind': same('Zamar language file'),
  'lang.remove': same('Remove this language'),
  ...HELP_WORDS
} satisfies Record<string, Word>
