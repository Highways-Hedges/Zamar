// Several projectors joined into one wide picture: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

export const SPAN_WORDS = {} satisfies Record<string, Word>

export const SPAN_HELP: HelpTopic[] = []
