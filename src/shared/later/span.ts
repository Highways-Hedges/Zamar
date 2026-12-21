// Several projectors joined into one wide picture: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.
// The arithmetic (canvas, tiles, blending, words area, fallbacks) is in ./span-tiles.ts.

import type { Word } from '../words'
import type { HelpTopic } from '../help'
import type { Size, SpanSettings } from './span-tiles'

/** A display as the "Join screens" settings see it. */
export interface SpanDisplay {
  id: number
  label: string
  /** Size in real pixels. */
  width: number
  height: number
  primary: boolean
  /** Something else uses this display already, so it cannot be joined. */
  usedBy?: 'operator' | 'singers' | 'stream' | null
}

/** Everything the Settings section needs. */
export interface SpanInfo {
  settings: SpanSettings
  displays: SpanDisplay[]
  /** One screen's size, in pixels (the first joined screen). */
  tile: Size
  lineup: boolean
  /** Every joined screen is connected and showing its part. */
  joined: boolean
  /** Joined screens that are not connected. */
  missing: number[]
  /** Pretend displays (automated tests). */
  test: boolean
}

export const SPAN_WORDS = {
  // ---- seen in Simple too
  'span.note': { pro: 'Projector: {n} screens joined', simple: 'The big screen is made of {n} joined screens' },
  'span.missing': {
    pro: 'Joined screen missing ({n}): the others show the whole picture',
    simple: 'A joined screen is not plugged in. The others show everything for now.'
  },
  'span.lineupOn': { pro: 'Line-up picture · Hide', simple: 'Test picture showing · Hide' },
  'span.lineupOnHint': {
    pro: 'The joined screens show the line-up picture instead of the slides',
    simple: 'The big screen shows a test picture instead of the slides. Press to hide it.'
  },
  'span.simpleNote': {
    pro: 'The projector is {n} joined screens; set them up here in Pro.',
    simple: 'The big screen is made of {n} joined screens. To change this, switch to Pro at the top.'
  },
  // ---- Pro-only set-up (Settings, "Join screens")
  'span.pro.title': { pro: 'Join screens', simple: 'Join screens' },
  'span.pro.hint': {
    pro: 'Join 2 to 4 projectors or TVs into one wide picture, for wide stage screens. Each display shows its own part; overlapping projectors are blended into one seamless image.',
    simple: 'Join 2 to 4 screens into one wide picture.'
  },
  'span.pro.on': { pro: 'Join several screens into one wide picture', simple: 'Join several screens into one wide picture' },
  'span.pro.layout': { pro: 'Arrangement', simple: 'Arrangement' },
  'span.pro.row': { pro: 'In a row (left to right)', simple: 'In a row' },
  'span.pro.grid': { pro: '2 × 2 grid', simple: '2 × 2 grid' },
  'span.pro.screens': { pro: 'Displays, in order', simple: 'Displays, in order' },
  'span.pro.slot': { pro: 'Screen {n}', simple: 'Screen {n}' },
  'span.pro.slotTl': { pro: 'Top left', simple: 'Top left' },
  'span.pro.slotTr': { pro: 'Top right', simple: 'Top right' },
  'span.pro.slotBl': { pro: 'Bottom left', simple: 'Bottom left' },
  'span.pro.slotBr': { pro: 'Bottom right', simple: 'Bottom right' },
  'span.pro.pick': { pro: 'Choose a display…', simple: 'Choose a display…' },
  'span.pro.add': { pro: '+ Add a screen', simple: '+ Add a screen' },
  'span.pro.remove': { pro: 'Remove', simple: 'Remove' },
  'span.pro.left': { pro: 'Move left', simple: 'Move left' },
  'span.pro.right': { pro: 'Move right', simple: 'Move right' },
  'span.pro.usedOperator': { pro: '{name} (this computer’s screen)', simple: '{name} (this computer’s screen)' },
  'span.pro.usedSingers': { pro: '{name} (singers’ screen)', simple: '{name} (singers’ screen)' },
  'span.pro.usedStream': { pro: '{name} (livestream window)', simple: '{name} (livestream window)' },
  'span.pro.notHere': { pro: 'Display {id} (not connected)', simple: 'Display {id} (not connected)' },
  'span.pro.needMore': { pro: 'Choose at least two displays to join.', simple: 'Choose at least two displays to join.' },
  'span.pro.needFour': { pro: 'A 2 × 2 grid needs four displays.', simple: 'A 2 × 2 grid needs four displays.' },
  'span.pro.total': { pro: 'Whole picture: {size} pixels', simple: 'Whole picture: {size} pixels' },
  'span.pro.sizesDiffer': {
    pro: 'These displays have different resolutions. Set them all to the same resolution (in the computer’s display settings) for a clean join.',
    simple: 'These displays have different resolutions. Set them all the same for a clean join.'
  },
  'span.pro.joined': { pro: 'Joined: every screen is showing its part.', simple: 'Joined: every screen is showing its part.' },
  'span.pro.missing': {
    pro: '{n} of the chosen displays is not connected. The connected ones each show the whole picture until it comes back, then they join up by themselves.',
    simple: '{n} of the chosen displays is not connected.'
  },
  'span.pro.blend': { pro: 'Edge blending', simple: 'Edge blending' },
  'span.pro.blendHint': {
    pro: 'Projectors that overlap light the same strip of wall twice. Enter how wide the overlap is, in pixels of one screen; Zamar fades each side so the strip is as bright as the rest. Leave 0 for TVs or LED panels that sit side by side.',
    simple: 'Leave 0 for screens that sit side by side.'
  },
  'span.pro.overlapJoin': { pro: 'Overlap between {a} and {b} (px)', simple: 'Overlap between {a} and {b} (px)' },
  'span.pro.overlapAcross': { pro: 'Overlap between left and right (px)', simple: 'Overlap between left and right (px)' },
  'span.pro.overlapDown': { pro: 'Overlap between top and bottom (px)', simple: 'Overlap between top and bottom (px)' },
  'span.pro.gamma': { pro: 'Blend curve (gamma) {n}', simple: 'Blend curve (gamma) {n}' },
  'span.pro.gammaHint': {
    pro: '2.2 suits most projectors. If the overlap looks brighter than the rest, raise it; if darker, lower it.',
    simple: '2.2 suits most projectors.'
  },
  'span.pro.blackLift': { pro: 'Black level lift {n}', simple: 'Black level lift {n}' },
  'span.pro.blackLiftHint': {
    pro: 'Projectors never show true black, so a dark picture shows a lighter band where they overlap. Lifting the black outside the overlaps hides the band. Most rooms need 0; try 5 to 15 for dark backgrounds.',
    simple: 'Most rooms need 0.'
  },
  'span.pro.nudge': { pro: 'Line up', simple: 'Line up' },
  'span.pro.nudgeHint': {
    pro: 'Move one screen’s part by a few pixels until the grid lines meet across the joins. Turn on the line-up picture first.',
    simple: 'Move one screen’s part by a few pixels.'
  },
  'span.pro.nudgeX': { pro: '{name}: across', simple: '{name}: across' },
  'span.pro.nudgeY': { pro: 'up/down', simple: 'up/down' },
  'span.pro.lineup': { pro: 'Show line-up picture', simple: 'Show line-up picture' },
  'span.pro.lineupHide': { pro: 'Hide line-up picture', simple: 'Hide line-up picture' },
  'span.pro.lineupHint': {
    pro: 'A grid with centre lines, each screen’s number and the overlap strips marked, shown on the joined screens instead of the slides.',
    simple: 'A grid shown on the joined screens instead of the slides.'
  },
  'span.pro.lineupScreen': { pro: 'Screen {n}', simple: 'Screen {n}' },
  'span.pro.lineupOverlap': { pro: 'overlap {n} px', simple: 'overlap {n} px' },
  'span.pro.words': { pro: 'Where the words go', simple: 'Where the words go' },
  'span.pro.wordsMiddle': { pro: 'In the middle only', simple: 'In the middle only' },
  'span.pro.wordsMiddleHint': {
    pro: 'Background right across; words in a normal-shaped area in the middle (across the join with two screens). Best for most wide stages.',
    simple: 'Best for most wide stages.'
  },
  'span.pro.wordsWhole': { pro: 'Across the whole picture', simple: 'Across the whole picture' },
  'span.pro.wordsWholeHint': { pro: 'Long lines across the full width. Only for rooms where everyone can see every screen.', simple: 'Long lines across the full width.' },
  'span.pro.wordsEach': { pro: 'Same words on each screen', simple: 'Same words on each screen' },
  'span.pro.wordsEachHint': {
    pro: 'Every screen shows the words, kept clear of the overlaps. For rooms where people only see one of the screens.',
    simple: 'Every screen shows the words.'
  },
  'span.pro.diagram': { pro: 'The joined picture', simple: 'The joined picture' },
  'span.pro.diagramWords': { pro: 'words', simple: 'words' },
  'span.pro.test': {
    pro: 'Test mode: pretend displays (ZAMAR_TEST_FAKE_DISPLAYS).',
    simple: 'Test mode: pretend displays.'
  },
  'span.pro.testUnplug': { pro: 'Unplug one', simple: 'Unplug one' },
  'span.pro.testReplug': { pro: 'Plug all back in', simple: 'Plug all back in' },
  // ---- help
  'help.span.title': { pro: 'Join several projectors into one wide picture', simple: 'Join several screens into one wide picture' },
  'help.span.body': {
    pro: 'For wide stage screens: in Pro, open Settings, Join screens. Turn it on, choose 2 to 4 displays in order (left to right, or a 2 × 2 grid) and check the diagram and the total size.\nOverlapping projectors: enter the overlap in pixels for each join, show the line-up picture, then nudge each screen until the grid lines meet. Adjust the blend curve if the overlap looks too bright or too dark.\nWords: “In the middle only” suits most stages; “Same words on each screen” suits rooms where people see only one screen. Backgrounds stretch right across, so pictures and videos made at the total size shown in Settings look best; a picture shown on its own keeps its shape in the middle.\nBlack, Clear text and Logo act on every joined screen. If a joined display is unplugged, the others each show the whole picture, and they join up again when it returns. The singers’ screen and livestream are not affected.',
    simple: 'Some churches have one very wide screen made from several screens side by side.\nIt is set up once, in Pro, in Settings under Join screens.\nOn Sunday nothing changes for you. Blank screen, Hide words and Show logo work on every part.\nIf one part is unplugged, the others show everything until it is plugged back in.'
  }
} satisfies Record<string, Word>

export const SPAN_HELP: HelpTopic[] = [
  {
    id: 'span',
    title: 'help.span.title' as HelpTopic['title'],
    body: 'help.span.body' as HelpTopic['body'],
    also: 'wide stage screen edge blend blending overlap projectors join span multiple displays triple widescreen panorama led wall resolume propresenter screen configuration'
  }
]
