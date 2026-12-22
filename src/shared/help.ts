// The list of help pages and the search over them. The words themselves are in
// words-help.ts so Simple, Pro and translations all go through the same door.

import type { Translate, WordKey } from './words'
import { LATER_HELP } from './words-later'
import { V2_HELP_TOPICS } from './v2/help'
import { NEXT_HELP } from './next'

export interface HelpTopic {
  id: string
  title: WordKey
  body: WordKey
  /** Extra words people may type that the page itself does not use. */
  also: string
  /** The feature can only be set up in Pro. */
  proOnly?: boolean
}

export const HELP_TOPICS: HelpTopic[] = [
  { id: 'start', title: 'help.start.title', body: 'help.start.body', also: 'begin first time how to use tutorial tour guide walkthrough' },
  { id: 'songs', title: 'help.songs.title', body: 'help.songs.body', also: 'lyrics hymn chorus verse edit add new search' },
  { id: 'songs2', title: 'help.songs2.title', body: 'help.songs2.body', also: 'chord chords chordpro key transpose capo band musicians guitar second language bilingual translation spanish ccli report usage history licence copyright last sung' },
  { id: 'bible', title: 'help.bible.title', body: 'help.bible.body', also: 'scripture verse passage reference kjv web translation' },
  { id: 'list', title: 'help.list.title', body: 'help.list.body', also: 'service order plan playlist schedule set list sunday' },
  { id: 'screen', title: 'help.screen.title', body: 'help.screen.body', also: 'black blank hide clear logo panic empty' },
  { id: 'bigscreen', title: 'help.bigscreen.title', body: 'help.bigscreen.body', also: 'projector tv display monitor second screen hdmi extend mirror' },
  { id: 'pictures', title: 'help.pictures.title', body: 'help.pictures.body', also: 'media image photo video audio music background loop crop darken' },
  { id: 'finder', title: 'help.finder.title', body: 'help.finder.body', also: 'google internet web ai generate key pexels pixabay unsplash openverse licence' },
  { id: 'bringin', title: 'help.bringin.title', body: 'help.bringin.body', also: 'import bring in files openlp opensong songselect ccli translation undo' },
  { id: 'pptx', title: 'help.pptx.title', body: 'help.pptx.body', also: 'powerpoint ppt pptx keynote pdf slides presentation sermon import drop drag' },
  { id: 'effects', title: 'help.effects.title', body: 'help.effects.body', also: 'transition animation effect fade slide push wipe morph smart move build line by line' },
  { id: 'outputs', title: 'help.outputs.title', body: 'help.outputs.body', also: 'stage display monitor confidence singers band livestream stream obs lower third caption green screen key', proOnly: true },
  { id: 'sunday', title: 'help.sunday.title', body: 'help.sunday.body', also: 'lock pin safe safety check before service pre-service battery crash protect' },
  { id: 'countdown', title: 'help.countdown.title', body: 'help.countdown.body', also: 'countdown timer clock message banner notice announcement car alert' },
  { id: 'fixword', title: 'help.fixword.title', body: 'help.fixword.body', also: 'typo spelling mistake wrong word correct fix edit quick' },
  // Version 1 live-operation leftovers (words in words-v1a.ts)
  { id: 'typed', title: 'help.typed.title', body: 'help.typed.body', also: 'announcement notice welcome offering text type words blank empty slide custom' },
  { id: 'rehearse', title: 'help.rehearse.title', body: 'help.rehearse.body', also: 'rehearse practise practice preview test try one screen laptop home' },
  { id: 'tags', title: 'help.tags.title', body: 'help.tags.body', also: 'tag tags group category label filter christmas easter communion hymn' },
  { id: 'looks', title: 'help.looks.title', body: 'help.looks.body', also: 'theme themes look style saved christmas easter outline stroke border white logo per item' },
  { id: 'hidepicture', title: 'help.hidepicture.title', body: 'help.hidepicture.body', also: 'background clear hide picture video media singers stage only message typo today' },
  { id: 'servicefile', title: 'help.servicefile.title', body: 'help.servicefile.body', also: 'service file export zamar usb another computer move missing lost media relink' },
  { id: 'look', title: 'help.look.title', body: 'help.look.body', also: 'theme font size colour color background style letters' },
  { id: 'logo', title: 'help.logo.title', body: 'help.logo.body', also: 'church logo corner watermark brand' },
  { id: 'phone', title: 'help.phone.title', body: 'help.phone.body', also: 'remote mobile tablet ipad wifi qr pin code clicker', proOnly: true },
  { id: 'keys', title: 'help.keys.title', body: 'help.keys.body', also: 'keyboard shortcut hotkey clicker presenter arrow space change customise customize remap' },
  { id: 'safe', title: 'help.safe.title', body: 'help.safe.body', also: 'backup library folder move computer restore lost data save undo earlier copy usb drive' },
  { id: 'modes', title: 'help.modes.title', body: 'help.modes.body', also: 'simple pro mode beginner advanced switch' },
  { id: 'access', title: 'help.access.title', body: 'help.access.body', also: 'contrast accessibility vision zoom bigger language translate translation' },
  ...LATER_HELP,
  { id: 'trouble', title: 'help.trouble.title', body: 'help.trouble.body', also: 'problem error not working broken crash fix nothing showing' },
  ...V2_HELP_TOPICS,
  ...NEXT_HELP
]

/** Lower case, accents removed, so "resumé" finds "resume". */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Pages that match every word typed, best first: a hit in the title beats one in the body. */
export function searchHelp(topics: HelpTopic[], t: Translate, q: string): HelpTopic[] {
  const tokens = foldText(q)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  if (!tokens.length) return topics
  const scored: { topic: HelpTopic; score: number }[] = []
  for (const topic of topics) {
    const title = foldText(t(topic.title))
    const rest = foldText(`${t(topic.body)} ${topic.also}`)
    let score = 0
    for (const tok of tokens) {
      // A short title that is mostly this word ("Church logo") beats a long one that mentions it.
      if (title.includes(tok)) score += 3 + tok.length / title.length
      else if (rest.includes(tok)) score += 1
      else {
        score = 0
        break
      }
    }
    if (score) scored.push({ topic, score })
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.topic)
}
