// Add-ons made by other people: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.
// The checks and shapes themselves are in addons-manifest.ts.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

const same = (text: string): Word => ({ pro: text, simple: text })

export const ADDONS_WORDS = {
  // ---- the part of Settings
  'addons.title': { pro: 'Add-ons', simple: 'Extras made by others' },
  'addons.intro': {
    pro: 'Slide looks, backgrounds, countdown videos, songs, Bibles and translations made by other churches and designers. Add-ons only hold content: nothing in them runs inside Zamar.',
    simple: 'Slide looks, pictures, songs and Bibles made by other churches. They only add things. Nothing in them can run.'
  },
  'addons.fromFile': { pro: 'Add from file…', simple: 'Add from a file…' },
  'addons.find': { pro: 'Find add-ons', simple: 'Find extras online' },
  'addons.finding': same('Looking…'),
  'addons.fileKind': { pro: 'Zamar add-on', simple: 'Zamar extras' },
  'addons.dropHere': { pro: 'Or drop a .zamaraddon file here.', simple: 'Or drag the file here.' },
  'addons.none': { pro: 'No add-ons yet.', simple: 'Nothing added yet.' },
  'addons.by': same('Version {version} · by {author}'),
  'addons.adds': same('Adds: {list}'),
  'addons.count.looks': same('slide looks ({n})'),
  'addons.count.backgrounds': { pro: 'backgrounds ({n})', simple: 'pictures and videos ({n})' },
  'addons.count.countdowns': same('countdown videos ({n})'),
  'addons.count.songs': same('songs ({n})'),
  'addons.count.bibles': same('Bibles ({n})'),
  'addons.count.languages': { pro: 'translations ({n})', simple: 'languages ({n})' },
  'addons.on': same('On'),
  'addons.offHint': {
    pro: 'Off hides everything it added. Anything already in a service keeps working.',
    simple: 'Off hides what it added. Anything already in a list still works.'
  },
  'addons.remove': { pro: 'Remove', simple: 'Take out' },
  'addons.removeAsk': { pro: 'Remove “{name}” and everything it added?', simple: 'Take out “{name}” and all it added?' },
  'addons.removeYes': { pro: 'Yes, remove', simple: 'Yes, take it out' },
  'addons.keep': { pro: 'Keep', simple: 'Keep it' },
  'addons.removed': { pro: '“{name}” removed.', simple: '“{name}” is gone.' },
  'addons.removedKept': {
    pro: '“{name}” removed. {n} of its songs you had changed were kept as your own.',
    simple: '“{name}” is gone. You had changed {n} of its songs, so they stay.'
  },
  'addons.homepage': { pro: 'Web page', simple: 'Their web page' },
  'addons.locked': { pro: 'The Sunday lock is on. Unlock to add, change or remove add-ons.', simple: 'The Sunday lock is on. Unlock it first.' },

  // ---- "Add this?"
  'addons.ask.title': { pro: 'Add this add-on?', simple: 'Add these extras?' },
  'addons.ask.by': same('By {author} · version {version} · {size}'),
  'addons.ask.licence': { pro: 'Licence: {licence}', simple: 'How it may be used: {licence}' },
  'addons.ask.contains': { pro: 'It contains:', simple: 'It adds:' },
  'addons.ask.safe': {
    pro: 'Add-ons only hold content (pictures, videos, words and look settings). Nothing in them runs as a program.',
    simple: 'This only adds pictures, words and looks. Nothing in it can run.'
  },
  'addons.ask.replaces': {
    pro: 'Replaces version {version}, which you have now. Songs you changed are kept.',
    simple: 'You have version {version}. This one replaces it. Songs you changed stay.'
  },
  'addons.ask.older': { pro: 'You already have a newer version ({version}).', simple: 'You already have a newer one ({version}).' },
  'addons.ask.add': same('Add'),
  'addons.ask.update': same('Update'),
  'addons.cancel': same('Cancel'),
  'addons.adding': same('Adding…'),
  'addons.added': { pro: '“{name}” added.', simple: '“{name}” is ready.' },
  'addons.addedSkipped': {
    pro: '{n} of its songs were already in your song list, so they were not added again.',
    simple: 'You already had {n} of the songs, so they were not added twice.'
  },
  'addons.addedKept': {
    pro: '{n} songs from the older version that you had changed were kept as your own.',
    simple: 'You had changed {n} songs from the old version, so they stay.'
  },
  'addons.addedLanguages': {
    pro: '{n} translations were skipped because you already have your own file for that language.',
    simple: 'You already had {n} of the languages, so yours were kept.'
  },
  'addons.addedLooks': {
    pro: 'Its slide looks are in Settings under “Looks from add-ons”.',
    simple: 'Find its slide looks in Settings under “Looks from extras”.'
  },

  // ---- the online list
  'addons.online.hint': {
    pro: 'From the Zamar add-on list on GitHub. Each download is checked against the list before anything is added.',
    simple: 'From the Zamar list. Each one is checked before it is added.'
  },
  'addons.online.none': { pro: 'No add-ons in the list yet.', simple: 'Nothing in the list yet.' },
  'addons.online.get': same('Get'),
  'addons.online.have': { pro: 'Added', simple: 'Already added' },
  'addons.online.update': same('Update'),
  'addons.online.getting': same('Downloading…'),
  'addons.online.needsNewer': { pro: 'Needs Zamar {version}', simple: 'Needs a newer Zamar ({version})' },

  // ---- why an add-on was refused
  'addons.err.notAddon': { pro: 'This is not a Zamar add-on file.', simple: 'This is not a Zamar extras file.' },
  'addons.err.damaged': { pro: 'The add-on file is damaged ({detail}). Try downloading it again.', simple: 'The file is damaged. Try getting it again.' },
  'addons.err.tooBig': { pro: 'Too big: an add-on can be up to 500 MB. {detail}', simple: 'This file is too big. The most is 500 MB.' },
  'addons.err.tooManyFiles': { pro: 'Too many files inside ({detail}; the most is 1000).', simple: 'It has too many files inside.' },
  'addons.err.badPath': {
    pro: 'Refused: a file inside has an unsafe name ({detail}).',
    simple: 'This file is not safe, so it was not added.'
  },
  'addons.err.badType': {
    pro: 'Refused: “{detail}” is not a kind of file an add-on may hold, or Zamar cannot read it.',
    simple: 'It holds a file Zamar does not allow or cannot read: {detail}'
  },
  'addons.err.newerZamar': {
    pro: 'This add-on needs a newer Zamar ({detail}). Update Zamar first.',
    simple: 'This needs a newer Zamar. Update Zamar first.'
  },
  'addons.err.badManifest': {
    pro: 'The add-on’s addon.json has a mistake at “{detail}”.',
    simple: 'This file has a mistake in it, so it was not added.'
  },
  'addons.err.missingFile': { pro: 'A file the add-on lists is missing: {detail}', simple: 'A file is missing from it.' },
  'addons.err.empty': { pro: 'This add-on has nothing in it.', simple: 'This file has nothing in it.' },
  'addons.err.older': { pro: 'You already have a newer version ({detail}).', simple: 'You already have a newer one.' },
  'addons.err.checksum': {
    pro: 'The download did not match the list (checksum), so it was thrown away. Try again later.',
    simple: 'The download was not right, so it was not added. Try again later.'
  },
  'addons.err.offline': {
    pro: 'Could not reach the add-on list. Check the internet connection.',
    simple: 'No internet. Check the connection and try again.'
  },
  'addons.err.generic': { pro: 'The add-on could not be added.', simple: 'This could not be added.' },

  // ---- looks, shown in Settings next to the text options
  'addons.looks.title': { pro: 'Looks from add-ons', simple: 'Looks from extras' },
  'addons.looks.hint': { pro: 'Click one to use it. You can still change anything after.', simple: 'Click one to use it. You can change it after.' },

  // ---- Pro only
  'addons.pro.make': same('Make your own add-on'),
  'addons.pro.makeHint': same('The guide explains addon.json, each kind of content, how to test, and how to get listed.'),

  // ---- help
  'help.addons.title': { pro: 'Add-ons: looks, backgrounds and songs from others', simple: 'Extras made by others' },
  'help.addons.body': {
    pro: 'Add-ons are .zamaraddon files with slide looks, backgrounds, countdown videos, songs, Bibles or translations made by other churches and designers. They only hold content: nothing in them runs, so an add-on cannot break Sunday.\nIn Settings → Add-ons, press “Add from file…”, drop the file onto that section, or double-click it. “Find add-ons” lists the ones on the Zamar add-on list; downloads are checked against it. Zamar shows what an add-on contains before anything is added.\nTurn an add-on off to hide everything it added; anything already in a service keeps working. Remove takes out exactly what it added. Songs from it that you edited are kept as your own. A newer version replaces the old one.\nThe Sunday lock stops add-ons being added or removed. To make your own, see the add-on guide (addons/README.md on GitHub).',
    simple: 'Extras are files made by other churches. They hold slide looks, pictures, videos, songs or Bibles. Nothing in them can run.\nOpen Settings and find “Extras made by others”. Press “Add from a file…”, or drag the file there.\n“Find extras online” shows a list to choose from. Zamar shows what is inside before it adds anything.\nTurn one off to hide what it added. “Take out” removes it. Songs you changed are kept.'
  }
} satisfies Record<string, Word>

export const ADDONS_HELP: HelpTopic[] = [
  { id: 'addons', title: 'help.addons.title', body: 'help.addons.body', also: 'add-on addon extra plugin plug-in pack download theme look background song bible language community share zamaraddon' }
]

/** Where the add-on guide for church volunteers and designers lives. */
export const ADDONS_GUIDE_URL = 'https://github.com/Highways-Hedges/Zamar/blob/main/addons/README.md'
