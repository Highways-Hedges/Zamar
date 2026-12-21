// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- preacher
  { id: 'preacher', title: 'help.preacher.title', body: 'help.preacher.body', also: 'pastor sermon pulpit speaker minister phone remote verse verses list scripture send paste email timer clock', proOnly: true }
]
