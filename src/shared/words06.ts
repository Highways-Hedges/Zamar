// Words for Sunday safety (version 0.6): the lock, the check before the
// service, countdown and messages, the service file and lost files.
// Same rule as words.ts: every word twice, Pro terms and plain Simple words.

export interface Word {
  pro: string
  simple: string
}

const same = (text: string): Word => ({ pro: text, simple: text })

export const SAFETY_WORDS = {
  'safety.title': { pro: 'Sunday safety', simple: 'Keep Sunday safe' },
  'close': same('Close'),
  // ---- Sunday lock
  'lock.buttonOff': { pro: 'Sunday lock', simple: 'Lock for Sunday' },
  'lock.buttonOn': { pro: 'Sunday lock is on', simple: 'Locked for Sunday' },
  'lock.hintOff': {
    pro: 'Blocks editing and deleting during the service. Showing slides still works.',
    simple: 'Stops songs and settings being changed by accident. Showing slides still works.'
  },
  'lock.hintOn': { pro: 'Editing and deleting are blocked. Click to unlock.', simple: 'Nothing can be changed by accident. Click to unlock.' },
  'lock.title': same('Sunday lock'),
  'lock.explain': {
    pro: 'While the lock is on, songs, Bibles, media, themes and settings cannot be edited or deleted. You can still go live, search, add items to the service and fix a typo on screen.',
    simple:
      'While Zamar is locked, nobody can change or delete songs, pictures or settings by accident. You can still show slides, find songs and verses, and add them to the list.'
  },
  'lock.pinNew': { pro: 'Set a PIN to unlock (optional, 4 to 8 digits)', simple: 'Add a secret number to unlock (only if you want one, 4 to 8 digits)' },
  'lock.pinEnter': { pro: 'PIN', simple: 'Secret number' },
  'lock.pinWrong': { pro: 'Wrong PIN.', simple: 'That is not the right number.' },
  'lock.pinBad': same('Use 4 to 8 digits.'),
  'lock.turnOn': same('Lock now'),
  'lock.turnOff': same('Unlock'),
  'lock.auto': { pro: 'Lock automatically when Zamar starts on a Sunday', simple: 'Lock by itself every Sunday' },
  'lock.removePin': { pro: 'Remove the PIN', simple: 'Stop asking for the number' },
  'lock.forgot': {
    pro: 'Forgot the PIN? Close Zamar and delete the file sunday-lock.json in the library folder.',
    simple: 'Forgot the number? Close Zamar, then delete the file sunday-lock.json in the Zamar folder.'
  },
  'lock.refused': { pro: 'Sunday lock is on. Unlock to make changes.', simple: 'Zamar is locked for Sunday. Unlock it to change things.' },
  'quit.title': { pro: 'Close Zamar during the service?', simple: 'Close Zamar now?' },
  'quit.detail': { pro: 'Something is live on the projector. Closing Zamar turns the projector off.', simple: 'Something is showing on the big screen. Closing Zamar turns the big screen off.' },
  'quit.stay': same('Keep Zamar open'),
  'quit.close': same('Close Zamar'),
  // ---- check before the service
  'check.button': { pro: 'Pre-service check', simple: 'Check before the service' },
  'check.hint': { pro: 'Tests the projector, every item in the service and the computer.', simple: "Looks at the big screen, today's list and the computer." },
  'check.title': { pro: 'Pre-service check', simple: 'Check before the service' },
  'check.checking': same('Checking…'),
  'check.again': same('Check again'),
  'check.allGood': { pro: 'Ready for the service.', simple: 'Everything is ready.' },
  'check.problems': { pro: 'To fix before the service: {n}', simple: 'Things to fix first: {n}' },
  'check.warnings': { pro: 'Worth a look: {n}', simple: 'Things to look at: {n}' },
  'check.screenOk': { pro: 'The projector is connected and on.', simple: 'The big screen is plugged in and on.' },
  'check.screenNone': { pro: 'No second screen found. Connect the projector.', simple: 'The big screen is not plugged in.' },
  'check.screenOff': { pro: 'The projector output is turned off.', simple: 'The big screen is turned off in Zamar.' },
  'check.listEmpty': { pro: 'The service order is empty.', simple: "Today's list is empty." },
  'check.itemGone': { pro: '“{title}” no longer exists in the library.', simple: '“{title}” was deleted and cannot be shown.' },
  'check.bibleMissing': { pro: '“{title}” needs a Bible that is not installed ({bible}).', simple: '“{title}” needs a Bible that is not on this computer ({bible}).' },
  'check.fileGone': { pro: '“{title}”: the media file is missing.', simple: '“{title}”: its file is lost.' },
  'check.noSlides': { pro: '“{title}” has no slides.', simple: '“{title}” has no words to show.' },
  'check.smallWords': { pro: '“{title}” has long slides, so the text will shrink.', simple: '“{title}” has a lot of words on one slide, so they will look small.' },
  'check.itemsOk': { pro: 'All {n} items in the service are ready.', simple: 'Everything on the list is ready ({n}).' },
  'check.backgroundGone': { pro: 'The theme background file is missing.', simple: 'The background picture is lost.' },
  'check.logoGone': { pro: 'The logo file is missing.', simple: 'The church logo file is lost.' },
  'check.lostMedia': { pro: 'Other media files missing: {n}', simple: 'Other lost pictures or videos: {n}' },
  'check.battery': { pro: 'Running on battery. Plug in the charger.', simple: 'The charger is not plugged in. Plug it in.' },
  'check.power': { pro: 'On mains power.', simple: 'The charger is plugged in.' },
  'check.diskLow': { pro: 'Low disk space ({mb} MB free).', simple: 'This computer is nearly full ({mb} MB left).' },
  'check.backupOk': { pro: "Today's backup is done.", simple: 'A safety copy was made today.' },
  'check.backupNone': { pro: 'No backup today yet; Zamar makes one within the hour.', simple: 'No safety copy today yet. Zamar will make one soon.' },
  'check.lockOff': { pro: 'Sunday lock is off.', simple: 'Zamar is not locked for Sunday yet.' },
  'check.lockOn': { pro: 'Sunday lock is on.', simple: 'Zamar is locked for Sunday.' },
  'check.fixScreen': { pro: 'Screen settings', simple: 'Open settings' },
  'check.fixLost': { pro: 'Find files', simple: 'Find them' },
  'check.fixLock': same('Lock now'),
  'check.fixItem': { pro: 'Open', simple: 'Show it' },
  'check.fixRemove': { pro: 'Remove from service', simple: 'Take it off the list' },
  // ---- countdown, message, talk timer
  'over.button': { pro: 'Countdown, timer and message', simple: 'Countdown and messages' },
  'over.hint': { pro: 'Countdown to the service, a message banner, and a talk timer.', simple: 'Show the time until the service starts, or a short message.' },
  'over.title': { pro: 'Countdown, timer and message', simple: 'Countdown and messages' },
  'over.countdown': same('Countdown'),
  'over.countdownHint': { pro: 'Counts down on the projector, then leaves by itself.', simple: 'Shows the time left on the big screen, then goes away by itself.' },
  'over.until': { pro: 'Until a clock time', simple: 'Until a time' },
  'over.for': same('For a number of minutes'),
  'over.time': same('Start time (like 10:30)'),
  'over.minutes': same('Minutes'),
  'over.label': { pro: 'Text above the numbers', simple: 'Words above the numbers' },
  'over.labelDefault': same('Service starts in'),
  'over.full': { pro: 'Full screen', simple: 'Fill the big screen' },
  'over.corner': { pro: 'Corner, over the slides', simple: 'Small, in the corner' },
  'over.start': same('Start countdown'),
  'over.stop': same('Stop countdown'),
  'over.badTime': same('Type a time like 10:30.'),
  'over.running': same('Countdown: {time}'),
  'over.message': { pro: 'Message banner', simple: 'Message on the big screen' },
  'over.messageHint': { pro: 'A banner over the slides, for a short notice.', simple: 'A short note over the slides, such as “Car AB 123 is blocking the gate”.' },
  'over.messageText': same('Message'),
  'over.top': { pro: 'Top', simple: 'At the top' },
  'over.bottom': { pro: 'Bottom', simple: 'At the bottom' },
  'over.hideAfter': { pro: 'Hide after', simple: 'Take it off after' },
  'over.never': same('Until I hide it'),
  'over.seconds': same('{n} seconds'),
  'over.minutesN': same('{n} minutes'),
  'over.show': same('Show message'),
  'over.hide': same('Hide message'),
  'over.showing': same('Message: {text}'),
  'over.timer': { pro: 'Talk timer', simple: 'Sermon timer' },
  'over.timerHint': { pro: 'Shown to the operator only, not on the projector.', simple: 'Only you see this. It is not on the big screen.' },
  'over.timerMinutes': same('Length in minutes'),
  'over.timerStart': same('Start timer'),
  'over.timerStop': same('Stop timer'),
  'over.timerLeft': { pro: 'Talk: {time} left', simple: 'Sermon: {time} left' },
  'over.timerOver': { pro: 'Talk: {time} over', simple: 'Sermon: {time} over time' },
  // ---- fix a word on screen
  'fix.button': { pro: 'Fix a typo on screen', simple: 'Fix a word on screen' },
  'fix.hint': { pro: 'Updates the live slide at once and saves the song.', simple: 'Changes the slide on the big screen at once and saves the song.' },
  'fix.save': same('Fix it now'),
  'fix.cannot': { pro: 'This slide cannot be fixed here. Use “Edit song” instead.', simple: 'This slide cannot be fixed here. Use “Change words” on the song.' },
  // ---- portable service file
  'file.save': { pro: 'Export service file', simple: 'Save the list to a file' },
  'file.open': { pro: 'Open service file', simple: 'Open a list file' },
  'file.hint': {
    pro: 'One .zamar file with the songs, media and theme, to take to another computer.',
    simple: 'One file with the songs, pictures and videos, to take to another computer.'
  },
  'file.saveTitle': { pro: 'Export service file', simple: 'Save the list to a file' },
  'file.openTitle': { pro: 'Open service file', simple: 'Open a list file' },
  'file.kind': { pro: 'Zamar service file', simple: 'Zamar list file' },
  'file.working': same('Working…'),
  'file.savedTitle': { pro: 'Service file saved', simple: 'The list is saved' },
  'file.saved': { pro: '{n} items saved to {file}', simple: 'Saved to {file} ({n} on the list).' },
  'file.skipped': { pro: 'Left out (not found): {titles}', simple: 'Left out, because they could not be found: {titles}' },
  'file.openedTitle': { pro: 'Service file opened', simple: 'The list is open' },
  'file.opened': { pro: '“{name}” opened with {n} items.', simple: '“{name}” is open ({n} on the list).' },
  'file.songsAdded': same('New songs added: {n}'),
  'file.mediaAdded': { pro: 'Media files added: {n}', simple: 'Pictures and videos added: {n}' },
  'file.slidesAdded': { pro: 'Presentations added: {n}', simple: 'Slide shows added: {n}' },
  'file.biblesMissing': {
    pro: 'Not installed here: {bibles}. Import these Bibles to show those verses.',
    simple: 'These Bibles are not on this computer: {bibles}. Bring them in to show those verses.'
  },
  'file.useLook': { pro: 'Also use its theme (background and logo)', simple: 'Also use its background and logo' },
  'file.lookUsed': { pro: 'Theme applied.', simple: 'Background and logo are now in use.' },
  'file.notZamar': { pro: 'That is not a Zamar service file.', simple: 'That is not a Zamar list file.' },
  'file.newer': { pro: 'This file was saved by a newer Zamar. Please update Zamar.', simple: 'This file comes from a newer Zamar. Please get the newest Zamar.' },
  'file.tooBig': { pro: 'The media is too large for one file (over 3.5 GB).', simple: 'The pictures and videos are too big for one file.' },
  'file.damaged': same('The file is damaged.'),
  // ---- lost files
  'lost.button': { pro: 'Missing media: {n}', simple: 'Lost pictures or videos: {n}' },
  'lost.title': { pro: 'Missing media', simple: 'Lost pictures and videos' },
  'lost.none': { pro: 'No files are missing.', simple: 'Nothing is lost.' },
  'lost.explain': { pro: 'These files are no longer in the media folder.', simple: 'Zamar cannot find the files for these.' },
  'lost.search': { pro: 'Search a folder…', simple: 'Look in a folder…' },
  'lost.searchHint': {
    pro: 'Zamar searches the folder (a USB stick, a backup) and restores exact copies, whatever they are named now.',
    simple: 'Zamar looks inside the folder (a USB stick, an old copy) and brings back the same files, whatever they are called now.'
  },
  'lost.searching': same('Looking…'),
  'lost.replace': { pro: 'Choose a file…', simple: 'Pick a new file…' },
  'lost.found': { pro: 'Restored {found} (searched {n} files).', simple: 'Brought back {found} (looked at {n} files).' },
  'lost.background': same('Background picture'),
  'lost.backgroundVideo': same('Background video'),
  'lost.logo': same('Church logo'),
  'lost.folderTitle': { pro: 'Folder to search for the missing files', simple: 'Folder to look in' },
  'lost.replaceTitle': { pro: 'Choose a replacement file', simple: 'Pick a new file' },
  'lost.replaceFilter': { pro: 'Media files', simple: 'Pictures, videos and sound' },
  // ---- two Bibles together
  'bible.second': { pro: 'Parallel translation', simple: 'Second Bible' },
  'bible.secondNone': { pro: 'None', simple: 'Just one' }
} satisfies Record<string, Word>

export type SafetyWordKey = keyof typeof SAFETY_WORDS
