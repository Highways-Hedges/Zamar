// Piece B, "Editing and looks": undo and redo for the service list, find and replace in the song editor, an effect for one song or slide, an accent colour in the look.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

export const EDIT_WORDS = word({})

export const EDIT_HELP: HelpTopic[] = []
