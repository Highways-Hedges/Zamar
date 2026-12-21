// The listening feature's calls to the main process, typed.

import type { HeardInput, HeardSuggestion, ListenModelId, ListenSettings, ListenStatus } from '../../../../shared/later/listen'

const later = () => window.zamar.later

export const listenApi = {
  status: () => later().call<ListenStatus>('listen:status'),
  saveSettings: (patch: Partial<ListenSettings>) => later().call<ListenStatus>('listen:saveSettings', patch),
  download: (model?: ListenModelId) => later().call<ListenStatus>('listen:download', model),
  cancelDownload: () => later().call<ListenStatus>('listen:cancelDownload'),
  removePack: (model: ListenModelId) => later().call<ListenStatus>('listen:removePack', model),
  loadPack: (model: ListenModelId) => later().call<{ files: Record<string, Uint8Array>; runtime: Uint8Array }>('listen:loadPack', model),
  askMic: () => later().call<boolean>('listen:askMic'),
  heard: (input: HeardInput) => later().call<HeardSuggestion[]>('listen:heard', input),
  onStatus: (cb: (s: ListenStatus) => void) => later().on<ListenStatus>('listen:status', cb)
}
