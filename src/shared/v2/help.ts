// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- control
  {
    id: 'control',
    title: 'help.control.title',
    body: 'help.control.body',
    also: 'stream deck streamdeck elgato companion bitfocus midi pedal foot pad keyboard osc touchosc qlab lighting desk console api http url button hotkey',
    proOnly: true
  }
]
