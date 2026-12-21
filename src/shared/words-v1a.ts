// Words for the version 1 live-operation leftovers (src/shared/v1a.ts):
// typed and blank slides, drag to reorder, rehearse, tags, saved looks,
// clear background only, fix for today only, message to the singers only.
// words.ts folds them into WORDS, and tests/words.test.ts checks them.

import type { Word } from './words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const V1A_WORDS = {
  // ---- typed slides in the list
  'text.add': { pro: '+ Text slide', simple: '+ Type a slide' },
  'text.addHint': { pro: 'Announcement, welcome or any words you type', simple: 'For a notice, a welcome or any words' },
  'text.blank': same('+ Blank slide'),
  'text.blankHint': { pro: 'Background and logo only, no text', simple: 'Just the background, no words' },
  'text.blankName': { pro: 'Blank slide', simple: 'Blank slide' },
  'text.defaultName': { pro: 'Text slide', simple: 'Typed slide' },
  'text.slideLabel': same('Slide {n}'),
  'text.kind': { pro: 'Text', simple: 'Words' },
  'text.kindBlank': same('Blank'),
  'text.newTitle': { pro: 'New text slide', simple: 'Type a slide' },
  'text.editTitle': { pro: 'Edit text slide', simple: 'Change the words' },
  'text.name': { pro: 'Name in the service order (optional)', simple: 'Name in the list (you can leave this empty)' },
  'text.namePlaceholder': same('e.g. Welcome, Notices, Offering'),
  'text.slide': same('Slide {n}'),
  'text.placeholder': { pro: 'Type the words. Leave empty for a blank slide.', simple: 'Type the words here. Leave it empty for a blank slide.' },
  'text.addSlide': { pro: '+ Add another slide', simple: '+ One more slide' },
  'text.removeSlide': same('Remove slide {n}'),
  'text.save': same('Save'),
  'text.addToList': { pro: 'Add to service', simple: 'Add to the list' },
  'text.addAndShow': { pro: 'Add and go live', simple: 'Add and show now' },
  'text.saveAndShow': { pro: 'Save and go live', simple: 'Save and show now' },
  'text.edit': { pro: 'Edit text', simple: 'Change the words' },
  'text.tip': {
    pro: 'Tip: Shift+Enter starts a new line. Long text shrinks to fit the screen.',
    simple: 'Long words get smaller by themselves so they fit.'
  },

  // ---- drag to change the order
  'service.dragHint': { pro: 'Drag items to reorder', simple: 'Drag an item up or down to move it' },
  'service.dragAria': same('Move {title}'),

  // ---- rehearse
  'rehearse.button': { pro: 'Rehearse', simple: 'Practise' },
  'rehearse.hint': {
    pro: 'Click through slides without changing the projector',
    simple: 'Try slides here. The big screen stays as it is.'
  },
  'rehearse.banner': {
    pro: 'REHEARSING · the projector is not following. It still shows: {shown}',
    simple: 'PRACTISING · the big screen is not changing. It still shows: {shown}'
  },
  'rehearse.stop': { pro: 'Stop rehearsing', simple: 'Stop practising' },
  'rehearse.panelTitle': { pro: 'Rehearsal (not on the projector)', simple: 'Practice (not on the big screen)' },
  'rehearse.nothingShown': same('nothing'),

  // ---- clear only the background
  'nobg.button': { pro: 'Clear background', simple: 'Hide picture' },
  'nobg.hint': { pro: 'Remove the background picture or video, keep the text', simple: 'Keeps the words, hides the picture' },
  'nobg.cleared': { pro: ' · background cleared', simple: ' · picture hidden' },
  'foot.nobg': { pro: 'G clear background', simple: 'G hide picture' },

  // ---- songs by tag
  'tags.label': { pro: 'Tags:', simple: 'Groups:' },
  'tags.all': same('All'),
  'tags.searchHint': { pro: 'Type #tag to filter by tag, e.g. #christmas', simple: 'Type # and a group name to find only those songs, like #christmas' },
  'tags.none': { pro: 'No songs with these tags.', simple: 'No songs in that group.' },
  'tags.more': same('+{n} more'),
  'tags.less': same('Less'),

  // ---- saved looks
  'looks.title': { pro: 'Saved themes', simple: 'Saved looks' },
  'looks.intro': {
    pro: 'Save the current theme under a name, switch between themes, or give one service item its own theme.',
    simple: 'Keep a look under a name (like Christmas), and switch to it in one click.'
  },
  'looks.none': { pro: 'No saved themes yet.', simple: 'No saved looks yet.' },
  'looks.namePlaceholder': same('e.g. Christmas, Easter, Youth night'),
  'looks.save': { pro: 'Save current theme', simple: 'Save this look' },
  'looks.apply': { pro: 'Use', simple: 'Use it' },
  'looks.inUse': { pro: 'Current', simple: 'In use' },
  'looks.update': { pro: 'Update from current', simple: 'Replace with this look' },
  'looks.rename': same('Rename'),
  'looks.remove': same('Delete'),
  'looks.removeYes': same('Yes, delete'),
  'looks.full': { pro: 'Theme limit reached (40).', simple: 'You cannot keep more than 40 looks.' },
  'looks.forItem': { pro: 'Theme', simple: 'Look' },
  'looks.usual': { pro: 'Default theme', simple: 'The usual look' },
  'looks.forItemHint': { pro: 'Use a saved theme for this item only', simple: 'Use a different look for just this item' },
  'looks.missingHint': { pro: 'Save a theme in Settings first', simple: 'Save a look in Settings first' },
  'looks.header': { pro: 'Theme', simple: 'Look' },
  'looks.headerHint': { pro: 'Switch the theme for everything', simple: 'Change the look of every slide' },
  'looks.choose': { pro: 'Switch theme…', simple: 'Change look…' },

  // ---- outline and white logo
  'look.outline': { pro: 'Text outline', simple: 'Outline round the words' },
  'look.outlineNone': same('None'),
  'look.outlineThin': same('Thin'),
  'look.outlineMedium': same('Medium'),
  'look.outlineThick': same('Thick'),
  'look.outlineColor': { pro: 'Outline colour', simple: 'Outline colour' },
  'look.logoWhite': { pro: 'White logo (for dark backgrounds)', simple: 'Make the logo white (for dark pictures)' },

  // ---- fix a typo for today only
  'fix.today': { pro: 'Just for today', simple: 'Only for today' },
  'fix.todayHint': {
    pro: 'Changes the projector only until midnight. The song is not changed.',
    simple: 'Only today. The song itself stays the same.'
  },
  'fix.always': { pro: 'Save to song', simple: 'Fix the song for good' },
  'fix.fixedToday': { pro: 'Fixed for today only', simple: 'Changed for today only' },
  'fix.undoToday': { pro: 'Restore original', simple: 'Put the song’s words back' },

  // ---- message to the singers only
  'over.who': { pro: 'Show on', simple: 'Who sees it' },
  'over.whoAll': { pro: 'Projector and stage display', simple: 'Everyone' },
  'over.whoStage': { pro: 'Stage display only', simple: 'Only the singers’ screen' },
  'over.stageOnly': { pro: '(stage only)', simple: '(singers only)' },

  // ---- help pages (listed in src/shared/help.ts)
  'help.typed.title': { pro: 'Text slides, announcements and blank slides', simple: 'Type a notice, or add a blank slide' },
  'help.typed.body': {
    pro: 'Under the service order, “+ Text slide” opens a box per slide: type a welcome, notices or the offering note, add more slides, and add it to the service or go live at once. “+ Blank slide” adds a slide with just the background and logo, handy between items.\nBoth go in after the item you picked. Click one in the order and use “Edit text” to change it, even during the service and while Sunday lock is on. They travel inside the .zamar service file.',
    simple: 'Under today’s list, press “+ Type a slide”. Type the words, one box for each slide. Press “Add to the list”, or “Add and show now”.\n“+ Blank slide” adds a slide with just the background. Use it between songs.\nTo change the words later, click it in the list and press “Change the words”.'
  },
  'help.rehearse.title': { pro: 'Rehearse mode', simple: 'Practise without changing the big screen' },
  'help.rehearse.body': {
    pro: 'Press Rehearse (top right) to click through the service without the projector, stage display, livestream caption or phones following. The projector keeps what it had, for example the countdown or the logo. An amber bar shows what it still shows.\nPress “Stop rehearsing” and Zamar comes back to what the room sees. Useful at home on one screen, and before the service while the countdown runs.',
    simple: 'Press Practise at the top right. Now you can click through songs and slides, and the big screen does not change.\nAn amber bar shows what the big screen still shows.\nPress “Stop practising” when you are done. Zamar goes back to what people can see.'
  },
  'help.tags.title': { pro: 'Find songs by tag', simple: 'Find songs by group' },
  'help.tags.body': {
    pro: 'Give songs tags in the song editor, for example “christmas, communion, hymn”. The most used tags show under the song search: click one to see only those songs, click more to narrow it down.\nYou can also type #christmas or tag:hymn in the search, with other words after it: “#christmas joy”. Typing a tag name without # finds tagged songs too.',
    simple: 'Songs can belong to groups, like christmas or communion. Under the song search, click a group to see only those songs.\nYou can also type # and the group name in the search, like #christmas.\nGroups are set when you change a song (Pro shows the box).'
  },
  'help.looks.title': { pro: 'Saved themes, outlines and a white logo', simple: 'Saved looks' },
  'help.looks.body': {
    pro: 'In Settings, set up the font, colours and background, then “Save current theme” under a name such as Christmas or Youth. Switch themes in one click from Settings or the theme menu at the top.\nTo give one service item its own theme, pick it in the service order and choose a theme beside its title; the item shows ◐ in the order.\nText outline draws a line round the letters so they read on busy pictures. White logo turns any logo white for dark backgrounds.',
    simple: 'In Settings, choose the colours and background you like. Then type a name, like Christmas, and press “Save this look”.\nLater, choose it from the menu at the top to change every slide at once.\nYou can also give one item in today’s list its own look. Click it in the list, then choose a look beside its name.'
  },
  'help.hidepicture.title': { pro: 'Clear only the background', simple: 'Hide the picture, keep the words' },
  'help.hidepicture.body': {
    pro: 'Clear background (key G) removes the background picture or video, or a full-screen picture or video item, and keeps the text on the theme’s plain colour. Sound keeps playing. Press it again to bring the background back; showing a new picture or video also brings it back.\nMessages can go to the stage display only: in Countdown and message, choose “Stage display only”, e.g. “Two more choruses”.\nFix a typo on screen can now save to the song or change it just for today.',
    simple: 'Press “Hide picture” (or the G key) to hide a moving or busy picture. The words stay.\nPress it again to bring the picture back.\nA message can go to the singers’ screen only. Choose “Only the singers’ screen” when you write it.'
  }
} satisfies Record<string, Word>

export type V1aWordKey = keyof typeof V1A_WORDS
