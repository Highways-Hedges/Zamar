// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- pco
  { id: 'pco', title: 'help.pco.title', body: 'help.pco.body', also: 'planning center pco services plan import token ccli order of service rundown', proOnly: true },
  // ---- sync
  { id: 'share', title: 'help.share.title', body: 'help.share.body', also: 'share sync dropbox onedrive google drive icloud network folder office second computer two computers', proOnly: true }
]
