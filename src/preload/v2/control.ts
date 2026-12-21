import type { ControlApi, ControlStatus } from '../../shared/v2/control'
import { call, listen } from './call'

export const controlApi: ControlApi = {
  status: () => call('v2:control:status'),
  set: (patch) => call('v2:control:set', patch),
  newKey: () => call('v2:control:setNewKey'),
  learn: (button, trigger) => call('v2:control:setLearn', button, trigger),
  midi: (button) => call('v2:control:midi', button),
  copy: (text) => call('v2:control:copy', text),
  onStatus: (cb) => listen<ControlStatus>('v2:control:status', cb)
}
