// Control by OSC over UDP, for lighting desks, QLab, TouchOSC and Companion's
// Generic OSC module: /zamar/next, /zamar/slide 3, /zamar/black 1 and so on.
// OSC has no passwords, so by default only this computer may send; the church
// can allow other computers in the building. Bad packets are dropped quietly.

import dgram from 'node:dgram'
import { isLocalAddress } from '../../shared/remote'
import { oscPath, parseControl, type ArgValue, type ControlAction, type ControlState } from '../../shared/v2/control'
import { decodeOsc, encodeOsc, MAX_PACKET, type OscArg } from './osc'

export interface OscControlHost {
  run(a: ControlAction): void
  state(): ControlState
}

/** The state as OSC messages: /zamar/state/slide 3, /zamar/state/black 0, /zamar/state/title "Amazing Grace"… */
export function stateMessages(s: ControlState): Buffer[] {
  const out: Buffer[] = []
  for (const [k, v] of Object.entries(s)) {
    const arg: OscArg = typeof v === 'boolean' ? (v ? 1 : 0) : v === null ? '' : (v as number | string)
    out.push(encodeOsc(`/zamar/state/${k}`, [arg]))
  }
  return out
}

/** At most this many state replies a second, so Zamar can never be used to flood the network. */
const REPLIES_PER_SECOND = 20

export class OscControlServer {
  private socket: dgram.Socket | null = null
  private replies = { count: 0, second: 0 }
  private feedback: { host: string; port: number } | null = null
  private pushTimer: NodeJS.Timeout | null = null
  port = 0
  localOnly = true
  problem: '' | 'in-use' | 'failed' = ''

  constructor(private host: OscControlHost) {}

  get running(): boolean {
    return !!this.socket
  }

  async start(port: number, localOnly: boolean): Promise<boolean> {
    await this.stop()
    this.localOnly = localOnly
    this.problem = ''
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: false })
    return new Promise((resolve) => {
      const failed = (e: NodeJS.ErrnoException) => {
        this.problem = e.code === 'EADDRINUSE' || e.code === 'EACCES' ? 'in-use' : 'failed'
        try {
          socket.close()
        } catch {
          // already closed
        }
        resolve(false)
      }
      socket.once('error', failed)
      socket.on('message', (msg, rinfo) => this.receive(msg, rinfo))
      socket.bind(port, localOnly ? '127.0.0.1' : '0.0.0.0', () => {
        socket.off('error', failed)
        // A later network error must never stop Zamar.
        socket.on('error', (e) => console.error('Zamar OSC:', e.message))
        this.socket = socket
        this.port = socket.address().port
        resolve(true)
      })
    })
  }

  async stop(): Promise<void> {
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.pushTimer = null
    const socket = this.socket
    this.socket = null
    if (!socket) return
    await new Promise<void>((resolve) => {
      try {
        socket.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }

  /** Where to send what is showing after each change, or null for nowhere. */
  setFeedback(target: { host: string; port: number } | null): void {
    this.feedback = target && target.host ? target : null
  }

  /** The screen changed: tell the feedback address (a moment later, so a burst of changes sends once). */
  push(): void {
    if (!this.socket || !this.feedback || this.pushTimer) return
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null
      if (this.feedback) this.sendState(this.feedback.host, this.feedback.port)
    }, 30)
  }

  private sendState(host: string, port: number): void {
    const socket = this.socket
    if (!socket) return
    const second = Math.floor(Date.now() / 1000)
    if (this.replies.second !== second) this.replies = { count: 0, second }
    if (++this.replies.count > REPLIES_PER_SECOND) return
    try {
      for (const m of stateMessages(this.host.state())) socket.send(m, port, host, () => undefined)
    } catch {
      // the other end is gone; nothing to do
    }
  }

  /** Handle one packet. Public so tests can hand packets in directly. */
  receive(msg: Buffer, rinfo: { address: string; port: number }): void {
    try {
      if (msg.length > MAX_PACKET) return
      if (this.localOnly ? !/^(127\.|::1$|::ffff:127\.)/.test(rinfo.address) : !isLocalAddress(rinfo.address)) return
      for (const m of decodeOsc(msg)) {
        const path = oscPath(m.address)
        if (!path) continue
        const args: ArgValue[] = m.args.map((a) => (a instanceof Uint8Array ? null : a))
        const parsed = parseControl(path, args)
        if (parsed === null || parsed === 'ignore') continue
        if (parsed === 'state') this.sendState(rinfo.address, rinfo.port)
        else this.host.run(parsed)
      }
    } catch {
      // Not OSC, or not valid: dropped.
    }
  }
}
