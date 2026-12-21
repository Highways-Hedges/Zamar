// Words for the "later" features (listening for verses, recording and streaming,
// permissions and campuses, add-ons, joined projectors). Each feature keeps its
// words in src/shared/later/<feature>.ts; this file folds them into WORDS.

import { LISTEN_WORDS, LISTEN_HELP } from './later/listen'
import { RECORD_WORDS, RECORD_HELP } from './later/record'
import { ROLES_WORDS, ROLES_HELP } from './later/roles'
import { ADDONS_WORDS, ADDONS_HELP } from './later/addons'
import { SPAN_WORDS, SPAN_HELP } from './later/span'

export const LATER_WORDS = {
  ...LISTEN_WORDS,
  ...RECORD_WORDS,
  ...ROLES_WORDS,
  ...ADDONS_WORDS,
  ...SPAN_WORDS,
}

export const LATER_HELP = [...LISTEN_HELP, ...RECORD_HELP, ...ROLES_HELP, ...ADDONS_HELP, ...SPAN_HELP]
