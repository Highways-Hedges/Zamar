// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- starter
  { id: 'starter', title: 'help.starter.title', body: 'help.starter.body', also: 'starter pack free backgrounds motion moving loop video countdown pre-service welcome christmas easter' },
  // ---- backrow
  { id: 'backrow', title: 'help.backrow.title', body: 'help.backrow.body', also: 'back row readable font size text too small distance far eyesight room' },
  { id: 'patterns', title: 'help.patterns.title', body: 'help.patterns.body', also: 'test pattern focus keystone colour color bars grey gray brightness contrast overscan edges cut off aspect ratio circle' }
]
