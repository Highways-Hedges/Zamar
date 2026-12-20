// Turns the phone remote on and off and tells Settings what to show.

import os from 'node:os'
import qrcode from 'qrcode-generator'
import { DEFAULT_REMOTE_PORT, localAddresses, type RemoteLink, type RemoteSettings, type RemoteStatus } from '../../shared/remote'
import { newPin, newToken, RemoteServer, type RemoteHost } from './server'

export interface ManagerParts {
  load(): Partial<RemoteSettings>
  save(s: RemoteSettings): void
  host: Omit<RemoteHost, 'onPhones'>
  onStatus(s: RemoteStatus): void
  /** For tests. */
  interfaces?: () => ReturnType<typeof os.networkInterfaces>
}

/** QR code rows for a short piece of text: '1' is a dark square. */
export function qrRows(text: string): string[] {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (qr.isDark(r, c) ? '1' : '0')).join(''))
}

export class RemoteManager {
  private settings: RemoteSettings
  private server: RemoteServer
  private problem: RemoteStatus['problem'] = ''

  constructor(private parts: ManagerParts) {
    const saved = parts.load()
    this.settings = {
      on: !!saved.on,
      pin: typeof saved.pin === 'string' && /^\d{6}$/.test(saved.pin) ? saved.pin : newPin(),
      token: typeof saved.token === 'string' && saved.token.length >= 24 ? saved.token : newToken(),
      port: Number.isInteger(saved.port) && saved.port! > 1023 && saved.port! < 65526 ? saved.port! : DEFAULT_REMOTE_PORT
    }
    this.server = new RemoteServer({ ...parts.host, onPhones: () => parts.onStatus(this.status()) }, this.settings.pin, this.settings.token)
  }

  /** Start the remote if the church left it on. */
  async resume(): Promise<void> {
    if (this.settings.on) await this.listen()
  }

  private async listen(): Promise<void> {
    try {
      await this.server.start(this.settings.port)
      this.problem = ''
    } catch (e) {
      console.error('Phone remote could not start', e)
      this.problem = 'port'
    }
  }

  status(): RemoteStatus {
    const running = this.server.running
    const addresses = running ? localAddresses((this.parts.interfaces ?? os.networkInterfaces)()) : []
    const links: RemoteLink[] = addresses.slice(0, 4).map((a) => {
      const address = `http://${a}:${this.server.port}`
      return { address, qr: qrRows(`${address}/#k=${this.settings.token}`) }
    })
    return {
      on: this.settings.on,
      running,
      problem: this.settings.on ? (this.problem || (running && !links.length ? 'no-network' : '')) : '',
      port: running ? this.server.port : this.settings.port,
      pin: this.settings.pin,
      links,
      phones: this.server.phones
    }
  }

  async setOn(on: boolean): Promise<RemoteStatus> {
    this.settings.on = !!on
    this.parts.save(this.settings)
    if (on) await this.listen()
    else {
      await this.server.stop()
      this.problem = ''
    }
    return this.announce()
  }

  newCode(): RemoteStatus {
    this.settings.pin = newPin()
    this.settings.token = newToken()
    this.parts.save(this.settings)
    this.server.setCode(this.settings.pin, this.settings.token)
    return this.announce()
  }

  private announce(): RemoteStatus {
    const s = this.status()
    this.parts.onStatus(s)
    return s
  }

  /** The screen or the list changed. */
  push(): void {
    this.server.push()
  }

  /** Simple, Pro or the language changed. */
  pushWords(): void {
    this.server.pushWords()
  }

  stop(): Promise<void> {
    return this.server.stop()
  }
}
