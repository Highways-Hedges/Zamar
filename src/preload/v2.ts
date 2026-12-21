// The version 2 part of window.zamar, built from one file per feature.

import type { V2Api } from '../shared/v2/api'
import { backrowApi } from './v2/backrow'
import { controlApi } from './v2/control'
import { ndiApi } from './v2/ndi'
import { pcoApi } from './v2/pco'
import { preacherApi } from './v2/preacher'
import { starterApi } from './v2/starter'
import { syncApi } from './v2/sync'

export const v2Api: V2Api = {
  ndi: ndiApi,
  control: controlApi,
  pco: pcoApi,
  sync: syncApi,
  preacher: preacherApi,
  starter: starterApi,
  backrow: backrowApi
}
