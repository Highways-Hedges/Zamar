// The NDI worker thread: loads NDI, owns the senders, and does the sending, so the
// main process (and with it the big screen's controls) never waits for NDI.
// The main process hands each frame over without copying; the worker keeps the last
// one to send again once a second while the picture stands still, so receivers
// do not think the source has gone.

import { parentPort } from 'node:worker_threads'
import { NDI_HEARTBEAT_MS, unpremultiply, type NdiSourceId } from '../../shared/v2/ndi'
import { openNdi, type NdiLibrary, type NdiSender } from './ndi-native'
import type { ToWorker } from './ndi-messages'

const port = parentPort!
let ndi: NdiLibrary | null = null

interface Held {
  sender: NdiSender
  alpha: boolean
  last: { px: Uint8Array; width: number; height: number } | null
  lastAt: number
  receivers: number
}
const held = new Map<NdiSourceId, Held>()

const post = (m: unknown) => port.postMessage(m)
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function send(h: Held): void {
  if (!h.last) return
  h.sender.send(h.last.px, h.last.width, h.last.height, h.alpha)
  h.lastAt = Date.now()
}

port.on('message', async (m: ToWorker) => {
  try {
    if (m.type === 'open') {
      ndi = await openNdi(m.libPath)
      post({ type: 'opened', version: ndi.version })
    } else if (m.type === 'start') {
      if (!ndi || held.has(m.id)) return
      held.set(m.id, { sender: ndi.sender(m.name), alpha: m.alpha, last: null, lastAt: 0, receivers: -2 })
    } else if (m.type === 'end') {
      held.get(m.id)?.sender.close()
      held.delete(m.id)
    } else if (m.type === 'frame') {
      const h = held.get(m.id)
      if (h) {
        const px = new Uint8Array(m.data)
        if (h.alpha) unpremultiply(px)
        h.last = { px, width: m.width, height: m.height }
        send(h)
      }
      post({ type: 'sent', id: m.id })
    } else if (m.type === 'close') {
      for (const h of held.values()) h.sender.close()
      held.clear()
      ndi?.close()
      ndi = null
      post({ type: 'closed' })
    }
  } catch (e) {
    if (m.type === 'frame') post({ type: 'sent', id: m.id })
    post({ type: 'error', during: m.type, message: message(e) })
  }
})

// Send the standing picture again, and tell the main process who is watching.
setInterval(() => {
  const now = Date.now()
  for (const [id, h] of held) {
    try {
      if (h.last && now - h.lastAt >= NDI_HEARTBEAT_MS) send(h)
      const n = h.sender.connections()
      if (n !== h.receivers) {
        h.receivers = n
        post({ type: 'receivers', id, n })
      }
    } catch (e) {
      post({ type: 'error', during: 'heartbeat', message: message(e) })
    }
  }
}, 250)
