// The help pages, in Pro and Simple words. Each page is a title and a body;
// a new line in the body starts a new paragraph. src/shared/help.ts lists the pages.

import type { Word } from './words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const HELP_WORDS = {
  'help.button': same('Help'),
  'help.title': same('Help'),
  'help.search': { pro: 'Search help', simple: 'What do you need help with?' },
  'help.searchExample': same('e.g. logo, phone, blank'),
  'help.none': { pro: 'No help page matches. Try one word, such as “logo”.', simple: 'Nothing found. Try one word, like “logo”.' },
  'help.all': { pro: 'All topics', simple: 'All help pages' },
  'help.proNote': { pro: 'Pro feature', simple: 'This is a Pro feature. Switch to Pro at the top to use it.' },
  'help.key': same('Press F1 any time to open Help.'),

  'help.start.title': { pro: 'Getting started', simple: 'Start here' },
  'help.start.body': {
    pro: 'Zamar shows songs, Bible passages, pictures and videos on a projector or TV while you work on the laptop screen.\nPlug in the projector and set Windows or macOS to “Extend” the display. Zamar finds the second screen and uses it.\nPick a song or passage on the left. Its slides appear in the middle. Click a slide to send it live.\nPress Space or the right arrow for the next slide. Everything is saved automatically.',
    simple: 'Zamar puts songs, Bible verses and pictures on the big screen. You work on the laptop.\nPlug in the big screen. Zamar finds it by itself.\nPick a song or verse on the left. Its slides show in the middle. Click a slide to show it.\nPress Space or the right arrow key for the next slide. Everything saves by itself.'
  },
  'help.songs.title': { pro: 'Find and show a song', simple: 'Find a song and show it' },
  'help.songs.body': {
    pro: 'Open the Songs tab and type part of the title or any line; press Ctrl+F to jump to the search box.\nClick a song to load its slides, then click a slide to go live.\nUse “Edit song” to change lyrics, the arrangement and lines per slide. Past versions are kept under “Earlier versions”.\n“+ New song or paste lyrics” adds a song. Put section names such as [Verse 1] or [Chorus] on their own line.',
    simple: 'Click Songs, then type any words from the song. The title or any line will do.\nClick the song. Then click a slide to show it on the big screen.\nTo fix a word, press “Change words”.\nTo add a song, press “+ Add a song” and type or paste the words.'
  },
  'help.bible.title': { pro: 'Show a Bible passage', simple: 'Show Bible verses' },
  'help.bible.body': {
    pro: 'Open the Bible tab (Ctrl+B) and type a reference: “John 3:16”, “jn 3 16-18” and “jn316” all work. Any other words search the whole Bible.\nLong passages are split across slides automatically; Settings controls how much text fits on one slide. A parallel translation can be shown under the first.\nKJV and WEB are built in. Import other translations your church has the rights to use under Import.',
    simple: 'Click Bible and type a verse, like John 3:16. Short forms such as “jn 3 16” also work.\nYou can also type any words to find a verse.\nClick the verse, then click a slide to show it. Long passages are split into several slides for you.\nYou can also show a second Bible under the first.'
  },
  'help.list.title': { pro: 'Plan a service', simple: "Today's list" },
  'help.list.body': {
    pro: 'The service order on the right holds the items for one service in running order.\nSelect a song, passage or media item and press “+ Add to service”. Use the arrows to reorder and × to remove.\nThe Service menu in the header switches between services or starts a new one. Services are kept, so last week’s order is still there.',
    simple: "Today's list is on the right. It keeps your songs and verses in order for the day.\nPick a song or verse, then press “+ Add to today's list”.\nUse the small arrows to move things up or down.\nOn the day, click each one in turn."
  },
  'help.screen.title': { pro: 'Clear text, Black and Logo', simple: 'Hide words, Blank screen and Show logo' },
  'help.screen.body': {
    pro: 'Clear text (C) removes the words but keeps the background. Black (B) blacks out the projector. Logo (L) shows the church logo full screen.\nPress the same button or key again to return. Showing any slide also turns Black and Logo off.\nEsc clears the text at once.',
    simple: 'These three buttons are at the top of the window.\n“Hide words” takes the words away but keeps the background. Use it between songs.\n“Blank screen” shows nothing at all.\n“Show logo” fills the big screen with your church logo.\nPress the same button again to go back.'
  },
  'help.bigscreen.title': { pro: 'Set up the projector', simple: 'Set up the big screen' },
  'help.bigscreen.body': {
    pro: 'Open Settings and choose which display is the projector. Zamar remembers it and moves the output there whenever that display is connected.\nIf the header says “Only one screen found”, set the computer to Extend (Windows: Win+P; Mac: System Settings, Displays, turn mirroring off).\nIf the projector is unplugged during a service, Zamar keeps running and returns to it when it is plugged back in.',
    simple: 'Press Settings at the top. Click the picture of the screen that everyone will see.\nIf Zamar says the big screen is not plugged in, check the cable.\nOn Windows, hold the Windows key and press P, then choose Extend.\nOn a Mac, open System Settings, then Displays, and turn mirroring off.'
  },
  'help.pictures.title': { pro: 'Media: pictures, videos and sound', simple: 'Pictures, videos and sound' },
  'help.pictures.body': {
    pro: 'The Media tab holds pictures, videos and audio. “+ Add files from this computer…” copies files into the library, so they still work if the original is moved.\nSelect an item to dim it, loop a video, mute it or crop a picture to the screen shape. “Use as background” puts it behind every song and passage.\nWhile a video or sound is live, use Pause and Restart beside it.',
    simple: 'Click the Pictures tab. Press “+ Add from this computer” to add a picture, video or sound.\nClick one, then click its slide to show it.\nPress “Use behind songs and verses” to make it the background.\nYou can make a picture darker, so words on top are easy to read.'
  },
  'help.finder.title': { pro: 'Find pictures online or make them with AI', simple: 'Find a picture on the internet' },
  'help.finder.body': {
    pro: '“Find a picture…” has three tabs. Free pictures searches Openverse and Wikimedia Commons, plus Pexels, Pixabay and Unsplash once you paste a free key in Settings. Web opens a built-in browser on Google Images with a “Use this picture” button. Make with AI needs a free Pollinations or Cloudflare key.\nPictures are saved into the library and work offline afterwards. A green tick marks pictures that are free to use; most pictures from general websites belong to someone.\nThis is the only part of Zamar that needs the internet.',
    simple: 'In the Pictures tab, press “Find a picture”. This needs the internet.\n“Free pictures” finds pictures any church may use.\n“Search Google” opens Google. Click a picture so it shows big, then press “Use this picture”.\n“Make with AI” draws a new picture from your description. It needs a free key, set up once.\nMost pictures on the web belong to someone. Only use ones you are allowed to.'
  },
  'help.bringin.title': { pro: 'Import songs and Bibles', simple: 'Bring in songs and Bibles' },
  'help.bringin.body': {
    pro: 'Import reads song files from other programs (OpenLyrics, OpenSong, ChordPro, SongSelect text, plain text and more) and Bible files in OSIS, Zefania or USFM.\nA songbook saved from the Kinnor phone app (one .cho file) comes in whole: every song keeps its number, so typing “108” or “SDA 108” in the song search finds it, and the name of the book becomes a tag.\nYou see a preview first, with duplicates marked. Every import can be undone from the same screen.\nYour church is responsible for holding the licences for the songs and translations it imports.',
    simple: 'Press “Bring in” on the left. Choose song files or a Bible file from your computer.\nZamar shows what it found before it adds anything. Songs you already have are marked.\nA songbook from the Kinnor phone app comes in whole. Type the number of a song, like “108”, to find it.\nIf it goes wrong, press Undo on the same screen.\nYour church must have permission to use the songs and Bibles it adds.'
  },
  'help.pptx.title': { pro: 'PowerPoint, Keynote and PDF files', simple: 'Use a PowerPoint file' },
  'help.pptx.body': {
    pro: 'Drop a .pptx, Keynote or PDF file on the Zamar window, or choose it under Import.\n“Use the words” reads the text and makes a song with parts, or a presentation of words in your church theme. “Show the slides as they are” turns every slide into a picture, so it looks exactly as designed.\nPictures are made by PowerPoint, Keynote or LibreOffice when one is installed; otherwise Zamar draws the slides itself, which is simpler for 3D and SmartArt. Once imported, everything works offline. PowerPoint’s own click animations are not copied.',
    simple: 'Drag the PowerPoint file onto the Zamar window and let go.\nZamar asks how to use it. “Use the words” shows the words in your own look. “Show the slides as they are” shows each slide as a picture.\nYou can choose both. After that, the slides work with no internet.\nPDF files work the same way.'
  },
  'help.effects.title': { pro: 'Transitions and word effects', simple: 'How slides change' },
  'help.effects.body': {
    pro: 'Settings, Transitions sets how one slide gives way to the next: Fade, Push, Wipe, Cube, Dissolve and many more, each with direction and speed. Text and background change separately, so a motion background keeps playing while the words change.\nWord effects bring text in all at once, line by line, word by word or letter by letter, and lines can wait for Next, which suits sermon points. Smart move glides a line that is on both slides to its new place.\nIf the computer cannot keep up, Zamar falls back to a plain fade by itself.',
    simple: 'Press Settings and find “How slides change”. Pick No effect, Fade or Slide.\nFade is the gentle choice for songs.\nPro has many more, and effects that bring words in line by line.\nIf the computer is too slow for an effect, Zamar uses a plain fade by itself.'
  },
  'help.outputs.title': { pro: 'Stage display and livestream output', simple: "Singers' screen and words for the livestream" },
  'help.outputs.body': {
    pro: 'Stage display: a third screen facing the platform shows the current words, the next slide and the clock. Choose its display in Settings.\nLivestream: Zamar serves only the words over a transparent background, as a lower third or centred. In OBS, add a Browser source with the link shown in Settings. A plain green, blue or black window is available for capture cards and keyers.\nThe church logo is left off the livestream unless you turn it on.',
    simple: "The singers' screen is a third screen that faces the front. It shows the words now, the words coming next and the time.\nFor a livestream, Zamar can send only the words to your streaming program.\nBoth are set up in Settings, in Pro."
  },
  'help.sunday.title': { pro: 'Sunday lock and pre-service check', simple: 'Keep Sunday safe' },
  'help.sunday.body': {
    pro: 'Sunday lock blocks editing and deleting of songs, Bibles, media, themes and settings during the service, with an optional PIN. Going live, searching, adding to the service and fixing a typo on screen still work.\nPre-service check tests the projector, every item in the service, missing media, the battery and today’s backup, and offers a fix beside each problem. Run it before people arrive.\nIf Zamar or the computer crashes, it reopens on the slide that was showing.',
    simple: 'Find the “Keep Sunday safe” buttons in the main window.\n“Lock for Sunday” stops anyone changing or deleting things by accident. Showing slides still works. Click it again to unlock.\n“Check before the service” looks at the big screen, your list, the battery and the safety copy. It tells you what to fix.\nPress it before people arrive.'
  },
  'help.countdown.title': { pro: 'Countdown, timer and message', simple: 'Countdown and messages' },
  'help.countdown.body': {
    pro: 'Countdown shows the time left until the service starts on the projector. The talk timer appears on the stage display for the speaker. The message banner puts a short strip over any slide, for example “Car AB 123 is blocking the gate”.\nAll three sit on top of whatever is live and do not change the slide underneath.',
    simple: 'Press “Countdown and messages”.\nA countdown shows how long until the service starts.\nA message puts a short line on the big screen, like “Car AB 123 is blocking the gate”.\nThe slide underneath stays as it is. Take the message off when it is no longer needed.'
  },
  'help.fixword.title': { pro: 'Fix a typo on screen', simple: 'Fix a wrong word on the big screen' },
  'help.fixword.body': {
    pro: 'Press “Fix a typo on screen” while the slide is live, correct the text and confirm. The projector updates at once and the song itself is saved with the correction, so it is right next week too.\nThis works even while Sunday lock is on. For bigger changes use “Edit song” after the service.',
    simple: 'See a wrong word on the big screen? Press “Fix a word on screen”.\nType the right word and press “Fix it now”. The big screen changes at once.\nThe song is fixed too, so it is right next time.'
  },
  'help.servicefile.title': { pro: 'Service files and missing media', simple: 'Take your list to another computer' },
  'help.servicefile.body': {
    pro: '“Export service file” saves a whole service as one .zamar file with its songs, pictures and videos. “Open service file” on another computer brings all of it in, and can also bring the theme.\nIf a picture or video has gone missing, Zamar shows “Missing media”. Point it at a folder and it finds the files again by their content, or choose a replacement.',
    simple: '“Save the list to a file” puts the whole list in one file, with its songs, pictures and videos.\nCopy that file to a USB stick. On the other computer, press “Open a list file”.\nIf Zamar says a picture or video is lost, press “Look in a folder…”. Zamar finds it again.'
  },
  'help.look.title': { pro: 'Theme: fonts, colours and background', simple: 'Change how slides look' },
  'help.look.body': {
    pro: 'Settings controls the font, maximum text size, colour, shadow, alignment and background of every slide. The previews on the right update as you change things.\nText always shrinks to fit, so a long verse never runs off the screen.\nUse a picture or looping video from Media as the background. The contrast guard darkens it automatically when text is hard to read, and the safe bottom margin keeps text clear of heads in the room.',
    simple: 'Press Settings at the top. Choose the letter style, the size and the colours.\nThe small pictures on the right show how slides will look.\nWords always shrink to fit, so nothing is cut off.\nZamar makes a background darker by itself when words are hard to read.\nFor a picture behind the words, see “Pictures, videos and sound”.'
  },
  'help.logo.title': same('Church logo'),
  'help.logo.body': {
    pro: 'Add the logo once in Settings (PNG, JPG, WebP or SVG; a transparent PNG looks best). Choose a corner, size and opacity, and which kinds of slide carry it.\nThe Logo button (L) shows it alone, full screen, for before and after the service.',
    simple: 'Press Settings, then “Choose logo picture…”. A logo with a see-through background looks best.\nPick a corner and a size. The logo then shows on every slide.\n“Show logo” at the top fills the big screen with the logo alone.'
  },
  'help.phone.title': { pro: 'Phone remote', simple: 'Change slides from a phone' },
  'help.phone.body': {
    pro: 'In Settings, turn on “Allow phones to connect”. Scan the QR code with a phone on the same network, or open the address shown and enter the PIN. There is no app to install and no internet is needed.\nThe phone shows the live slide and the next one, with Next, Back, Clear text, Black and Logo. It can also show any item in the service and search songs and the Bible.\nGuest Wi-Fi networks usually stop phones from reaching computers, so use the main network. If the wrong person has the PIN, press “New PIN and code”.',
    simple: 'A phone can change the slides, so the leader does not need to wave at you.\nThe phone must use the same Wi-Fi as this computer. It needs no internet and nothing to install.\nSwitch to Pro, open Settings, and tick “Allow phones to connect”. Then switch back to Simple if you like.\nPoint the phone camera at the square, and tap the link that shows.\nThe phone shows Next and Back, plus Hide words and Blank screen.'
  },
  'help.keys.title': same('Keyboard shortcuts'),
  'help.keys.body': {
    pro: 'Space, →, ↓ or Page Down: next slide. ←, ↑ or Page Up: previous slide. Most presenter clickers send these keys.\n1 to 9: jump to that slide.\nB or full stop: Black. C: Clear text. Esc: clear text at once. L: Logo. G: Clear background.\nCtrl+F (Cmd+F on a Mac): find a song. Ctrl+B: Bible. F1: Help.\nShortcuts are ignored while you type in a box; press Esc to leave the box.\nTo change a key, open Settings → Keyboard shortcuts, click the key and press the new one. “Reset to standard keys” undoes all changes.',
    simple: 'Space or the right arrow: next slide. Left arrow: back one slide.\nA clicker for presentations works too.\nNumber keys 1 to 9: jump to that slide.\nB: blank screen. C: hide words. L: show logo. G: hide picture.\nF1: open Help.\nThese keys do nothing while you type in a box. Press Esc first.\nSettings shows the keys in use. Keys can be changed in Pro.'
  },
  'help.safe.title': { pro: 'Library folder and backups', simple: 'Where your songs are kept' },
  'help.safe.body': {
    pro: 'Everything lives in one library folder (Documents/Zamar by default): the database, imported Bibles, media and backups. Settings shows the path and opens it.\nZamar backs up the database every day and keeps 14 days plus 8 Sundays in the backups folder. It also takes a backup before any update changes the database.\nTo move the library (e.g. to a bigger drive), use Settings → “Move library to another folder”: Zamar copies and checks every file, then restarts there. The old folder stays until you remove it.\nSettings → “Restore a backup” lists the backups with their dates and song counts. Zamar backs up the current state first, then restarts with the chosen backup.\nTo move to another computer, copy the whole folder.',
    simple: 'Zamar keeps everything in one folder called Zamar, inside Documents.\nIt makes a safety copy every day by itself.\nTo go back to an earlier copy, open Settings and press “Go back to an earlier copy”.\nTo keep your songs in a different folder, open Settings and press “Move my songs and settings to another folder”.\nTo move to a new computer, copy that whole folder across.'
  },
  'help.modes.title': same('Simple and Pro'),
  'help.modes.body': {
    pro: 'The switch in the header changes between Simple and Pro at any time. Nothing is lost: Simple only hides advanced controls and uses plainer words.\nUse Simple for new volunteers and Pro when preparing.',
    simple: 'The switch at the top changes how much Zamar shows.\nSimple shows the everyday buttons in plain words.\nPro shows everything. You can switch any time, and nothing is lost.'
  },
  'help.access.title': { pro: 'Light, dark and high-contrast looks, and languages', simple: 'Easier to see, and other languages' },
  'help.access.body': {
    pro: 'In Settings, under Operator window, choose Light, Dark or “Same as this computer”, which follows the light or dark setting of Windows or macOS.\nSettings also has a High contrast look for the Zamar window: pure black and white with strong outlines, for bright rooms or low vision. It does not change the slides.\nView, Zoom In makes everything in the window larger.\nZamar can be translated: in Settings, save the blank language file, translate the words in it, and add it back. Words not yet translated stay in English.',
    simple: 'In Settings, under “This window”, you can choose Light, Dark or “Same as this computer”.\nYou can also choose “Strong colours”. The Zamar window then uses black, white and bold lines.\nIt changes only this window, not the big screen.\nTo make everything larger, open the View menu and choose Zoom In.\nZamar can also use other languages, if someone has added a language file.'
  },
  'help.trouble.title': { pro: 'Troubleshooting', simple: 'If something goes wrong' },
  'help.trouble.body': {
    pro: 'Nothing on the projector: check the header. “Only one screen found” means the computer is mirroring or the cable is out; “Projector is off” means it was turned off in Settings.\nZamar closed unexpectedly: start it again. It reopens on the slide that was showing.\nThe phone cannot connect: check both devices are on the same network, not guest Wi-Fi, and allow Zamar through the firewall when asked.\nA picture search fails: check the internet connection and the key in Settings.',
    simple: 'Nothing on the big screen? Look at the top of Zamar. It tells you if the big screen is not plugged in.\nZamar closed by accident? Open it again. It goes back to the same slide.\nThe phone will not connect? Check it uses the same Wi-Fi as this computer.\nA picture search does not work? Check the internet.'
  }
} satisfies Record<string, Word>
