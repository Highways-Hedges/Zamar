// window.zamar.v2: the version 2 features, one part each.

import type { BackrowApi } from './backrow'
import type { ControlApi } from './control'
import type { NdiApi } from './ndi'
import type { PcoApi } from './pco'
import type { PreacherApi } from './preacher'
import type { StarterApi } from './starter'
import type { SyncApi } from './sync'

export interface V2Api {
  ndi: NdiApi
  control: ControlApi
  pco: PcoApi
  sync: SyncApi
  preacher: PreacherApi
  starter: StarterApi
  backrow: BackrowApi
}
