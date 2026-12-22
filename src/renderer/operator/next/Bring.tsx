// Piece A, "Bringing things in": service lists from OpenLP, FreeShow and ProPresenter; Bible passages and backgrounds from EasyWorship and ProPresenter; more SWORD verse numberings.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named bring/. Talk to the main process with
// window.zamar.next.call('bring2:...').
import type { ReactElement } from 'react'

/** Shown in Settings, after the other sections. */
export function BringSettings(): ReactElement | null {
  return null
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function BringExtras(): ReactElement | null {
  return null
}
