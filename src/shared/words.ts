// Every word the operator sees, written twice: once in the usual worship-tech
// terms (Pro) and once in plain words anyone can follow (Simple).
// Screens ask for a word by its key, so no screen can forget one version.
// tests/words.test.ts checks both versions exist and the simple one avoids jargon.

import { V1_WORDS } from './words-v1'
import { SAFETY_WORDS } from './words06'
import { WORDS_05 } from './words05'
import { V1B_IMPORT_WORDS } from './words-v1b-import'
import { V1B_EDITOR_WORDS } from './words-v1b-editor'
import { V1B_SYSTEM_WORDS } from './words-v1b-system'
import { V1B_EFFECTS_WORDS } from './words-v1b-effects'
import { V1B_SAFETY_WORDS } from './words-v1b-safety'
import { LATER_WORDS } from './words-later'
import { NEXT_WORDS } from './next'
import { V2_WORDS } from './words-v2'
import { SONGS2_WORDS } from './words-songs2'
import { V1A_WORDS } from './words-v1a'

export type UiMode = 'simple' | 'pro'

export interface Word {
  pro: string
  simple: string
}

const same = (text: string): Word => ({ pro: text, simple: text })

export const WORDS = {
  // ---- the 15 new features, one file per piece (src/shared/next/)
  ...NEXT_WORDS,
  // ---- later features: listening, recording, permissions, add-ons, joined projectors (src/shared/later/)
  ...LATER_WORDS,
  // ---- release 0.5: transitions, singers' screen, livestream (src/shared/words05.ts)
  ...WORDS_05,
  // ---- header
  'mode.label': { pro: 'Interface level', simple: 'How much to show' },
  'mode.simple': same('Simple'),
  'mode.pro': same('Pro'),
  'mode.simpleHint': same('Plain words and only what you need'),
  'mode.proHint': same('Every feature and the usual terms'),
  'header.service': { pro: 'Service', simple: "Today's list" },
  'header.newService': { pro: '+ New service…', simple: '+ Start a new list…' },
  'header.newServiceName': { pro: 'Service {date}', simple: 'List for {date}' },
  'header.firstServiceName': same('Sunday service'),
  'header.liveTag': { pro: 'LIVE', simple: 'ON SCREEN' },
  'header.black': { pro: 'Black', simple: 'Blank screen' },
  'header.blackHint': { pro: 'Black out the projector', simple: 'Shows nothing' },
  'header.clear': { pro: 'Clear text', simple: 'Hide words' },
  'header.clearHint': { pro: 'Remove the text, keep the background', simple: 'Keeps the background' },
  'header.logo': { pro: 'Logo', simple: 'Show logo' },
  'header.logoHint': { pro: 'Full-screen logo', simple: 'Church logo only' },
  'header.settings': same('Settings'),
  'live.black': { pro: 'Screen is black', simple: 'The big screen is blank' },
  'live.logo': { pro: 'Logo screen is live', simple: 'The big screen shows the church logo' },
  'live.nothing': { pro: 'Nothing on the projector yet', simple: 'Nothing on the big screen yet' },
  'live.summary': { pro: '{title} · {label} (slide {n} of {total})', simple: '{title} · {label} (slide {n} of {total})' },
  'live.cleared': { pro: ' · text cleared', simple: ' · words hidden' },
  'screen.on': { pro: 'Projector on {screen}', simple: 'Big screen is on' },
  'screen.second': same('second screen'),
  'screen.one': { pro: 'Only one screen found', simple: 'Big screen not plugged in' },
  'screen.off': { pro: 'Projector is off', simple: 'Big screen is turned off' },
  'recovered': {
    pro: 'Zamar closed unexpectedly last time. The projector is back on the slide that was showing.',
    simple: 'Zamar closed by accident last time. The big screen is back on the same slide.'
  },
  'ok': same('OK'),
  'done': same('Done'),
  'back': same('← Back'),
  'cancel': same('Cancel'),
  // ---- left tabs
  'tab.songs': same('Songs'),
  'tab.bible': same('Bible'),
  'tab.import': { pro: 'Import', simple: 'Bring in' },
  'tab.slides': { pro: 'Presentations', simple: 'Slide shows' },
  // ---- songs
  'songs.search': { pro: 'Search title or any line', simple: 'Find a song (type any words from it)' },
  'songs.searchExample': same('e.g. amazing grace'),
  'songs.none': { pro: 'No songs match.', simple: 'No song has those words.' },
  'songs.empty': {
    pro: 'Your song library is empty. Add a song or import your songs.',
    simple: 'There are no songs yet. Add a song, or bring in the songs you already have.'
  },
  'songs.new': { pro: '+ New song or paste lyrics', simple: '+ Add a song' },
  // ---- bible
  'bible.none': {
    pro: 'No Bibles yet. Use Import to add a Bible file (OSIS, Zefania or USFM).',
    simple: 'There is no Bible yet. Use “Bring in” to add one.'
  },
  'bible.search': { pro: 'Type a reference or words', simple: 'Type a verse (like John 3:16) or any words' },
  'bible.searchExample': same('e.g. jn316 or love is patient'),
  'bible.verse': same('verse'),
  'bible.verses': same('verses'),
  'bible.enter': same('press Enter to show'),
  'bible.found': same('{n} verses found'),
  'bible.translation': { pro: 'Translation', simple: 'Which Bible' },
  'bible.understood': {
    pro: 'Also understood: “john 3 16”, “Jn 3:16”, “1 cor 13”, “ps23”, “rom 8:28-30”',
    simple: 'You can type it any way: “john 3 16”, “Jn 3:16”, “ps23”'
  },
  'bible.recent': { pro: 'Recent verses', simple: 'Verses used lately' },
  // ---- item view
  'item.pickTitle': { pro: 'Pick a song, a Bible passage or a presentation', simple: 'Pick a song, a Bible verse or a slide show' },
  'item.pickHint': {
    pro: 'Its slides appear here. Click a slide to put it on the projector.',
    simple: 'Its slides appear here. Click a slide to show it on the big screen.'
  },
  'item.order': { pro: 'Order', simple: 'Order of parts' },
  'item.edit': { pro: 'Edit song', simple: 'Change words' },
  'item.add': { pro: '+ Add to service', simple: "+ Add to today's list" },
  'item.hint': {
    pro: 'Click a slide to show it on the projector. Arrow keys or space move to the next slide.',
    simple: 'Click a slide to show it on the big screen. Press the space bar for the next one.'
  },
  'item.showAria': { pro: 'Show slide {n}, {label}, live', simple: 'Show slide {n}, {label}, on the big screen' },
  'item.rename': same('Rename'),
  'item.renameSave': same('Save name'),
  'item.delete': same('Delete'),
  'item.deleteYes': { pro: 'Yes, delete this presentation', simple: 'Yes, delete this slide show' },
  // ---- slide shows
  'slides.search': { pro: 'Search presentations', simple: 'Find a slide show' },
  'slides.searchExample': same('e.g. Easter sermon'),
  'slides.none': { pro: 'No presentations match.', simple: 'No slide show has those words.' },
  'slides.empty': {
    pro: 'No presentations yet. Import a PowerPoint, Keynote or PDF file, or drop one on this window.',
    simple: 'There are no slide shows yet. Bring in a PowerPoint file, or drag one onto this window.'
  },
  'slides.new': { pro: '+ Import a presentation', simple: '+ Bring in a PowerPoint file' },
  'slides.pictures': { pro: 'Pictures', simple: 'As designed' },
  'slides.words': { pro: 'Text', simple: 'Words only' },
  'slides.count': same('{n} slides'),
  // ---- service list
  'service.title': { pro: 'Service order', simple: "Today's list" },
  'service.empty': {
    pro: 'Pick a song or verse, then press “Add to service”.',
    simple: 'Pick a song or verse, then press “Add to today\'s list”.'
  },
  'service.song': same('Song'),
  'service.bible': same('Bible'),
  'service.slides': { pro: 'Slides', simple: 'Slide show' },
  'service.up': same('Move {title} up'),
  'service.down': same('Move {title} down'),
  'service.remove': { pro: 'Remove {title} from the service', simple: 'Take {title} off the list' },
  // ---- live panel
  'livepanel.title': { pro: 'On the projector now', simple: 'On the big screen now' },
  'livepanel.next': same('Next: {label}: {text}'),
  'livepanel.last': { pro: 'Last slide of this item', simple: 'This is the last slide' },
  'livepanel.nothing': same('Nothing is showing'),
  'livepanel.picture': same('picture'),
  'livepanel.prev': same('◀ Previous'),
  'livepanel.nextBtn': same('Next ▶'),
  // ---- footer
  'foot.saved': { pro: 'Saved automatically', simple: 'Everything saves by itself' },
  'foot.next': same('Space or → next slide'),
  'foot.prev': same('← previous'),
  'foot.black': { pro: 'B black screen', simple: 'B blank screen' },
  'foot.clear': { pro: 'C clear text', simple: 'C hide words' },
  'foot.logo': { pro: 'L logo screen', simple: 'L show logo' },
  'foot.find': same('Ctrl+F find song'),
  'foot.bible': same('Ctrl+B Bible'),
  // ---- welcome
  'welcome.title': same('Welcome to Zamar'),
  'welcome.body': {
    pro: 'Have you used worship projection software before? You can change this any time with the Simple / Pro switch at the top.',
    simple: 'Have you used worship projection software before? You can change this any time with the Simple / Pro switch at the top.'
  },
  'welcome.new': same("I'm new to this"),
  'welcome.newHint': same('Keep it simple, with plain words and only what I need.'),
  'welcome.used': same("I've used it before"),
  'welcome.usedHint': same('Show every feature and the usual terms.'),
  // ---- song editor
  'editor.aria': { pro: 'Edit song', simple: 'Change song words' },
  'editor.back': { pro: '← Back to library', simple: '← Back to all songs' },
  'editor.edit': { pro: 'Edit song', simple: 'Change song words' },
  'editor.new': { pro: 'New song', simple: 'Add a song' },
  'editor.saving': same('Saving…'),
  'editor.saved': { pro: 'Saved automatically', simple: 'Saved' },
  'editor.error': same('Could not save'),
  'editor.history': same('Earlier versions'),
  'editor.historyHide': same('Hide earlier versions'),
  'editor.historyTitle': same('Earlier versions (newest first)'),
  'editor.historyNone': same('No earlier versions yet.'),
  'editor.restore': { pro: 'Restore', simple: 'Bring back' },
  'editor.delete': same('Delete'),
  'editor.deleteYes': same('Yes, delete this song'),
  'editor.title': { pro: 'Title', simple: 'Song name' },
  'editor.titleExample': { pro: 'Song title', simple: 'Name of the song' },
  'editor.author': same('Author'),
  'editor.ccli': same('CCLI song number'),
  'editor.optional': same('optional'),
  'editor.copyright': same('Copyright line (shown on the first and last slide)'),
  'editor.tags': same('Tags'),
  'editor.tagsExample': same('e.g. hymn, christmas'),
  'editor.lines': same('Lines per slide'),
  'editor.whole': { pro: 'Whole section', simple: 'Whole part' },
  'editor.lyrics': { pro: 'Lyrics', simple: 'Song words' },
  'editor.clean': { pro: 'Clean up pasted text', simple: 'Tidy up' },
  'editor.cleanHint': {
    pro: 'Paste lyrics from anywhere. Clean up removes chords, verse numbers and website clutter, and finds Verse, Chorus and Bridge. Put a heading like [Chorus] above each section.',
    simple: 'Type the words, or paste them from anywhere and press “Tidy up”. Leave an empty line between verses. Write [Chorus] above the chorus.'
  },
  'editor.cleaned': { pro: 'Cleaned: {n} sections found.', simple: 'Tidied: found {n} parts.' },
  'editor.orderTitle': { pro: 'Order of sections', simple: 'Order of parts' },
  'editor.orderHint': {
    pro: 'Click a section to add it to the order. Leave empty to use the order in the lyrics.',
    simple: 'Click a part to add it to the order. Leave empty to sing it as written.'
  },
  'editor.reset': same('Reset'),
  'editor.preview': { pro: 'Slides preview ({n})', simple: 'How the slides will look ({n})' },
  'editor.more': same('…and {n} more'),
  // ---- import
  'import.title': { pro: 'Import songs, Bibles and presentations', simple: 'Bring in songs, Bibles and slides' },
  'import.songFiles': same('Song files'),
  'import.songFilesHint': {
    pro: 'OpenLyrics, OpenSong, ChordPro, a Kinnor songbook (.cho), SongSelect text, Word (.docx), plain text, or a zip of them',
    simple: 'Songs saved from another program, a songbook from the Kinnor app, Word files, or plain text files'
  },
  'import.bibleFile': same('Bible file'),
  'import.bibleFileHint': {
    pro: 'OSIS, Zefania, Beblia, USFM, SWORD module (.zip), OpenLP (.sqlite) or FreeShow (.fsb)',
    simple: 'A Bible you have downloaded as a file'
  },
  'import.paste': { pro: 'Paste lyrics', simple: 'Paste song words' },
  'import.pasteHint': same('From a website or document'),
  'import.slides': { pro: 'PowerPoint, Keynote or PDF', simple: 'PowerPoint slides' },
  'import.slidesHint': {
    pro: '.pptx, .ppt, .key, .odp or .pdf, as text, as pictures, or both',
    simple: 'Show them as they look, or use just the words'
  },
  'import.slidesFile': { pro: 'Presentation files', simple: 'PowerPoint files' },
  'import.apps': same('Other worship programs'),
  'import.appsHint': same('OpenLP, FreeShow, EasyWorship 6 and 7 (songs and schedules), ProPresenter 4 to 7'),
  'import.appsHelp': same(
    'OpenLP: choose songs.sqlite or a service file (.osz). EasyWorship: choose both Songs.db and SongWords.db from its Data folder, or a schedule (.ewsx). ProPresenter: choose .pro, .pro6 or .proBundle files.'
  ),
  'import.howTitle': { pro: 'How should this come in?', simple: 'How do you want to show it?' },
  'import.slideCount': same('{n} slides'),
  'import.hiddenSkipped': same('{n} hidden slides left out'),
  'import.asPictures': { pro: 'Show the slides as they are (pictures)', simple: 'Show the slides as they look' },
  'import.asPicturesHint': {
    pro: 'Each slide becomes a full-quality picture, exactly as designed. Click-by-click animations are not kept.',
    simple: 'Each slide looks just like it does in PowerPoint. Moving effects inside a slide are left out.'
  },
  'import.asWords': { pro: 'Use the words in Zamar’s style', simple: 'Use just the words, in your church’s look' },
  'import.asWordsHint': {
    pro: 'Takes the text of every slide, in order. Your theme, logo and transitions apply.',
    simple: 'Takes the words from each slide and shows them in the look you chose for songs.'
  },
  'import.wordsSong': { pro: 'Looks like a song: becomes the song “{title}” ({parts})', simple: 'This looks like a song. It will be added to your songs as “{title}”.' },
  'import.wordsSlides': { pro: 'Becomes a text presentation of {n} slides', simple: 'It becomes a slide show of {n} slides with just the words.' },
  'import.noWords': { pro: 'No text was found in this file.', simple: 'There are no words to take from this file.' },
  'import.noPictures': {
    pro: 'No program on this computer can make pictures of this file. Install LibreOffice (free) or PowerPoint, or save it as .pptx.',
    simple: 'This computer cannot make pictures of these slides. Install LibreOffice (free) or PowerPoint first.'
  },
  'import.tool': same('Make the pictures with'),
  'import.toolPowerpoint': same('PowerPoint (exact match)'),
  'import.toolKeynote': same('Keynote (very close match)'),
  'import.toolLibreoffice': same('LibreOffice (very close match)'),
  'import.toolZamar': { pro: 'Zamar’s own drawing (3D, SmartArt and charts look simpler)', simple: 'Zamar itself (some fancy effects look simpler)' },
  'import.toolPdf': same('The PDF pages'),
  'import.getLibre': same('Get LibreOffice (free) for a closer match'),
  'import.atLeastOne': same('Tick at least one of the two.'),
  'import.commitSlides': { pro: 'Import', simple: 'Bring in' },
  'import.working': same('Working… a big file can take a minute.'),
  'import.making': same('Making pictures: slide {done} of {total}'),
  'import.madeWith': same('Pictures made with {tool}.'),
  'import.fellBack': same('The first choice did not work, so Zamar used {tool} instead.'),
  'import.findSlides': { pro: 'Find it in the Presentations tab.', simple: 'Find it in the Slide shows tab.' },
  'import.findSong': { pro: 'The song is in your library.', simple: 'The song is with your other songs.' },
  'import.nItems': same('{n} items'),
  'import.dropHere': { pro: 'Drop to import', simple: 'Drop the file here to bring it in' },
  'import.reading': same('Reading files…'),
  'import.files': same('{n} files'),
  'import.newSongs': same('{n} new songs'),
  'import.dups': { pro: '{n} already in your library (unticked)', simple: '{n} you already have (not ticked)' },
  'import.bad': same('{n} could not be read'),
  'import.colImport': { pro: 'Import', simple: 'Bring in' },
  'import.colTitle': { pro: 'Title', simple: 'Song name' },
  'import.colSections': same('Sections'),
  'import.colCopyright': same('Copyright'),
  'import.colStatus': { pro: 'Status', simple: 'Note' },
  'import.rowAria': { pro: 'Import {title}', simple: 'Bring in {title}' },
  'import.stNew': same('New'),
  'import.stDup': { pro: 'Already in library', simple: 'You already have it' },
  'import.stBad': same('Could not read'),
  'import.books': same('{books} books · {verses} verses'),
  'import.language': same(' · language {language}'),
  'import.copyrightLine': same('Copyright line shown on screen: {text}'),
  'import.noCopyright': same('(none in the file)'),
  'import.bibleDup': {
    pro: 'You already have a Bible with this name. Importing adds a second copy.',
    simple: 'You already have a Bible with this name. This will add a second copy.'
  },
  'import.rights': {
    pro: 'Only import songs and Bibles your church has the right to project, for example through a CCLI licence or because they are public domain.',
    simple: 'Only bring in songs and Bibles your church is allowed to show. A CCLI licence allows many songs. Old hymns and old Bibles are often free for everyone.'
  },
  'import.commitBible': { pro: 'Import this Bible', simple: 'Bring in this Bible' },
  'import.commitSong': { pro: 'Import {n} song', simple: 'Bring in {n} song' },
  'import.commitSongs': { pro: 'Import {n} songs', simple: 'Bring in {n} songs' },
  'import.added': same('{label} added'),
  'import.addedSong': { pro: '{n} song added to your library', simple: '{n} song added' },
  'import.addedSongs': { pro: '{n} songs added to your library', simple: '{n} songs added' },
  'import.undoHint': {
    pro: 'Changed your mind? Undo removes exactly what this import added and nothing else.',
    simple: 'Changed your mind? Undo takes out only what was just added, and nothing else.'
  },
  'import.undoThis': { pro: 'Undo this import', simple: 'Undo' },
  'import.recent': { pro: 'Recent imports', simple: 'Brought in lately' },
  'import.undo': same('Undo'),
  'import.nSongs': same('{n} songs'),
  // ---- settings
  'settings.title': { pro: 'Projector and look', simple: 'Big screen and look' },
  'settings.which': { pro: 'Which screen is the projector?', simple: 'Which one is the big screen?' },
  'settings.screenN': same('Screen {n}'),
  'settings.isProjector': { pro: 'Projector', simple: 'Big screen' },
  'settings.isOperator': { pro: 'Operator (you)', simple: 'This computer (you)' },
  'settings.notUsed': same('Not used'),
  'settings.oneScreen': {
    pro: 'Only one screen is connected. Plug in the projector and Zamar will put the slides on it.',
    simple: 'Only this computer screen is connected. Plug in the big screen and Zamar will put the slides on it.'
  },
  'settings.remembers': {
    pro: 'Zamar remembers this screen. If the cable is unplugged or the projector sleeps, Zamar puts the slides back on it as soon as it returns.',
    simple: 'Zamar remembers your choice. If the cable comes out, the slides come back by themselves when it is plugged in again.'
  },
  'settings.showWindow': { pro: 'Show the projector window', simple: 'Turn the big screen on' },
  'settings.text': { pro: 'Text', simple: 'Words' },
  'settings.font': { pro: 'Font', simple: 'Letter style' },
  'settings.size': { pro: 'Largest size: {n}', simple: 'How big: {n}' },
  'settings.shrinks': {
    pro: 'Text shrinks on its own when a slide has more words, so nothing is ever cut off.',
    simple: 'Words get smaller by themselves when a slide has more of them, so nothing is ever cut off.'
  },
  'settings.color': { pro: 'Text colour', simple: 'Word colour' },
  'settings.otherColor': same('Other colour'),
  'settings.shadow': { pro: 'Shadow behind text', simple: 'Shadow behind words' },
  'settings.background': same('Background'),
  'settings.pickPicture': same('Choose picture…'),
  'settings.removePicture': same('Remove picture'),
  'settings.songs': same('Songs'),
  'settings.centred': same('Centred'),
  'settings.left': same('Left'),
  'settings.bibleVerses': same('Bible verses'),
  'settings.verseNumbers': same('Show verse numbers'),
  'settings.perSlide': same('Most words per slide (longer passages go across several slides): about {n} words'),
  'settings.library': same('Library'),
  'settings.libraryHint': same('Songs, Bibles, pictures and daily backups are kept in'),
  'settings.openLibrary': same('Open library folder'),
  'settings.preview': { pro: 'Preview', simple: 'How it will look' },
  'settings.previewHint': {
    pro: 'The preview, the operator screen and the projector all use the same drawing, so what you see here is what the room sees.',
    simple: 'What you see here is exactly what the room sees.'
  },
  'settings.moreInPro': same('Switch to Pro at the top of the main window for more choices.'),
  'settings.pickBackgroundTitle': same('Choose a background picture'),
  'settings.pictures': same('Pictures'),
  // ---- logo
  'logo.title': same('Church logo'),
  'logo.choose': same('Choose logo picture…'),
  'logo.change': same('Change logo picture…'),
  'logo.remove': same('Remove logo'),
  'logo.hint': { pro: 'PNG, JPG, WebP or SVG. A transparent PNG works best.', simple: 'A picture with a see-through background looks best.' },
  'logo.show': same('Show the logo on slides'),
  'logo.where': same('Where'),
  'logo.pos.tl': same('Top left'),
  'logo.pos.tc': same('Top middle'),
  'logo.pos.tr': same('Top right'),
  'logo.pos.bl': same('Bottom left'),
  'logo.pos.bc': same('Bottom middle'),
  'logo.pos.br': same('Bottom right'),
  'logo.size': same('Size'),
  'logo.size.s': same('Small'),
  'logo.size.m': same('Medium'),
  'logo.size.l': same('Large'),
  'logo.opacity': { pro: 'Opacity: {n}%', simple: 'How strong: {n}%' },
  'logo.showOn': same('Show it on'),
  'logo.onSongs': same('Songs'),
  'logo.onBible': same('Bible verses'),
  'logo.onClear': { pro: 'Cleared and empty screens', simple: 'When the words are hidden' },
  'logo.onPictures': { pro: 'Full-screen pictures and PowerPoint slides', simple: 'Pictures and PowerPoint slides' },
  'logo.screenHint': {
    pro: 'The Logo button (key L) fills the projector with the logo alone, for before and after the service.',
    simple: 'The “Show logo” button (key L) fills the big screen with your logo alone, for before and after church.'
  },
  'logo.needFirst': { pro: 'Add a logo first, in Settings.', simple: 'Add your church logo first.' },
  'logo.pickTitle': same('Choose your church logo'),
  'logo.onVideos': same('Videos'),
  // ---- pictures, videos and sound
  'tab.media': { pro: 'Media', simple: 'Pictures' },
  'media.search': { pro: 'Search media', simple: 'Find a picture you have' },
  'media.searchExample': same('e.g. sunrise'),
  'media.find': { pro: 'Find a picture…', simple: 'Find a picture' },
  'media.findHint': { pro: 'Free libraries, Google Images or AI', simple: 'Search the internet, or make one with AI' },
  'media.add': { pro: '+ Add files from this computer…', simple: '+ Add from this computer' },
  'media.empty': {
    pro: 'No media yet. Find a picture, or add pictures, videos and audio files from this computer.',
    simple: 'No pictures yet. Find one, or add one from this computer.'
  },
  'media.none': same('Nothing matches.'),
  'media.kind.image': same('Picture'),
  'media.kind.video': same('Video'),
  'media.kind.audio': { pro: 'Audio', simple: 'Sound' },
  'media.pickTitle': { pro: 'Add pictures, videos or audio', simple: 'Add pictures, videos or sound' },
  'media.pickFilter': { pro: 'Media files', simple: 'Pictures, videos and sound' },
  'media.videos': same('Videos'),
  'media.sounds': { pro: 'Audio', simple: 'Sounds' },
  'media.free': { pro: '✓ Free to use · {licence}', simple: '✓ Free to use' },
  'media.webWarn': {
    pro: 'From a website: check you have permission to project it.',
    simple: 'From a website. Someone may own it, so check you are allowed to use it.'
  },
  'media.darken': { pro: 'Darken: {n}%', simple: 'Darker: {n}%' },
  'media.loop': { pro: 'Loop', simple: 'Play again and again' },
  'media.playSound': { pro: 'Play audio', simple: 'Play its sound' },
  'media.showCredit': { pro: 'Show credit on the slide', simple: 'Show who made it, in small letters' },
  'media.crop': { pro: 'Crop to screen…', simple: 'Fit to screen shape…' },
  'media.useBackground': { pro: 'Use as background', simple: 'Use behind songs and verses' },
  'media.backgroundSet': { pro: 'Background for songs and verses set', simple: 'Now behind every song and verse' },
  'media.remove': { pro: 'Remove from media', simple: 'Take out of pictures' },
  'media.removeYes': { pro: 'Yes, remove it', simple: 'Yes, take it out' },
  'media.soundNote': {
    pro: 'Audio plays from the projector window while the background stays on screen.',
    simple: 'The sound plays while the big screen keeps its background.'
  },
  'service.media': { pro: 'Media', simple: 'Picture' },
  'livepanel.pause': same('❚❚ Pause'),
  'livepanel.play': same('▶ Play'),
  'livepanel.restart': { pro: '⟲ Restart', simple: '⟲ Start again' },
  // ---- picture finder
  'finder.title': same('Find a picture'),
  'finder.tabFree': same('Free pictures'),
  'finder.tabWeb': { pro: 'Web (Google Images)', simple: 'Search Google' },
  'finder.tabAi': same('Make with AI'),
  'finder.search': { pro: 'Search free-to-use libraries', simple: 'What picture do you want?' },
  'finder.searchExample': same('e.g. sunrise over the sea'),
  'finder.suggest': { pro: 'From the current slide:', simple: 'Ideas from the words on screen:' },
  'finder.source': { pro: 'Source', simple: 'Search in' },
  'finder.go': same('Search'),
  'finder.searching': same('Searching…'),
  'finder.noResults': same('Nothing found. Try other words.'),
  'finder.more': same('Show more'),
  'finder.use': same('Use this picture'),
  'finder.saving': same('Saving…'),
  'finder.offline': {
    pro: 'No internet connection. Finding pictures needs the internet; everything else in Zamar works offline.',
    simple: 'No internet. Finding pictures needs the internet. The rest of Zamar works without it.'
  },
  'finder.badKey': { pro: 'The service refused the key. Check that it was pasted in full.', simple: 'That key did not work. Check that it was pasted in full.' },
  'finder.tooMany': {
    pro: 'The service limit was reached. Try again later or use another service.',
    simple: 'Too many pictures for now. Try again later, or pick another service.'
  },
  'finder.failed': { pro: 'The service did not answer. Try again or use another one.', simple: 'That did not work. Try again, or pick another service.' },
  'finder.needKey': { pro: '{service} needs a free key (one-time setup).', simple: '{service} needs a free key. You only do this once.' },
  'finder.keyStep1': { pro: '1. Create a free key at {service}.', simple: '1. Press “Get a free key” and sign up at {service}.' },
  'finder.getKey': same('Get a free key'),
  'finder.keyStep2': { pro: '2. Paste it here and save.', simple: '2. Copy the key, paste it here, then press Save.' },
  'finder.keyPaste': same('Paste the key here'),
  'finder.saveKey': same('Save'),
  'finder.keySaved': same('Saved'),
  'finder.cfAccount': same('Account ID'),
  'finder.cfToken': { pro: 'API token', simple: 'Key' },
  'finder.by': same('by {name}'),
  'finder.noKeyNeeded': same('no key needed'),
  'finder.webIntro': {
    pro: 'Opens a browser window on Google Images. Click a picture so it shows large, then press “Use this picture”, or right-click any picture.',
    simple: 'This opens Google Images in its own window. Click a picture so it shows big, then press “Use this picture”.'
  },
  'finder.webSearch': { pro: 'Search Google Images for', simple: 'What to look for' },
  'finder.webOpen': same('Open Google Images'),
  'finder.webWarn': {
    pro: 'Most pictures on the web belong to someone. Use only ones you have permission for; the free pictures tab is safer.',
    simple: 'Most web pictures belong to someone. Only use ones you are allowed to. The free pictures tab is safer.'
  },
  'finder.webOpened': {
    pro: 'The browser window is open. Pictures you choose there appear in Media.',
    simple: 'Google is open in another window. Pictures you choose there appear under Pictures.'
  },
  'finder.aiDescribe': { pro: 'Describe the picture', simple: 'Describe the picture you want' },
  'finder.aiExample': same('e.g. sunrise over a calm lake, soft colours'),
  'finder.aiStyle': { pro: 'Style', simple: 'Kind of picture' },
  'finder.style.photo': same('Photo'),
  'finder.style.painting': same('Painting'),
  'finder.style.watercolour': same('Watercolour'),
  'finder.style.simple': same('Simple drawing'),
  'finder.style.none': { pro: 'No style', simple: 'Just my words' },
  'finder.aiService': { pro: 'Service', simple: 'Made by' },
  'finder.aiMake': same('Make 4 pictures'),
  'finder.aiMaking': same('Making pictures… this takes 10 to 30 seconds'),
  'finder.aiNote': {
    pro: 'Zamar asks for pictures without any words in them, so slide text stays clear.',
    simple: 'The pictures come without words, so your song words stay easy to read.'
  },
  'finder.keysTitle': { pro: 'Picture service keys', simple: 'Keys for finding pictures' },
  'finder.keysHint': {
    pro: 'Openverse and Wikimedia Commons need no key. Pexels, Pixabay and the AI services each need a free key.',
    simple: 'Some picture services need a free key. Paste each one once.'
  },
  // ---- crop
  'crop.title': { pro: 'Crop to screen shape', simple: 'Fit to screen shape' },
  'crop.hint': { pro: 'Drag to move the frame. Use the slider to zoom in.', simple: 'Drag the box to choose the part to show. Use the slider to zoom in.' },
  'crop.zoom': same('Zoom'),
  'crop.save': { pro: 'Save crop', simple: 'Save' },
  'crop.cannot': { pro: 'This picture type cannot be cropped. Try a JPG or PNG.', simple: 'This kind of picture cannot be cut. Try a JPG or PNG file.' },
  // ---- background
  'settings.darken': { pro: 'Darken background: {n}%', simple: 'Make the background darker: {n}%' },
  'settings.videoBackground': { pro: 'Video background', simple: 'Moving background' },
  'settings.removeVideo': same('Remove video'),
  'settings.backgroundTip': {
    pro: 'Tip: any picture or video in Media can be used as the background.',
    simple: 'Tip: pick any picture or video under Pictures and press “Use behind songs and verses”.'
  },
  // ---- built-in web browser
  'web.windowTitle': { pro: 'Zamar: find a picture on the web', simple: 'Zamar: find a picture' },
  'web.back': same('Back'),
  'web.forward': same('Forward'),
  'web.reload': { pro: 'Reload', simple: 'Load again' },
  'web.address': { pro: 'Web address or search', simple: 'Type what to look for' },
  'web.useButton': same('Use this picture'),
  'web.useHint': { pro: 'Saves the largest picture on show into Zamar', simple: 'Saves the big picture you clicked' },
  'web.useThis': same('Use this picture in Zamar'),
  'web.how': {
    pro: 'Click a picture so it shows large, then press “Use this picture”. Or right-click any picture.',
    simple: 'Click a picture so it shows big, then press “Use this picture”.'
  },
  'web.owned': {
    pro: 'Most web pictures belong to someone: use only ones you have permission for.',
    simple: 'Most web pictures belong to someone. Only use ones you are allowed to.'
  },
  'web.noPicture': { pro: 'No picture found on screen. Click one first.', simple: 'Click a picture first, so it shows big.' },
  'web.saving': same('Saving…'),
  'web.saved': { pro: 'Saved “{name}” to Media', simple: 'Saved “{name}” to your pictures' },
  'web.notPicture': same('That is not a picture Zamar can use.'),
  'web.tooBig': { pro: 'That file is too large (over 60 MB).', simple: 'That file is too big.' },
  'web.pictureName': same('Picture from the web'),
  ...V1_WORDS,
  ...V1B_IMPORT_WORDS,
  ...V1B_EDITOR_WORDS,
  ...V1B_SYSTEM_WORDS,
  ...V1B_EFFECTS_WORDS,
  ...V1B_SAFETY_WORDS,
  ...SAFETY_WORDS,
  ...V2_WORDS,
  // ---- version 1 live-operation leftovers (src/shared/words-v1a.ts)
  ...V1A_WORDS,
  // ---- version 2 songs: two languages, chords and key, song history (src/shared/words-songs2.ts)
  ...SONGS2_WORDS
} satisfies Record<string, Word>

export type WordKey = keyof typeof WORDS

/** Words of the chosen language, where a translation exists (see languages.ts). English when null. */
let translated: Record<string, Partial<Word>> | null = null

const translationListeners = new Set<() => void>()

export function setTranslation(words: Record<string, Partial<Word>> | null): void {
  translated = words
  for (const fn of translationListeners) fn()
}

/** Run fn whenever the language changes (e.g. to rebuild the menu bar). Returns a function that stops it. */
export function onTranslationChange(fn: () => void): () => void {
  translationListeners.add(fn)
  return () => translationListeners.delete(fn)
}

/** The text for a key in the given mode, with {name} holes filled in. */
export function word(mode: UiMode, key: WordKey, vars?: Record<string, string | number>): string {
  const text = translated?.[key]?.[mode] ?? WORDS[key][mode]
  return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : text
}

export type Translate = (key: WordKey, vars?: Record<string, string | number>) => string
