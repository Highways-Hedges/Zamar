import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { ProjectorApi, ProjectorFrame } from '../shared/types'

const api: ProjectorApi = {
  onFrame: (cb) => {
    const fn = (_e: IpcRendererEvent, f: ProjectorFrame) => cb(f)
    ipcRenderer.on('projector:frame', fn)
    return () => ipcRenderer.removeListener('projector:frame', fn)
  },
  ready: () => ipcRenderer.send('projector:ready'),
  slow: () => ipcRenderer.send('projector:slow')
}

contextBridge.exposeInMainWorld('zamarProjector', api)
