import type { PcoApi } from '../../shared/v2/pco'
import { call } from './call'

export const pcoApi: PcoApi = {
  status: () => call('v2:pco:status'),
  connect: (appId, secret) => call('v2:pco:connect', appId, secret),
  disconnect: () => call('v2:pco:disconnect'),
  serviceTypes: () => call('v2:pco:serviceTypes'),
  plans: (serviceTypeId) => call('v2:pco:plans', serviceTypeId),
  preview: (serviceTypeId, planId, bibleId) => call('v2:pco:preview', serviceTypeId, planId, bibleId),
  commit: (previewId, chosen) => call('v2:pco:commit', previewId, chosen)
}
