import type { BrowserToolbarApi, ProjectorApi, StageApi, ZamarApi } from '../shared/types'

declare global {
  interface Window {
    zamar: ZamarApi
    zamarProjector: ProjectorApi
    zamarBrowser: BrowserToolbarApi
    zamarStage: StageApi
  }
}
