import type { PreacherApi } from '../../shared/v2/preacher'
import { call, listen } from './call'

export const preacherApi: PreacherApi = {
  status: () => call('v2:preacher:status'),
  setOn: (on) => call('v2:preacher:setOn', on),
  newCode: () => call('v2:preacher:newCode'),
  setAllowSlides: (on) => call('v2:preacher:setAllowSlides', on),
  onStatus: (cb) => listen('v2:preacher:status', cb),
  verses: () => call('v2:preacher:verses'),
  addText: (text) => call('v2:preacher:addText', text),
  remove: (id) => call('v2:preacher:remove', id),
  clear: () => call('v2:preacher:clear'),
  dismissAsk: () => call('v2:preacher:dismissAsk'),
  onVerses: (cb) => listen('v2:preacher:verses', cb),
  onEvent: (cb) => listen('v2:preacher:event', cb)
}
