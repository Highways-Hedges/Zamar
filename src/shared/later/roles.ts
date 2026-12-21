// User permissions and several campuses: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

export const ROLES_WORDS = {} satisfies Record<string, Word>

export const ROLES_HELP: HelpTopic[] = []
