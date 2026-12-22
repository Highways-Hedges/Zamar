// The 15 new features, built as five pieces side by side. Each piece owns one
// file here (its words and help pages) so no two pieces edit the same file.
import { BRING_HELP, BRING_WORDS } from './bring'
import { EDIT_HELP, EDIT_WORDS } from './edit'
import { STAGE_HELP, STAGE_WORDS } from './stage'
import { KEEP_HELP, KEEP_WORDS } from './keep'
import { GUIDE_HELP, GUIDE_WORDS } from './guide'
import { MORE_HELP, MORE_WORDS } from './more'

export const NEXT_WORDS = {
  ...BRING_WORDS,
  ...EDIT_WORDS,
  ...STAGE_WORDS,
  ...KEEP_WORDS,
  ...GUIDE_WORDS,
  ...MORE_WORDS
}

export const NEXT_HELP = [...BRING_HELP, ...EDIT_HELP, ...STAGE_HELP, ...KEEP_HELP, ...GUIDE_HELP, ...MORE_HELP]

/** The pieces talk to the main process only on their own channels. */
export const NEXT_CHANNEL = /^(bring|edit|stage|keep|guide)2:[\w:.-]+$/
