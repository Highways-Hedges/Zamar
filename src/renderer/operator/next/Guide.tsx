// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named guide/. Talk to the main process with
// window.zamar.next.call('guide2:...').
import type { ReactElement } from 'react'

/** Shown in Settings, after the other sections. */
export function GuideSettings(): ReactElement | null {
  return null
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function GuideExtras(): ReactElement | null {
  return null
}
