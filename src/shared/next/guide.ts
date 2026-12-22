// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w
const same = (text: string) => ({ pro: text, simple: text })

export const GUIDE_WORDS = word({
  'guide.section': same('Help and getting started'),

  // ---- what's new
  'guide.new.title': same("What's new in Zamar {version}"),
  'guide.new.intro': { pro: 'Zamar was updated. This is what changed.', simple: 'Zamar has been updated. Here is what is new.' },
  'guide.new.inVersion': same('New in version {version}'),
  'guide.new.ok': same('Got it'),
  'guide.new.again': { pro: "Read this again any time: Help, then What's new.", simple: "You can read this again. Open Help and press What's new." },
  'guide.new.open': same("What's new"),
  'guide.new.openHint': { pro: 'What changed in this version of Zamar.', simple: 'What is new in this Zamar.' },
  'guide.new.clicker.title': same('Try your clicker before the service'),
  'guide.new.clicker.body': {
    pro: 'Settings, Keyboard shortcuts has a clicker test. Press each button and Zamar says what it does. A button Zamar does not know can be set to next, previous or black in one press.',
    simple: 'In Settings, under Keyboard keys, you can try your clicker. Press each button and Zamar tells you what it does. If a button does nothing, one press makes it work.'
  },
  'guide.new.tours.title': { pro: 'Short tours of the Pro screens', simple: 'Short tours of the extra screens' },
  'guide.new.tours.body': {
    pro: 'Three one-minute tours in Settings walk through the phone remote, the stage display and the livestream output. They only point and explain; nothing is changed.',
    simple: "In Pro, Settings has three short tours: the phone remote, the singers' screen and the livestream. They only point and explain. Nothing is changed."
  },
  'guide.new.translate.title': same('Fix a translation inside Zamar'),
  'guide.new.translate.body': {
    pro: 'Settings has a translation editor: each English phrase beside the translation. Fixes are saved as you type, survive language updates, and export as one small file to send back for everyone.',
    simple: 'In Settings you can now correct Zamar in your own language. You see the English and your language side by side. You can save your fixes to a small file and send it, so every church gets them.'
  },
  // ---- the other pieces' features (added in the closing pass, so the page covers all 15)
  'guide.new.lists.title': { pro: 'Whole services from OpenLP, FreeShow and ProPresenter', simple: 'Bring a whole service from another program' },
  'guide.new.lists.body': {
    pro: 'Under “Bring in files”, “Other worship programs” now opens an OpenLP service file, a FreeShow project or a ProPresenter 7 playlist as a ready service order, like EasyWorship schedules. Every item is shown before anything is saved.',
    simple: 'Under “Bring in files” you can now open a whole service saved from OpenLP, FreeShow or ProPresenter. Zamar shows you each part first, then makes the list for you.'
  },
  'guide.new.passages.title': { pro: 'Bible passages and backgrounds come along too', simple: 'Verses and backgrounds come along too' },
  'guide.new.passages.body': {
    pro: 'EasyWorship and ProPresenter files now bring their Bible passages into the service order and their background pictures and videos into Media, not only the songs.',
    simple: 'Files from EasyWorship and ProPresenter now bring their Bible verses and their background pictures and videos, not only the songs.'
  },
  'guide.new.sword.title': { pro: 'More SWORD Bibles load', simple: 'More Bibles can be added' },
  'guide.new.sword.body': {
    pro: 'SWORD modules with NRSV, Catholic, Luther and other verse numberings now load with the right verse numbers. Before, only KJV numbering was read.',
    simple: 'More SWORD Bibles can now be added. That includes Bibles that count their verses differently, such as NRSV, Catholic and Luther Bibles.'
  },
  'guide.new.undo.title': { pro: 'Undo and redo in the service order', simple: 'Take back a change to today’s list' },
  'guide.new.undo.body': {
    pro: 'Undo and Redo above the service order take back adding, removing or moving an item. Ctrl+Z works too (Cmd+Z on a Mac). In the song editor, Find and replace changes a word everywhere in a song.',
    simple: 'Removed the wrong song? Press Undo above today’s list. And inside a song, “Find and change words” fixes a word everywhere in that song at once.'
  },
  'guide.new.ownfx.title': { pro: 'An effect for one song or one slide', simple: 'A word effect for just one song or slide' },
  'guide.new.ownfx.body': {
    pro: 'Effect, beside an item’s title, gives that item or single slides their own word effect, e.g. Typewriter only on the sermon points. Everything else keeps the effect from Settings.',
    simple: 'Press “Word effect” beside a song’s name to choose how its words arrive, for the whole song or for one slide. Everything else stays as it is in Settings.'
  },
  'guide.new.accent.title': { pro: 'Accent colour', simple: 'An accent colour for your church' },
  'guide.new.accent.body': {
    pro: 'Each theme now has an accent colour. Colour effects use it in place of Zamar’s gold.',
    simple: 'In Settings you can pick one accent colour to go with your look. Effects that colour the words use it.'
  },
  'guide.new.stagebibles.title': { pro: 'All Bible versions on the stage display', simple: "Every Bible on the singers' screen" },
  'guide.new.stagebibles.body': {
    pro: 'A passage shown in two or three versions now shows all of them on the stage display, each under its abbreviation. Settings can limit it to the first version.',
    simple: "When a verse is shown from two or three Bibles, the singers' screen now shows all of them. In Settings you can ask for only the first."
  },
  'guide.new.urdu.title': { pro: 'Urdu Nastaliq, and fonts by script', simple: 'An Urdu font, and fonts for your language' },
  'guide.new.urdu.body': {
    pro: 'Zamar ships Noto Nastaliq Urdu. “Fonts by script” in Settings shows each font set in the script you pick and marks fonts that lack it.',
    simple: 'Zamar now comes with a font that writes Urdu the way Urdu books do. “Fonts for your language” in Settings shows how each font writes your language.'
  },
  'guide.new.oldvideo.title': { pro: 'Convert old videos to MP4', simple: 'Old videos that would not play' },
  'guide.new.oldvideo.body': {
    pro: '“Add an old video as MP4” under Media converts .wmv, .avi and similar files, and the pre-service check offers “Convert to MP4” for a video this computer cannot play. It needs the video tool, a one-time download. The original file is never changed.',
    simple: 'Under Pictures, “Add an old video” makes a copy of an old video that plays. The check before the service offers “Fix this video” for one that will not play. Your own file is not changed.'
  },
  'guide.new.backup.title': { pro: 'Back up now, to a USB stick, and restore one song', simple: 'Safety copies when you want them' },
  'guide.new.backup.body': {
    pro: 'Settings has “Back up now” and “Copy backup to a USB stick”. “Restore one song” opens a backup and brings back a single song without touching anything else.',
    simple: 'In Settings, “Make a safety copy now” saves your songs at once. “Copy to a USB stick” puts a copy on a stick. “Bring back one song” brings back only that song.'
  },
  'guide.new.autocheck.title': { pro: 'The pre-service check runs by itself', simple: 'The check before the service runs by itself' },
  'guide.new.autocheck.body': {
    pro: 'Enter your service days and times once under “Automatic pre-service check”. Thirty minutes before each one, Zamar runs the check and shows the result. It only runs while Zamar is open.',
    simple: 'Tell Zamar when your services start. It then checks everything 30 minutes before. Zamar must be open for this.'
  },
  'guide.new.whatsnew.title': same('This page'),
  'guide.new.whatsnew.body': {
    pro: 'After each update Zamar shows once what changed. It never appears during a service: only when Zamar starts.',
    simple: 'After each update Zamar shows this page once. It only appears when Zamar starts, never in the middle of a service.'
  },

  // ---- press your clicker
  'guide.click.title': { pro: 'Clicker test', simple: 'Try your clicker' },
  'guide.click.hint': {
    pro: 'Check that the buttons on a presentation clicker move the slides, and set a button Zamar does not know yet.',
    simple: 'Check that the buttons on your clicker move the slides. Do this before the service starts.'
  },
  'guide.click.start': { pro: 'Test a clicker…', simple: 'Try my clicker…' },
  'guide.click.press': same('Press each button on your clicker now.'),
  'guide.click.safe': { pro: 'The projector does not change during the test.', simple: 'The big screen does not change while you try.' },
  'guide.click.job.next': same('Forward button'),
  'guide.click.job.prev': same('Back button'),
  'guide.click.job.black': { pro: 'Black-screen button (not every clicker has one)', simple: 'Blank-screen button (not every clicker has one)' },
  'guide.click.works': same('Works'),
  'guide.click.waiting': same('Not pressed yet'),
  'guide.click.got': same('You pressed {key}. Zamar uses it for: {action}.'),
  'guide.click.gotNone': same('You pressed {key}. Zamar does not use this button yet.'),
  'guide.click.gotNumber': same('You pressed {key}. It jumps to slide {key}.'),
  'guide.click.gotNever': same('You pressed {key}. Zamar cannot use this button.'),
  'guide.click.useFor': same('Use this button for:'),
  'guide.click.changeTo': same('Use it for something else:'),
  'guide.click.set': same('Done. {key} is now: {action}.'),
  'guide.click.allGood': same('Forward and back both work. Your clicker is ready.'),
  'guide.click.nothing': {
    pro: 'Nothing arriving? Check the USB receiver is plugged in and the batteries are fresh. If the clicker has a mouse mode switch, turn it off.',
    simple: 'Nothing happening? Check the small plug of the clicker is in the computer. Check its batteries. If the clicker has a mouse switch, turn it off.'
  },
  'guide.click.stop': { pro: 'Finish test', simple: 'Finish' },

  // ---- tours for the Pro screens
  'guide.tour.title': { pro: 'Tours of the Pro screens', simple: 'Tours of the extra screens' },
  'guide.tour.hint': { pro: 'Each tour takes about a minute and changes nothing.', simple: 'Each tour takes about a minute. Nothing is changed.' },
  'guide.tour.proOnly': {
    pro: "Switch to Pro for tours of the phone remote, the stage display and the livestream output.",
    simple: "Switch to Pro to see tours of the phone remote, the singers' screen and the livestream."
  },
  'guide.tour.remote.name': same('Phone remote'),
  'guide.tour.singers.name': { pro: 'Stage display', simple: "Singers' screen" },
  'guide.tour.stream.name': same('Livestream'),
  'guide.tour.remote.on.title': same('Turn the phone remote on'),
  'guide.tour.remote.on.body': {
    pro: 'Tick this to let phones on the same Wi-Fi control the slides. Nothing leaves the building: the phone talks straight to this computer.',
    simple: 'Tick this box to let a phone change the slides. The phone must be on the same Wi-Fi as this computer.'
  },
  'guide.tour.remote.code.title': same('Scan the square, type the PIN'),
  'guide.tour.remote.code.body': {
    pro: "Once the remote is on, a QR code and a six-digit PIN appear here. Point the phone's camera at the code, open the link, and type the PIN. No app is needed.",
    simple: "When it is on, a square code and a PIN appear here. Point the phone's camera at the square and open the link. Then type the PIN. The phone needs no app."
  },
  'guide.tour.remote.safe.title': same('Who can connect'),
  'guide.tour.remote.safe.body': {
    pro: 'Only phones with the PIN get in. "New code" changes the PIN and disconnects every phone, for when a volunteer leaves the team.',
    simple: 'Only phones with the PIN get in. The button for a new code makes a new PIN. Every phone must then type the new one.'
  },
  'guide.tour.singers.on.title': { pro: 'Turn the stage display on', simple: "Turn the singers' screen on" },
  'guide.tour.singers.on.body': {
    pro: 'The stage display is a screen facing the platform. It shows the current slide large, with the next line underneath, so the band never turns round.',
    simple: 'This is a screen that faces the singers. It shows the words now on the big screen, and what comes next.'
  },
  'guide.tour.singers.screen.title': same('Choose its screen'),
  'guide.tour.singers.screen.body': {
    pro: 'It needs a third screen: one for you, one for the room, one for the platform. Pick it here once it is on, and set the text size for the distance.',
    simple: 'It needs a third screen: yours, the big screen, and one for the singers. When it is on, choose the screen here. You can also make the words bigger.'
  },
  'guide.tour.singers.extras.title': same('Next line, clock and chords'),
  'guide.tour.singers.extras.body': {
    pro: 'Choose what the platform sees besides the words: the next slide, a clock, and chords for songs that have them.',
    simple: 'Choose what else the singers see: what comes next, a clock, and chords for songs that have them.'
  },
  'guide.tour.stream.on.title': { pro: 'Words for the livestream', simple: 'Words for the livestream' },
  'guide.tour.stream.on.body': {
    pro: 'This serves the current slide as a browser source: words on a see-through background that OBS, vMix or similar lays over the camera picture.',
    simple: 'This makes a web link that shows the words on their own. Your streaming program puts them over the camera picture.'
  },
  'guide.tour.stream.link.title': same('Copy the link'),
  'guide.tour.stream.link.body': {
    pro: 'Once it is on, the link appears here. In OBS add a Browser source and paste it. If the streaming computer is a different one, also tick the box for other computers.',
    simple: 'When it is on, the link appears here. Copy it and paste it into your streaming program as a browser source.'
  },
  'guide.tour.stream.look.title': same('How the words look on the stream'),
  'guide.tour.stream.look.body': {
    pro: 'Lower third or full screen, and the background behind the words. There is also a separate window with the same picture, for hardware mixers that capture a screen.',
    simple: 'Choose where the words sit and what is behind them. There is also a separate window, for mixers that copy a screen.'
  },

  // ---- editing a translation
  'guide.tr.title': same('Check or fix a translation'),
  'guide.tr.open': same('Check or fix a translation…'),
  'guide.tr.hint': {
    pro: 'Each English phrase beside its translation. Fix what reads wrong; changes are saved as you go and nothing has to be finished.',
    simple: 'See the English and your language side by side. Fix anything that reads wrong. You do not have to finish.'
  },
  'guide.tr.which': same('Language to work on'),
  'guide.tr.choose': same('Choose a language…'),
  'guide.tr.none': {
    pro: 'No language added yet. Get one under Language, or start a new one here.',
    simple: 'No language added yet. Get one under Language, or start a new one here.'
  },
  'guide.tr.new': same('Start a new language…'),
  'guide.tr.newCode': same('Short code, for example es, fr or pt-BR'),
  'guide.tr.newName': same("The language's own name, for example Español"),
  'guide.tr.create': same('Start'),
  'guide.tr.badCode': same('The code is two or three letters, for example es. A region can follow, as in pt-BR.'),
  'guide.tr.badName': same('Type the name of the language.'),
  'guide.tr.exists': same('Zamar already has a language with this code. Choose it in the list.'),
  'guide.tr.progress': same('{done} of {total} texts translated'),
  'guide.tr.search': same('Find a phrase, in English or in the translation'),
  'guide.tr.all': same('All ({n})'),
  'guide.tr.todo': same('Still in English ({n})'),
  'guide.tr.mine': same('Changed by me ({n})'),
  'guide.tr.english': same('English'),
  'guide.tr.proText': same('Pro words'),
  'guide.tr.simpleText': same('Simple words'),
  'guide.tr.rules': {
    pro: 'Keep anything in {curly brackets} exactly as written: Zamar puts a number or a name there. Simple words must be plain, everyday words. An empty box shows English.',
    simple: 'Keep anything in {curly brackets} exactly as written. Zamar puts a number or a name there. Simple words must be plain, everyday words. An empty box shows English.'
  },
  'guide.tr.holes': same('Not saved. These must stay exactly as in the English: {names}'),
  'guide.tr.long': same('Not saved. This is far too long.'),
  'guide.tr.failed': same('Not saved. Close this window and try again.'),
  'guide.tr.saved': same('Saved'),
  'guide.tr.changed': same('Changed by you'),
  'guide.tr.putBack': same('Put back'),
  'guide.tr.more': same('Show {n} more'),
  'guide.tr.noRows': same('Nothing matches.'),
  'guide.tr.saveFile': same('Save my fixes to a file…'),
  'guide.tr.saveFileHint': {
    pro: 'A small file with only your changes. Send it to the Zamar project and it is added for every church.',
    simple: 'This makes a small file with only your changes. Send it to the Zamar project, so every church gets your fixes.'
  },
  'guide.tr.savedFile': same('Saved. Now send that file to the Zamar project.'),
  'guide.tr.sendPage': same('Open the page to send it ↗'),
  'guide.tr.inUse': {
    pro: 'Zamar is using this language. Press Done to see your changes everywhere.',
    simple: 'Zamar is using this language. Press Done to see your changes everywhere.'
  },
  'guide.tr.notInUse': {
    pro: 'Zamar is not using this language now. Choose it under Language to see your changes.',
    simple: 'Zamar is not using this language now. Choose it under Language to see your changes.'
  },
  'guide.tr.kept': {
    pro: 'Your fixes are kept when a newer copy of this language is downloaded.',
    simple: 'Your fixes stay when you get a newer copy of this language.'
  },

  // ---- help pages
  'help.clicker.title': { pro: 'Test a clicker', simple: 'Try your clicker' },
  'help.clicker.body': {
    pro: 'A presentation clicker is a small keyboard: most send Page Down and Page Up, and the black-screen button sends B or a full stop. Zamar already knows these.\nTo check yours, open Settings, find Keyboard shortcuts and press "Test a clicker". Press each button. Zamar shows the key it received and what it does, and ticks off forward and back.\nIf a button sends a key Zamar does not use, choose next slide, previous slide or black screen and it is set at once.\nIf nothing arrives, check the USB receiver and the batteries, and turn off mouse mode if the clicker has one. The clicker only works while the Zamar window is in front.',
    simple: 'A clicker is a small remote for changing slides. Most clickers work in Zamar straight away.\nTo check yours, open Settings and find Keyboard keys. Press "Try my clicker". Then press each button on the clicker. Zamar tells you what each one does.\nIf a button does nothing yet, choose what it should do. It works from then on.\nIf nothing happens at all, check the small plug of the clicker is in the computer. Check its batteries too. The clicker only works while the Zamar window is in front.'
  },
  'help.protours.title': { pro: 'Tours of the Pro screens', simple: 'Tours of the extra screens' },
  'help.protours.body': {
    pro: 'Settings, "Help and getting started" has three short tours: the phone remote, the stage display and the livestream output. Each lights up the controls one at a time and says what they do. A tour never changes a setting.\nThe first tour of the main window is under Help, "Take the tour again".',
    simple: "In Pro, Settings has three short tours. They show the phone remote, the singers' screen and the livestream. Each tour points at one thing at a time and says what it does. A tour never changes anything.\nThe first tour of the main window is in Help."
  },
  'help.translate.title': same('Fix a translation'),
  'help.translate.body': {
    pro: 'Open Settings, "Help and getting started", "Check or fix a translation" and choose the language. Each English phrase is shown beside its translation, with the Pro and the Simple wording. Type a better text and move on: it is saved at once. Search finds a phrase by its English or translated words; "Still in English" lists what nobody has translated.\nKeep anything in {curly brackets} as it is. An empty box shows English.\nPress Done to see the changes in Zamar. Your fixes stay when a newer copy of the language is downloaded.\n"Save my fixes to a file" writes only what you changed. Send that file to the Zamar project and the fixes are added for every church. You can also start a brand-new language here.',
    simple: 'Open Settings and find "Check or fix a translation". Choose your language. You see the English on one side and your language on the other. Type a better text and move on. It is saved at once.\nKeep anything in {curly brackets} as it is. An empty box shows English.\nPress Done to see your changes in Zamar.\nTo share your fixes, press "Save my fixes to a file". Send that file to the Zamar project. Then every church gets them.'
  },
  'help.whatsnew.title': same("What's new after an update"),
  'help.whatsnew.body': {
    pro: "The first time Zamar starts after an update it shows a short page of what changed. It never opens during a service.\nTo read it again, open Help and press What's new.",
    simple: "After an update, Zamar shows a short page of what is new. It only shows when Zamar starts.\nTo read it again, open Help and press What's new."
  }
})

export const GUIDE_HELP: HelpTopic[] = [
  { id: 'clicker', title: 'help.clicker.title', body: 'help.clicker.body', also: 'clicker presenter remote pointer logitech button page down page up usb receiver test press' },
  { id: 'protours', title: 'help.protours.title', body: 'help.protours.body', also: 'tour guide walkthrough chapter phone remote stage display singers livestream learn pro', proOnly: true },
  { id: 'translate', title: 'help.translate.title', body: 'help.translate.body', also: 'translation translate language editor review reviewer fix correct wording native speaker send back share' },
  { id: 'whatsnew', title: 'help.whatsnew.title', body: 'help.whatsnew.body', also: 'new update updated version changes release notes changelog' }
]
