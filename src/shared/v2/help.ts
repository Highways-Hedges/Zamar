// Help pages for version 2 features. help.ts adds them after the version 1 pages.
// Each feature adds its own entries here; the words go in that feature's words file.

import type { HelpTopic } from '../help'

export const V2_HELP_TOPICS: HelpTopic[] = [
  // ---- preacher
  { id: 'preacher', title: 'help.preacher.title', body: 'help.preacher.body', also: 'pastor sermon pulpit speaker minister phone remote verse verses list scripture send paste email timer clock', proOnly: true },
  // ---- control
  {
    id: 'control',
    title: 'help.control.title',
    body: 'help.control.body',
    also: 'stream deck streamdeck elgato companion bitfocus midi pedal foot pad keyboard osc touchosc qlab lighting desk console api http url button hotkey',
    proOnly: true
  },
  // ---- starter
  { id: 'starter', title: 'help.starter.title', body: 'help.starter.body', also: 'starter pack free backgrounds motion moving loop video countdown pre-service welcome christmas easter' },
  // ---- backrow
  { id: 'backrow', title: 'help.backrow.title', body: 'help.backrow.body', also: 'back row readable font size text too small distance far eyesight room' },
  { id: 'patterns', title: 'help.patterns.title', body: 'help.patterns.body', also: 'test pattern focus keystone colour color bars grey gray brightness contrast overscan edges cut off aspect ratio circle' },
  // ---- ndi
  {
    id: 'ndi',
    title: 'help.ndi.title',
    body: 'help.ndi.body',
    also: 'ndi camera webcam capture card hdmi video background behind words vmix obs tricaster switcher network send receive input output key alpha',
    proOnly: true
  },
  // ---- pco
  { id: 'pco', title: 'help.pco.title', body: 'help.pco.body', also: 'planning center pco services plan import token ccli order of service rundown', proOnly: true },
  // ---- sync
  { id: 'share', title: 'help.share.title', body: 'help.share.body', also: 'share sync dropbox onedrive google drive icloud network folder office second computer two computers', proOnly: true }
]
