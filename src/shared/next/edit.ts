// Piece B, "Editing and looks": undo and redo for the service list, find and replace in the song editor, an effect for one song or slide, an accent colour in the look.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w
const same = (s: string) => ({ pro: s, simple: s })

export const EDIT_WORDS = word({
  // ---- undo and redo for the service list
  'edit.undo': same('Undo'),
  'edit.redo': same('Redo'),
  'edit.undo.hint': { pro: 'Undo: {what} ({key}+Z)', simple: 'Take back: {what} ({key}+Z)' },
  'edit.redo.hint': { pro: 'Redo: {what} ({key}+Shift+Z)', simple: 'Do again: {what} ({key}+Shift+Z)' },
  'edit.undo.nothing': { pro: 'Nothing to undo in this service order', simple: 'Nothing to take back in today’s list' },
  'edit.redo.nothing': { pro: 'Nothing to redo', simple: 'Nothing to do again' },
  'edit.did.add': same('added “{title}”'),
  'edit.did.remove': same('removed “{title}”'),
  'edit.did.move': same('moved “{title}”'),
  'edit.did.change': same('changed “{title}”'),
  'edit.did.many': same('several changes'),
  'edit.undo.done': { pro: 'Undone: {what}', simple: 'Taken back: {what}' },
  'edit.redo.done': { pro: 'Redone: {what}', simple: 'Done again: {what}' },
  'edit.undo.locked': {
    pro: 'The Sunday lock is on, so nothing can be removed from the service order. Unlock first.',
    simple: 'The Sunday lock is on, so nothing can be taken out of the list. Unlock first.'
  },
  'edit.undo.refused': { pro: 'You do not have permission to change the service order.', simple: 'You are not allowed to change the list.' },

  // ---- find and replace in the song editor
  'edit.find.open': { pro: 'Find and replace', simple: 'Find and change words' },
  'edit.find.openHint': { pro: 'Find and replace ({key}+F)', simple: 'Find a word in this song and change it ({key}+F)' },
  'edit.find.find': same('Find'),
  'edit.find.replace': { pro: 'Replace with', simple: 'Change to' },
  'edit.find.count': same('{n} of {total}'),
  'edit.find.none': { pro: 'Not found', simple: 'Not in this song' },
  'edit.find.prev': same('Previous'),
  'edit.find.next': same('Next'),
  'edit.find.one': { pro: 'Replace', simple: 'Change this one' },
  'edit.find.all': { pro: 'Replace all', simple: 'Change all' },
  'edit.find.case': { pro: 'Match case', simple: 'Capital letters must match' },
  'edit.find.whole': { pro: 'Whole words', simple: 'Whole words only' },
  'edit.find.done': { pro: 'Replaced {n}. Undo brings them back.', simple: 'Changed {n}. Undo brings them back.' },
  'edit.find.close': same('Close'),

  // ---- an effect for one song or one slide
  'edit.fx.button': { pro: 'Effect', simple: 'Word effect' },
  'edit.fx.buttonHint': {
    pro: 'Give this item, or single slides of it, its own word effect',
    simple: 'Choose how the words arrive, just for this one'
  },
  'edit.fx.title': { pro: 'Word effect for “{title}”', simple: 'How the words arrive in “{title}”' },
  'edit.fx.introLibrary': {
    pro: 'Saved with this item, so it applies wherever it is shown. Speed comes from Settings, Transitions. Everything else keeps the effect from Settings.',
    simple: 'This is remembered every time you show this one. Everything else stays as it is in Settings.'
  },
  'edit.fx.introList': {
    pro: 'Saved with this item in this service order. Speed comes from Settings, Transitions. Everything else keeps the effect from Settings.',
    simple: 'This is kept with this item in today’s list. Everything else stays as it is in Settings.'
  },
  'edit.fx.whole': { pro: 'Whole item', simple: 'Every slide' },
  'edit.fx.usual': { pro: 'Same as Settings ({name})', simple: 'The usual one ({name})' },
  'edit.fx.asWhole': { pro: 'Same as the whole item ({name})', simple: 'Like the others ({name})' },
  'edit.fx.none': same('No effect'),
  'edit.fx.slides': { pro: 'Single slides', simple: 'Just one slide' },
  'edit.fx.slidesHint': {
    pro: 'A slide’s own choice wins over the whole item’s.',
    simple: 'Good for sermon points: pick Typewriter for one slide and leave the rest.'
  },
  'edit.fx.by': { pro: 'Animate', simple: 'Bring in' },
  'edit.fx.byUsual': { pro: 'As the effect suggests', simple: 'The usual way' },
  'edit.fx.color': same('Colour'),
  'edit.fx.colorAccent': { pro: 'Use the accent colour', simple: 'Use the accent colour' },
  'edit.fx.clear': { pro: 'Clear all', simple: 'Back to the usual for all' },
  'edit.fx.play': { pro: 'Play', simple: 'Show me' },
  'edit.fx.locked': {
    pro: 'The Sunday lock is on, so songs cannot be changed. Unlock first.',
    simple: 'The Sunday lock is on, so songs cannot be changed. Unlock first.'
  },
  'edit.fx.refused': { pro: 'You do not have permission to change this.', simple: 'You are not allowed to change this.' },

  // ---- an accent colour in the look
  'edit.accent.title': same('Accent colour'),
  'edit.accent.hint': {
    pro: 'One extra colour that belongs to the theme. Effects that recolour text (Font Colour, Fill Colour, Underline, Colour Wave…) use it unless the effect has a colour of its own, and every saved theme remembers its own.',
    simple: 'One extra colour that goes with your look. Effects that colour the words use it. Each saved look remembers its own.'
  },
  'edit.accent.pick': { pro: 'Accent colour', simple: 'Pick the colour' },
  'edit.accent.gold': { pro: 'Use Zamar’s gold', simple: 'Back to Zamar’s gold' },
  'edit.accent.isGold': { pro: 'Zamar’s gold (default)', simple: 'Zamar’s gold' },
  'edit.accent.sample': { pro: 'Sample: Fill Colour', simple: 'How a highlighted line looks' },
  'edit.accent.sampleText': { pro: 'Amazing grace! How sweet the sound', simple: 'Amazing grace! How sweet the sound' },

  // ---- help pages
  'help.listundo.title': { pro: 'Undo and redo in the service order', simple: 'Take back a change to today’s list' },
  'help.listundo.body': {
    pro: 'Undo and Redo above the service order take back or repeat the last change: adding, removing or moving an item, editing typed slides, and an item’s own theme or effect. Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac) do the same when you are not typing in a box.\nEach service order has its own steps, kept until Zamar closes. Changes that arrive from Planning Center or another computer are steps too.\nWhile the Sunday lock is on, a step that would remove an item is refused.',
    simple: 'Removed the wrong song, or moved something by mistake? Press Undo above today’s list. Press it again to go back further.\nRedo does the change again.\nYou can also press Ctrl+Z (Cmd+Z on a Mac).\nZamar remembers the steps until you close it.'
  },
  'help.findreplace.title': { pro: 'Find and replace in a song', simple: 'Find a word in a song and change it' },
  'help.findreplace.body': {
    pro: 'In the song editor, press Find and replace (Ctrl+F, Cmd+F on a Mac). Every match is marked in the text; Enter goes to the next one and Shift+Enter to the one before.\nReplace changes the marked match, Replace all changes every one. Match case and Whole words narrow the search.\nIt works on the language tab that is open, and each replace is one undo step. Chords are left alone unless they are showing.',
    simple: 'Open a song and press “Find and change words”. Type the word to look for. Zamar marks every place it is in the song.\nType the new word, then press “Change this one” or “Change all”.\nChanged too much? Press Undo.'
  },
  'help.ownfx.title': { pro: 'An effect for one song or one slide', simple: 'A word effect for just one song or slide' },
  'help.ownfx.body': {
    pro: 'Pick an item, then press Effect beside its title. Choose a word effect for the whole item, or for single slides, e.g. Typewriter only on the sermon points. “No effect” switches the usual effect off for that slide.\nSongs and slide shows keep their choice wherever they are shown. Typed slides and Bible passages keep it with their place in the service order, so it needs the item to be in the order first.\nSpeed and line-by-line on Next still come from Settings, Transitions.',
    simple: 'Click a song or other item, then press “Word effect” beside its name.\nChoose how the words arrive for every slide of it, or for just one slide.\nEverything else stays as it is in Settings.\nTyped words and Bible verses need to be in today’s list first.'
  },
  'help.accent.title': { pro: 'Accent colour', simple: 'The accent colour' },
  'help.accent.body': {
    pro: 'Settings has an Accent colour that is part of the theme. Colour effects (Font Colour, Fill Colour, Line Colour, Underline, Colour Wave, Color Pulse) use it in place of Zamar’s gold, unless a colour was picked for the effect itself.\nSaved themes each remember their accent, so switching theme switches it too.',
    simple: 'In Settings you can pick one accent colour to go with your look.\nEffects that colour the words use it.\nEach saved look remembers its own accent colour.'
  }
})

export const EDIT_HELP: HelpTopic[] = [
  { id: 'listundo', title: 'help.listundo.title', body: 'help.listundo.body', also: 'undo redo ctrl z take back mistake removed deleted moved restore service order list' },
  { id: 'findreplace', title: 'help.findreplace.title', body: 'help.findreplace.body', also: 'find replace search change word spelling every all song editor ctrl f' },
  { id: 'ownfx', title: 'help.ownfx.title', body: 'help.ownfx.body', also: 'effect animation typewriter per song per slide one slide sermon points own different' },
  { id: 'accent', title: 'help.accent.title', body: 'help.accent.body', also: 'accent colour color highlight theme look gold brand' }
]
