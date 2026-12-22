// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

export const GUIDE_WORDS = word({})

export const GUIDE_HELP: HelpTopic[] = []
