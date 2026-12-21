import type { ShareStatus, SyncApi } from '../../shared/v2/sync'
import { call, listen } from './call'

export const syncApi: SyncApi = {
  status: () => call('v2:sync:status'),
  choose: () => call('v2:sync:choose'),
  turnOff: () => call('v2:sync:turnOff'),
  now: () => call('v2:sync:now'),
  onStatus: (cb) => listen<ShareStatus>('v2:sync:status', cb),
  onChanged: (cb) => listen<number>('v2:sync:changed', () => cb())
}
