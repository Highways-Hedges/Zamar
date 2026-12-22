// Piece A, "Bringing things in": service lists from OpenLP, FreeShow and ProPresenter; Bible passages and backgrounds from EasyWorship and ProPresenter; more SWORD verse numberings.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

export const BRING_WORDS = word({})

export const BRING_HELP: HelpTopic[] = []
