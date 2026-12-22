// Piece D, "Safety and files": Convert to MP4, Back up now, copy a backup to a USB stick, bring back one song, the pre-service check on a timer.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named keep/. Talk to the main process with
// window.zamar.next.call('keep2:...').
import type { ReactElement } from 'react'

/** Shown in Settings, after the other sections. */
export function KeepSettings(): ReactElement | null {
  return null
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function KeepExtras(): ReactElement | null {
  return null
}
