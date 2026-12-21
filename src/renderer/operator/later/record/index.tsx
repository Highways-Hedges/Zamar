// Recording and streaming from inside Zamar: the operator window's parts.

import { Settings } from './Settings'
import { Toolbar } from './Toolbar'

/** Its part of the Settings window. */
export function RecordSettings() {
  return <Settings />
}

/** Its button(s) in the top bar: Record, and Go live once streaming is set up. */
export function RecordToolbar() {
  return <Toolbar />
}
