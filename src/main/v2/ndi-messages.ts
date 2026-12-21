// Messages between the main process and the NDI worker thread.

import type { NdiSourceId } from '../../shared/v2/ndi'

export type ToWorker =
  | { type: 'open'; libPath: string }
  | { type: 'start'; id: NdiSourceId; name: string; alpha: boolean }
  | { type: 'end'; id: NdiSourceId }
  | { type: 'frame'; id: NdiSourceId; width: number; height: number; data: ArrayBuffer }
  | { type: 'close' }

export type FromWorker =
  | { type: 'opened'; version: string }
  | { type: 'sent'; id: NdiSourceId }
  | { type: 'receivers'; id: NdiSourceId; n: number }
  | { type: 'error'; during: string; message: string }
  | { type: 'closed' }
