// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- ndi
  {
    id: 'ndi',
    title: 'help.ndi.title',
    body: 'help.ndi.body',
    also: 'ndi camera webcam capture card hdmi video background behind words vmix obs tricaster switcher network send receive input output key alpha',
    proOnly: true
  }
]
