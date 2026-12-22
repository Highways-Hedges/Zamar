// Piece B, "Editing and looks": undo and redo for the service list, find and replace in the song editor, an effect for one song or slide, an accent colour in the look.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named edit/. Talk to the main process with
// window.zamar.next.call('edit2:...').
import type { ReactElement } from 'react'

/** Shown in Settings, after the other sections. */
export function EditSettings(): ReactElement | null {
  return null
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function EditExtras(): ReactElement | null {
  return null
}
