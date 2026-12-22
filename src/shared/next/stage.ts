// Piece C, "Singers' screen and fonts": second and third Bible versions on the singers' screen, the Urdu Nastaliq font, a script preview in the font picker.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

export const STAGE_WORDS = word({})

export const STAGE_HELP: HelpTopic[] = []
