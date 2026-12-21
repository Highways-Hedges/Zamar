// The hidden recorder page: it talks to the main process only on rec: channels.

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const OK = /^rec:\w+$/

contextBridge.exposeInMainWorld('zamarRecorder', {
  send: (channel: string, ...args: unknown[]) => {
    if (OK.test(channel)) ipcRenderer.send(channel, ...args)
  },
  on: (channel: string, cb: (...args: unknown[]) => void) => {
    if (!OK.test(channel)) return () => {}
    const fn = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...args)
    ipcRenderer.on(channel, fn)
    return () => ipcRenderer.removeListener(channel, fn)
  }
})
