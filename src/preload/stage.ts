import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { StageApi, StageFrame } from '../shared/types'

const api: StageApi = {
  onFrame: (cb) => {
    const fn = (_e: IpcRendererEvent, f: StageFrame) => cb(f)
    ipcRenderer.on('stage:frame', fn)
    return () => ipcRenderer.removeListener('stage:frame', fn)
  },
  ready: () => ipcRenderer.send('stage:ready')
}

contextBridge.exposeInMainWorld('zamarStage', api)
