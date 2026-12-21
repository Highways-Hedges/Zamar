import type { StarterApi } from '../../shared/v2/starter'
import { call } from './call'

export const starterApi: StarterApi = {
  status: () => call('v2:starter:status'),
  add: () => call('v2:starter:add'),
  addOne: (file) => call('v2:starter:addOne', file),
  files: () => call('v2:starter:files'),
  countdown: (lookId, minutes, label) => call('v2:starter:countdown', lookId, minutes, label)
}
