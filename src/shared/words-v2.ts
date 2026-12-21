// Words added for version 2 (integrations: NDI, control surfaces, Planning
// Center, sharing between computers, the preacher's remote, the starter pack,
// back-row preview and test patterns). Each feature keeps its words in its own
// file under ./v2 so features can grow without clashing; words.ts folds them
// into WORDS and the same tests check them.

import { BACKROW_WORDS } from './v2/words-backrow'
import { CONTROL_WORDS } from './v2/words-control'
import { NDI_WORDS } from './v2/words-ndi'
import { PCO_WORDS } from './v2/words-pco'
import { PREACHER_WORDS } from './v2/words-preacher'
import { STARTER_WORDS } from './v2/words-starter'
import { SYNC_WORDS } from './v2/words-sync'

export const V2_WORDS = {
  ...NDI_WORDS,
  ...CONTROL_WORDS,
  ...PCO_WORDS,
  ...SYNC_WORDS,
  ...PREACHER_WORDS,
  ...STARTER_WORDS,
  ...BACKROW_WORDS
}
