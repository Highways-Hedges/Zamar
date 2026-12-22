// Piece C, "Singers' screen and fonts": second and third Bible versions on the singers' screen, the Urdu Nastaliq font, a script preview in the font picker.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w
const same = (s: string) => ({ pro: s, simple: s })

export const STAGE_WORDS = word({
  // ---- Bible versions on the singers' screen
  'singers.versions.title': { pro: 'Stage display: Bible versions', simple: "Singers' screen: Bible versions" },
  'singers.versions.label': { pro: 'When a passage shows two or three versions', simple: 'When a verse is shown from two or three Bibles' },
  'singers.versions.all': { pro: 'Show every version, as on the projector', simple: 'Show all of them, like the big screen' },
  'singers.versions.first': { pro: 'Show the first version only', simple: 'Show only the first Bible' },
  'singers.versions.hint': {
    pro: 'Each version sits under its short name. They follow the passage’s layout: under each other, or side by side.',
    simple: 'Each Bible sits under its short name, so the reader at the front can find theirs.'
  },
  'singers.versions.off': { pro: 'The stage display is off. Turn it on above to use this.', simple: "The singers' screen is off. Turn it on above to use this." },
  // ---- fonts for other alphabets
  'scriptfont.title': { pro: 'Fonts by script', simple: 'Fonts for your language' },
  'scriptfont.hint': {
    pro: 'Pick a script to see each font set in it, then choose one as the slide font. Glyphs a font lacks fall back to Zamar’s built-in font for that script.',
    simple: 'Choose your language to see how each font writes it. Then pick the one you like for the slides.'
  },
  'scriptfont.script': { pro: 'Script', simple: 'Language' },
  'scriptfont.own': { pro: 'Sample text', simple: 'Or type your own words' },
  'scriptfont.ownHint': { pro: 'Leave empty for the built-in sample', simple: 'Leave empty to see a Bible verse' },
  'scriptfont.only': { pro: 'Only fonts that cover this script', simple: 'Only fonts that have these letters' },
  'scriptfont.use': { pro: 'Use', simple: 'Use this font' },
  'scriptfont.inUse': { pro: 'In use', simple: 'In use now' },
  'scriptfont.builtIn': { pro: 'Built in', simple: 'Comes with Zamar' },
  'scriptfont.thisComputer': { pro: 'Installed on this computer', simple: 'On this computer only' },
  'scriptfont.lacks': { pro: 'No glyphs for this script: the fallback font is shown', simple: 'Does not have these letters: another font fills in' },
  'scriptfont.reading': { pro: 'Scanning installed fonts…', simple: 'Looking at the fonts on this computer…' },
  'scriptfont.count': { pro: '{n} fonts', simple: '{n} fonts' },
  'scriptfont.none': { pro: 'No installed font covers this script. The built-in fonts above still work.', simple: 'No font on this computer has these letters. Zamar’s own fonts still work.' },
  'scriptfont.more': { pro: 'Show all {n}', simple: 'Show all {n}' },
  'scriptfont.nastaliqNote': {
    pro: 'Noto Nastaliq Urdu ships with Zamar. Urdu lines get taller line spacing automatically, on every screen.',
    simple: 'Noto Nastaliq Urdu comes with Zamar. It writes Urdu the way Urdu books do, and gives each line more room.'
  },
  'scriptfont.saved': same('Slides now use {name}.'),
  // ---- help
  'help.stagefonts.title': { pro: 'Bible versions on the stage display, Urdu and other scripts', simple: "Bibles on the singers' screen, Urdu and other languages" },
  'help.stagefonts.body': {
    pro: 'Stage display: when a passage is shown in two or three versions, the stage display shows all of them, each under its abbreviation, stacked or side by side as the passage is set. Settings, “Stage display: Bible versions” can limit it to the first version.\nUrdu: Zamar ships Noto Nastaliq Urdu. Open Settings, “Fonts by script”, pick Urdu and press Use on Noto Nastaliq Urdu. Arabic-script text then uses Nastaliq on the projector, the stage display and the livestream, with taller line spacing; Latin text stays in Inter.\nOther scripts: the same list shows every installed font set in the script you pick, and marks fonts that lack it. Built-in fonts travel with Zamar; installed fonts must also be on any other computer you use.',
    simple: 'Singers’ screen: when a verse is shown from two or three Bibles, the singers’ screen shows all of them. Each one sits under its short name. In Settings you can ask for only the first Bible.\nUrdu: Zamar comes with an Urdu font called Noto Nastaliq Urdu. Open Settings and find “Fonts for your language”. Choose Urdu, then press “Use this font”. Urdu words then look the way Urdu books do, on every screen.\nOther languages: the same list shows how each font writes your language. A font marked “On this computer only” must also be on any other computer you use.'
  }
})

export const STAGE_HELP: HelpTopic[] = [
  {
    id: 'stagefonts',
    title: 'help.stagefonts.title',
    body: 'help.stagefonts.body',
    also: 'urdu nastaliq nastaleeq noto arabic persian hindi tamil script alphabet font picker letters right to left parallel second third bible version translation stage display singers screen preacher'
  }
]
