import type { NdiApi } from '../../shared/v2/ndi'
import { call, listen } from './call'

export const ndiApi: NdiApi = {
  status: () => call('v2:ndi:status'),
  setOut: (patch) => call('v2:ndi:setOut', patch),
  recheck: () => call('v2:ndi:recheck'),
  setCamera: (patch) => call('v2:ndi:setCamera', patch),
  download: () => call('v2:ndi:download'),
  onStatus: (cb) => listen('v2:ndi:status', cb)
}
