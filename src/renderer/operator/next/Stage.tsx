// Piece C, "Singers' screen and fonts": second and third Bible versions on the singers' screen, the Urdu Nastaliq font, a script preview in the font picker.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named stage/. Talk to the main process with
// window.zamar.next.call('stage2:...').
import type { ReactElement } from 'react'

/** Shown in Settings, after the other sections. */
export function StageSettings(): ReactElement | null {
  return null
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function StageExtras(): ReactElement | null {
  return null
}
