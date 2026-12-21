// Words added in release 0.5 (transitions, word effects, singers' screen,
// livestream, readable words). Kept in their own file so releases built side
// by side do not collide; src/shared/words.ts spreads them into WORDS.
// The same rule applies: every word has a Pro and a Simple version.

export interface Word05 {
  pro: string
  simple: string
}

const same = (text: string): Word05 => ({ pro: text, simple: text })

export const WORDS_05 = {
  // ---- how slides change
  'trs.title': { pro: 'Transitions', simple: 'How slides change' },
  'trs.simpleHint': same('Pick what happens when one slide gives way to the next.'),
  'trs.none': { pro: 'Cut', simple: 'No effect' },
  'trs.fade': same('Fade'),
  'trs.slide': { pro: 'Push', simple: 'Slide' },
  'trs.speed': same('Speed'),
  'trs.quick': same('Quick'),
  'trs.normal': same('Normal'),
  'trs.slow': same('Slow'),
  'trs.words': { pro: 'Text transition', simple: 'When the words change' },
  'trs.wordsHint': {
    pro: 'Plays when the text changes. A moving background keeps playing underneath.',
    simple: 'Plays when the words change. A moving background keeps going underneath.'
  },
  'trs.background': { pro: 'Background transition', simple: 'When the background changes' },
  'trs.backgroundHint': {
    pro: 'Plays when the background, a picture or a video changes, and for Black and Logo.',
    simple: 'Plays when the background or a picture changes, and for a blank screen.'
  },
  'trs.groupSubtle': same('Subtle'),
  'trs.groupExciting': same('Exciting'),
  'trs.groupDynamic': { pro: 'Dynamic content', simple: 'Moving words' },
  'trs.direction': same('Direction'),
  'trs.duration': { pro: 'Duration: {n} s', simple: 'How long: {n} seconds' },
  'trs.ease': { pro: 'Easing', simple: 'Smoothness' },
  'trs.easeSmooth': same('Smooth'),
  'trs.easeGentle': { pro: 'Ease out', simple: 'Slows down gently' },
  'trs.easeSnap': { pro: 'Sharp', simple: 'Quick in the middle' },
  'trs.easeLinear': { pro: 'Linear', simple: 'Even' },
  'trs.effect': { pro: 'Text animation (build)', simple: 'Word effect' },
  'trs.effectHint': {
    pro: 'How the text of a new slide arrives. The outgoing text leaves with the text transition.',
    simple: 'How the words of a new slide arrive.'
  },
  'trs.by': { pro: 'Animate', simple: 'Bring in' },
  'trs.byAll': same('All at once'),
  'trs.byLine': same('Line by line'),
  'trs.byWord': same('Word by word'),
  'trs.effectDuration': { pro: 'Each piece: {n} s', simple: 'Each piece takes {n} seconds' },
  'trs.stagger': { pro: 'Delay between pieces: {n} s', simple: 'Wait between pieces: {n} seconds' },
  'trs.onClick': { pro: 'On click: reveal each line with Next', simple: 'Wait for Next before each line' },
  'trs.onClickHint': {
    pro: 'Next shows one more line; Previous hides one. Good for sermon points.',
    simple: 'Next shows one more line. Previous hides one. Good for sermon points.'
  },
  'trs.fallback': { pro: 'Fall back to Fade if this computer stutters', simple: 'Use a plain fade if this computer is too slow' },
  'trs.play': { pro: 'Play preview', simple: 'Show me' },
  'trs.sample1': same('Amazing grace! How sweet the sound\nThat saved a wretch like me!'),
  'trs.sample2': same('I once was lost, but now am found,\nWas blind, but now I see.'),
  'trs.moreInPro': same('Switch to Pro for 49 change effects and 72 word effects.'),
  'trs.slowNote': {
    pro: 'This computer could not keep up with the transitions, so Zamar is using Fade.',
    simple: 'This computer was too slow for the effects, so Zamar is using a plain fade.'
  },
  'trs.retry': { pro: 'Try the transitions again', simple: 'Try the effects again' },
  'trs.buildHint': { pro: 'Line {n} of {total}. Next reveals the next line.', simple: 'Line {n} of {total}. Press Next for the next line.' },
  // directions
  'dir.left': { pro: 'To the left', simple: 'To the left' },
  'dir.right': same('To the right'),
  'dir.up': same('Upwards'),
  'dir.down': same('Downwards'),
  'dir.in': { pro: 'In', simple: 'Inwards' },
  'dir.out': { pro: 'Out', simple: 'Outwards' },
  'dir.horizontal': { pro: 'Horizontal', simple: 'Across' },
  'dir.vertical': { pro: 'Vertical', simple: 'Up and down' },
  // ---- the 23 transitions of wave 1 (PowerPoint's names)
  'tr.cut': { pro: 'Cut', simple: 'No effect' },
  'tr.fade': same('Fade'),
  'tr.push': { pro: 'Push', simple: 'Slide' },
  'tr.pull': same('Pull'),
  'tr.wipe': same('Wipe'),
  'tr.split': same('Split'),
  'tr.reveal': same('Reveal'),
  'tr.randomBars': same('Random Bars'),
  'tr.shape': { pro: 'Shape', simple: 'Circle' },
  'tr.uncover': same('Uncover'),
  'tr.cover': same('Cover'),
  'tr.flash': same('Flash'),
  'tr.dissolve': same('Dissolve'),
  'tr.checkerboard': same('Checkerboard'),
  'tr.blinds': same('Blinds'),
  'tr.clock': same('Clock'),
  'tr.zoom': same('Zoom'),
  'tr.flip': same('Flip'),
  'tr.cube': same('Cube'),
  'tr.doors': same('Doors'),
  'tr.box': same('Box'),
  'tr.comb': same('Comb'),
  'tr.ripple': same('Ripple'),
  // ---- the 25 word effects of wave 1
  'fx.none': same('None'),
  'fx.appear': same('Appear'),
  'fx.fade': same('Fade'),
  'fx.flyIn': same('Fly In'),
  'fx.floatIn': same('Float In'),
  'fx.riseUp': same('Rise Up'),
  'fx.peekIn': same('Peek In'),
  'fx.wipe': same('Wipe'),
  'fx.split': same('Split'),
  'fx.box': same('Box'),
  'fx.circle': same('Circle'),
  'fx.diamond': same('Diamond'),
  'fx.plus': same('Plus'),
  'fx.wheel': same('Wheel'),
  'fx.wedge': same('Wedge'),
  'fx.strips': same('Strips'),
  'fx.blinds': same('Blinds'),
  'fx.checkerboard': same('Checkerboard'),
  'fx.randomBars': same('Random Bars'),
  'fx.dissolveIn': same('Dissolve In'),
  'fx.zoom': same('Zoom'),
  'fx.expand': same('Expand'),
  'fx.stretch': same('Stretch'),
  'fx.growTurn': same('Grow & Turn'),
  'fx.swivel': same('Swivel'),
  'fx.bounce': same('Bounce'),
  // ---- readable words
  'read.title': { pro: 'Readability', simple: 'Easy to read' },
  'read.safe': { pro: 'Safe bottom margin: {n}%', simple: 'Keep the bottom of the screen clear: {n}%' },
  'read.safeSimple': same('Keep words off the bottom of the screen'),
  'read.safeHint': {
    pro: 'Keeps text, footer and a bottom logo above this margin, where heads in the room block the view.',
    simple: 'Use this when people at the back cannot see the bottom of the screen.'
  },
  'read.guard': { pro: 'Contrast guard: darken the background automatically when text is hard to read', simple: 'Make the background darker by itself when words are hard to read' },
  'read.ok': { pro: 'Contrast is good ({n} to 1).', simple: 'The words are easy to read on this background.' },
  'read.fixed': {
    pro: 'Contrast guard darkened the background to {dim}% so the text reaches {n} to 1.',
    simple: 'Zamar made the background a little darker so the words are easy to read.'
  },
  'read.poor': {
    pro: 'Low contrast ({n} to 1). Choose a text colour further from the background, or darken the background.',
    simple: 'The words are hard to read on this background. Pick another word colour or a darker background.'
  },
  'read.unknown': {
    pro: 'Contrast cannot be measured on a video background. Darken it if text is hard to read.',
    simple: 'Zamar cannot check a moving background. Make it darker if the words are hard to read.'
  },
  // ---- singers' screen
  'stageout.title': { pro: 'Stage display', simple: "Singers' screen" },
  'stageout.hint': {
    pro: 'A third screen facing the platform: current text, next slide and a clock.',
    simple: 'A screen that faces the singers. It shows the words now, the words coming next and the time.'
  },
  'stageout.on': { pro: 'Enable stage display', simple: "Turn the singers' screen on" },
  'stageout.which': { pro: 'Display', simple: 'Which screen' },
  'stageout.pick': { pro: 'Choose a display…', simple: 'Choose a screen…' },
  'stageout.inUse': { pro: '{name} (projector)', simple: '{name} (big screen)' },
  'stageout.needThird': {
    pro: 'Connect a third display for the stage display. The projector keeps its screen.',
    simple: "Plug in one more screen for the singers. The big screen keeps its own."
  },
  'stageout.next': { pro: 'Show next slide', simple: 'Show the words coming next' },
  'stageout.clock': { pro: 'Show clock', simple: 'Show the time' },
  'stageout.size': { pro: 'Text size: {n}%', simple: 'Size of the words: {n}%' },
  'stage.next': { pro: 'NEXT', simple: 'NEXT' },
  'stage.last': { pro: 'LAST SLIDE', simple: 'LAST SLIDE' },
  'stage.nothing': { pro: 'Nothing on the projector', simple: 'Nothing on the big screen' },
  'stage.hiddenBlack': { pro: 'PROJECTOR IS BLACK', simple: 'BIG SCREEN IS BLANK' },
  'stage.hiddenLogo': { pro: 'PROJECTOR SHOWS THE LOGO', simple: 'BIG SCREEN SHOWS THE LOGO' },
  'stage.hiddenClear': { pro: 'TEXT IS CLEARED', simple: 'WORDS ARE HIDDEN' },
  // ---- livestream
  'stream.title': { pro: 'Livestream output', simple: 'Words for the livestream' },
  'stream.hint': {
    pro: 'Text only, over a transparent background, for OBS, vMix or a hardware keyer.',
    simple: 'Only the words, with nothing behind them, so your streaming program can put them over the camera.'
  },
  'stream.on': { pro: 'Serve a browser source for streaming software', simple: 'Make a web link for my streaming program' },
  'stream.linkHint': {
    pro: 'In OBS add a Browser source with this URL. The background is truly transparent.',
    simple: 'In OBS add a "Browser" source and paste this link. The background is see-through.'
  },
  'stream.copy': { pro: 'Copy URL', simple: 'Copy the link' },
  'stream.copied': same('Copied'),
  'stream.running': { pro: 'Serving', simple: 'Ready' },
  'stream.portInUse': {
    pro: 'Port {port} is in use by another program. Choose another port.',
    simple: 'Another program is using number {port}. Pick another number.'
  },
  'stream.failed': { pro: 'The stream server could not start.', simple: 'Zamar could not start the link. Try another number.' },
  'stream.port': { pro: 'Port', simple: 'Link number' },
  'stream.lan': { pro: 'Allow other computers on this network', simple: 'Let another computer in this building use it' },
  'stream.lanHint': {
    pro: 'For a separate streaming PC. Anyone on the network can read the text on screen. LAN URL: {url}',
    simple: 'For a second computer that does the streaming. Anyone on your Wi-Fi could read the words. Link: {url}'
  },
  'stream.layout': { pro: 'Layout', simple: 'Where the words go' },
  'stream.lower': { pro: 'Lower third', simple: 'Caption at the bottom' },
  'stream.full': { pro: 'Full screen', simple: 'Middle of the picture' },
  'stream.behind': { pro: 'Key colour', simple: 'Behind the words' },
  'stream.transparent': { pro: 'Transparent', simple: 'See-through' },
  'stream.green': same('Green'),
  'stream.blue': same('Blue'),
  'stream.black': same('Black'),
  'stream.band': { pro: 'Dark band behind text', simple: 'Dark band behind the words' },
  'stream.logo': { pro: 'Show church logo on the stream', simple: 'Show the church logo too' },
  'stream.window': { pro: 'Also open a livestream window', simple: 'Also open a window with the words' },
  'stream.windowHint': {
    pro: 'For window capture or a spare output to a keyer. A window cannot be transparent, so Transparent shows green.',
    simple: 'For programs that copy a window. A window cannot be see-through, so it shows green instead.'
  },
  'stream.windowScreen': { pro: 'Window on', simple: 'Put the window on' },
  'stream.plainWindow': { pro: 'A normal window', simple: 'An ordinary window' }
} satisfies Record<string, Word05>
