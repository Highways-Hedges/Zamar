import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { BrowserState, BrowserToolbarApi } from '../shared/types'

const api: BrowserToolbarApi = {
  go: (text) => ipcRenderer.send('browser:go', text),
  back: () => ipcRenderer.send('browser:back'),
  forward: () => ipcRenderer.send('browser:forward'),
  reload: () => ipcRenderer.send('browser:reload'),
  usePicture: () => ipcRenderer.send('browser:use'),
  onState: (cb) => {
    const fn = (_e: IpcRendererEvent, s: BrowserState) => cb(s)
    ipcRenderer.on('browser:state', fn)
    return () => ipcRenderer.removeListener('browser:state', fn)
  }
}

contextBridge.exposeInMainWorld('zamarBrowser', api)
// Light, dark or high contrast, like the main window.
contextBridge.exposeInMainWorld('zamarBrowserLook', ipcRenderer.sendSync('look:shown') as string)
// The chosen language's words, so the toolbar is translated like the main window.
contextBridge.exposeInMainWorld('zamarBrowserWords', (ipcRenderer.sendSync('language:current') as { words?: unknown } | null)?.words ?? null)
