// Add-ons made by other people: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

export const ADDONS_WORDS = {} satisfies Record<string, Word>

export const ADDONS_HELP: HelpTopic[] = []
