import type { BrowserToolbarApi, ProjectorApi, ZamarApi } from '../shared/types'

declare global {
  interface Window {
    zamar: ZamarApi
    zamarProjector: ProjectorApi
    zamarBrowser: BrowserToolbarApi
  }
}
