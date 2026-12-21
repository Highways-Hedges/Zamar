// Words for the v1 leftovers, area "system": keyboard shortcuts, moving the
// Zamar folder, backups, the new-version note and the guided tour.
// Spread into WORDS in words.ts. Each entry needs pro and simple versions (see tests/words.test.ts).

const same = (text: string) => ({ pro: text, simple: text })

export const V1B_SYSTEM_WORDS = {
  // ---- what each key does
  'sys.key.next': same('Next slide'),
  'sys.key.prev': same('Previous slide'),
  'sys.key.black': { pro: 'Black screen (on/off)', simple: 'Blank screen (on/off)' },
  'sys.key.clear': { pro: 'Clear text (on/off)', simple: 'Hide words (on/off)' },
  'sys.key.hideWords': { pro: 'Clear text', simple: 'Hide words' },
  'sys.key.clearBackground': { pro: 'Clear background (on/off)', simple: 'Hide picture (on/off)' },
  'sys.key.logo': { pro: 'Logo screen (on/off)', simple: 'Show logo (on/off)' },
  'sys.key.findSong': { pro: 'Search songs', simple: 'Find a song' },
  'sys.key.findBible': { pro: 'Bible lookup', simple: 'Find a Bible verse' },
  'sys.key.help': same('Help'),
  'sys.key.slideNumber': same('Go straight to slide 1 to 9'),
  // ---- keyboard shortcuts in Settings
  'sys.keys.title': { pro: 'Keyboard shortcuts', simple: 'Keyboard keys' },
  'sys.keys.hint': {
    pro: 'Click a key to change it, then press the new key. “+ Add key” gives an action a second key.',
    simple: 'Click a key to change it, then press the new key.'
  },
  'sys.keys.proOnly': { pro: 'Switch to Pro to change these keys.', simple: 'Switch to Pro at the top of the window to change these keys.' },
  'sys.keys.action': { pro: 'Action', simple: 'What it does' },
  'sys.keys.keys': same('Keys'),
  'sys.keys.fixed': { pro: 'fixed', simple: 'cannot be changed' },
  'sys.keys.add': same('+ Add key'),
  'sys.keys.press': { pro: 'Press the new key…', simple: 'Press the new key now…' },
  'sys.keys.remove': same('Remove this key'),
  'sys.keys.change': same('Click to change'),
  'sys.keys.reset': { pro: 'Reset to standard keys', simple: 'Use the standard keys again' },
  'sys.keys.resetDone': same('The standard keys are back.'),
  'sys.keys.saved': same('Saved'),
  'sys.keys.never': same('That key moves around the window, so it cannot be used. Pick another key.'),
  'sys.keys.reserved': { pro: '{key} is reserved (copy, paste, zoom, quit…). Pick another key.', simple: 'The computer already uses {key}. Pick another key.' },
  'sys.keys.slideNumber': same('The number keys 1 to 9 jump to a slide. Pick another key.'),
  'sys.keys.needsModifier': {
    pro: 'This one also works while typing, so it needs Ctrl, Alt or a function key (F1–F12).',
    simple: 'This key also works while typing, so hold Ctrl or Alt with it, or use F1 to F12.'
  },
  'sys.keys.onlyKey': { pro: '{key} is the only key for “{action}”. Give that one another key first.', simple: '{key} is the only key for “{action}”. Change that one first.' },
  'sys.keys.conflict': { pro: '{key} is already used for “{action}”. Use it here instead?', simple: '{key} already does “{action}”. Use it for this instead?' },
  'sys.keys.useHere': same('Yes, use it here'),
  'sys.keys.conflicts': { pro: 'Conflict: {key} is set for more than one action.', simple: '{key} is set for two things. Change one of them.' },
  // ---- the footer, with the keys from the table
  'sys.foot.or': same('or'),
  'sys.foot.next': same('{key} next slide'),
  'sys.foot.prev': same('{key} previous'),
  'sys.foot.black': { pro: '{key} black screen', simple: '{key} blank screen' },
  'sys.foot.clear': { pro: '{key} clear text', simple: '{key} hide words' },
  'sys.foot.nobg': { pro: '{key} clear background', simple: '{key} hide picture' },
  'sys.foot.logo': { pro: '{key} logo screen', simple: '{key} show logo' },
  'sys.foot.find': same('{key} find song'),
  'sys.foot.bible': same('{key} Bible'),
  // ---- new version note
  'sys.update.section': { pro: 'Updates', simple: 'New versions of Zamar' },
  'sys.update.title': { pro: 'New version available', simple: 'A new Zamar is ready' },
  'sys.update.body': {
    pro: 'Zamar {version} is available (you have {current}). Download it from the website when convenient, not during a service.',
    simple: 'Zamar {version} is out. You have {current}. Get it from the Zamar website after the service.'
  },
  'sys.update.get': { pro: 'Open download page', simple: 'Open the Zamar website' },
  'sys.update.later': { pro: 'Dismiss', simple: 'Not now' },
  'sys.update.setting': { pro: 'Check for a new version once a day (needs internet)', simple: 'Look for a new Zamar once a day (needs internet)' },
  'sys.update.settingHint': same('Zamar only tells you here. It never downloads anything by itself.'),
  'sys.update.current': same('You have Zamar {current}.'),
  'sys.update.dot': { pro: 'New version available', simple: 'A new Zamar is ready' },
  // ---- folder and backups
  'sys.folder.title': { pro: 'Library folder and backups', simple: 'Where your songs are kept' },
  'sys.folder.where': { pro: 'Library folder: {path}', simple: 'Your songs and settings are in: {path}' },
  'sys.busy': { pro: 'Take everything off the projector first (or press Black).', simple: 'Take everything off the big screen first, or blank it.' },
  'sys.restarting': same('Zamar is starting again…'),
  'sys.move.button': { pro: 'Move library to another folder…', simple: 'Move my songs and settings to another folder…' },
  'sys.move.explain': {
    pro: 'Zamar copies everything to the new folder, checks every file, then restarts using it. The old folder is kept until you remove it.',
    simple: 'Zamar copies everything, checks the copy, then starts again. Your old folder stays until you remove it.'
  },
  'sys.move.choose': { pro: 'Choose folder and move…', simple: 'Choose the new folder…' },
  'sys.move.pickTitle': { pro: 'Choose the new library folder', simple: 'Choose where to keep your songs' },
  'sys.move.copying': { pro: 'Copying… {n}%', simple: 'Copying your songs… {n}%' },
  'sys.move.checking': { pro: 'Verifying the copy… {n}%', simple: 'Checking the copy… {n}%' },
  'sys.move.done': { pro: 'Done. Zamar is restarting from {path}…', simple: 'Done. Zamar is starting again…' },
  'sys.move.inside': { pro: 'Pick a folder outside the current library folder.', simple: 'Pick a different folder, not inside the one in use now.' },
  'sys.move.notEmpty': { pro: 'That folder already holds a Zamar library. Pick an empty folder.', simple: 'That folder already has Zamar songs in it. Pick an empty folder.' },
  'sys.move.space': { pro: 'Not enough free space on that drive.', simple: 'There is not enough room on that drive.' },
  'sys.move.failed': {
    pro: 'The copy failed ({detail}). Nothing was changed: Zamar still uses the old folder.',
    simple: 'The copy did not work. Nothing changed. Zamar still uses the old folder.'
  },
  'sys.move.movedNote': { pro: 'Library moved. The old folder is still at {path}.', simple: 'Your songs moved here. The old folder is still at {path}.' },
  'sys.move.removeOld': { pro: 'Move old folder to the Recycle Bin', simple: 'Put the old folder in the bin' },
  'sys.move.keepOld': same('Keep it'),
  'sys.move.removedOld': same('The old folder is in the bin.'),
  'sys.move.removeFailed': same('Zamar could not remove the old folder. You can delete it yourself.'),
  'sys.restore.button': { pro: 'Restore a backup…', simple: 'Go back to an earlier copy…' },
  'sys.restore.explain': {
    pro: 'Zamar backs up every day. Restoring replaces all songs, services and settings with the backup. The current state is backed up first.',
    simple: 'Zamar saves a copy every day. Going back replaces your songs, lists and settings with that copy. Zamar first saves how things are now.'
  },
  'sys.restore.none': same('There are no backups yet. Zamar makes one each day it is open.'),
  'sys.restore.row': { pro: '{date} · {songs} songs · {services} services', simple: '{date} · {songs} songs · {services} lists' },
  'sys.restore.kindUpdate': { pro: '(before update)', simple: '(before an update)' },
  'sys.restore.kindRestore': { pro: '(before a restore)', simple: '(before going back)' },
  'sys.restore.use': { pro: 'Restore', simple: 'Go back to this' },
  'sys.restore.confirm': { pro: 'Replace everything with the backup from {date}? Zamar will restart.', simple: 'Go back to the copy from {date}? Zamar will start again.' },
  'sys.restore.yes': { pro: 'Restore and restart', simple: 'Yes, go back' },
  'sys.restore.done': {
    pro: 'Backup {file} restored. The state just before is saved as a backup too.',
    simple: 'The earlier copy is back. How things were just before is saved too.'
  },
  'sys.restore.failed': { pro: 'The backup could not be restored. Nothing was changed.', simple: 'That copy could not be brought back. Nothing changed.' },
  'sys.restore.broken': same('That backup file is damaged. Pick another one.'),
  'sys.restore.missing': same('That backup is no longer there. Pick another one.'),
  // ---- guided tour
  'sys.tour.offerTitle': same('Would you like a quick tour?'),
  'sys.tour.offerBody': {
    pro: 'Six short steps show the main controls. It takes about a minute.',
    simple: 'Six short steps show you how to put songs and verses on the big screen.'
  },
  'sys.tour.start': { pro: 'Start tour', simple: 'Show me' },
  'sys.tour.noThanks': same('No thanks'),
  'sys.tour.next': same('Next'),
  'sys.tour.back': same('Back'),
  'sys.tour.skip': { pro: 'Skip tour', simple: 'Close the tour' },
  'sys.tour.finish': { pro: 'Finish', simple: 'Done' },
  'sys.tour.step': same('Step {n} of {total}'),
  'sys.tour.again': { pro: 'Take the tour again', simple: 'Show me the tour again' },
  'sys.tour.find.title': same('Find a song'),
  'sys.tour.find.body': {
    pro: 'Search by title or any line of the lyrics. The tabs switch to Bible, Media and Presentations.',
    simple: 'Type any words from the song here. Click a song to see its slides in the middle.'
  },
  'sys.tour.add.title': { pro: 'Build the service', simple: "Add it to today's list" },
  'sys.tour.add.body': {
    pro: 'Press “+ Add to service” to put the selected song or verse in the running order on the right.',
    simple: "Press “+ Add to today's list”. The song goes in the list on the right, ready for the service."
  },
  'sys.tour.show.title': { pro: 'Go live', simple: 'Show it on the big screen' },
  'sys.tour.show.body': {
    pro: 'Click a slide to send it to the projector. {key} moves to the next slide.',
    simple: 'Click a slide to put it on the big screen. Press {key} for the next one.'
  },
  'sys.tour.bible.title': { pro: 'Scripture', simple: 'Bible verses' },
  'sys.tour.bible.body': {
    pro: 'Open the Bible tab, type a reference like John 3:16 and press Enter.',
    simple: 'Click Bible, type a verse like John 3:16, then press Enter.'
  },
  'sys.tour.screen.title': { pro: 'Black, Clear and Logo', simple: 'If something goes wrong' },
  'sys.tour.screen.body': {
    pro: 'Black out the projector, clear the text but keep the background, or show the full-screen logo.',
    simple: 'Press Blank screen to show nothing. Hide words keeps the background. Show logo shows only the church logo.'
  },
  'sys.tour.help.title': { pro: 'Help', simple: 'Help is always here' },
  'sys.tour.help.body': {
    pro: 'Press {key} any time for searchable help. You can take this tour again from there.',
    simple: 'Press {key} or click Help any time. You can see this tour again from there.'
  }
} satisfies Record<string, { pro: string; simple: string }>
