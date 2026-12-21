// Small helpers the version 2 preload parts share.

import { ipcRenderer, type IpcRendererEvent } from 'electron'

export const call = (ch: string, ...args: unknown[]) => ipcRenderer.invoke(ch, ...args)

export function listen<T>(ch: string, cb: (v: T) => void): () => void {
  const fn = (_e: IpcRendererEvent, v: T) => cb(v)
  ipcRenderer.on(ch, fn)
  return () => ipcRenderer.removeListener(ch, fn)
}
