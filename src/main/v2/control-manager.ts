// Turns Stream Deck / Companion (web), OSC and MIDI control on and off, keeps
// the settings, and tells Settings what is happening. No Electron here.

import os from 'node:os'
import { randomBytes } from 'node:crypto'
import { localAddresses } from '../../shared/remote'
import {
  actionName,
  cleanSettings,
  learnMap,
  parseControl,
  patchSettings,
  type ControlAction,
  type ControlButton,
  type ControlPatch,
  type ControlSettings,
  type ControlStatus,
  type MidiTrigger
} from '../../shared/v2/control'
import type { ControlHost } from './control-host'
import { HttpControlServer } from './control-http'
import { OscControlServer } from './control-osc'

export interface ControlManagerParts {
  load(): unknown
  save(s: ControlSettings): void
  host: ControlHost
  onStatus(s: ControlStatus): void
  /** For tests: the computer's network addresses. */
  interfaces?: () => ReturnType<typeof os.networkInterfaces>
}

export function newControlKey(): string {
  return randomBytes(24).toString('base64url')
}

export class ControlManager {
  settings: ControlSettings
  readonly http: HttpControlServer
  readonly osc: OscControlServer
  private last: ControlStatus['last'] = null

  constructor(private parts: ControlManagerParts) {
    this.settings = cleanSettings(parts.load(), newControlKey)
    // Save at once so the key shown today is the key that works tomorrow.
    parts.save(this.settings)
    const via = (from: 'http' | 'osc') => ({ run: (a: ControlAction) => this.run(from, a), state: () => parts.host.state() })
    this.http = new HttpControlServer(via('http'), () => this.settings.key, () => this.addresses())
    this.osc = new OscControlServer(via('osc'))
  }

  private addresses(): string[] {
    return localAddresses((this.parts.interfaces ?? os.networkInterfaces)())
  }

  /** Start whatever the church left turned on. Never throws. */
  async resume(): Promise<void> {
    await this.restartHttp()
    await this.restartOsc()
  }

  private async restartHttp(): Promise<void> {
    try {
      const h = this.settings.http
      if (h.on) await this.http.start(h.port, h.lan)
      else {
        await this.http.stop()
        this.http.problem = ''
      }
    } catch (e) {
      console.error('Zamar: web control could not start', e)
      this.http.problem = 'failed'
    }
  }

  private async restartOsc(): Promise<void> {
    try {
      const o = this.settings.osc
      this.osc.setFeedback(o.feedbackHost ? { host: o.feedbackHost, port: o.feedbackPort } : null)
      if (o.on) await this.osc.start(o.port, o.localOnly)
      else {
        await this.osc.stop()
        this.osc.problem = ''
      }
    } catch (e) {
      console.error('Zamar: OSC control could not start', e)
      this.osc.problem = 'failed'
    }
  }

  status(): ControlStatus {
    const s = this.settings
    const lan = this.addresses()
    return {
      settings: s,
      http: {
        running: this.http.running,
        problem: s.http.on ? this.http.problem : '',
        port: this.http.running ? this.http.port : s.http.port,
        addresses: s.http.lan ? ['127.0.0.1', ...lan] : ['127.0.0.1']
      },
      osc: {
        running: this.osc.running,
        problem: s.osc.on ? this.osc.problem : '',
        port: this.osc.running ? this.osc.port : s.osc.port,
        addresses: s.osc.localOnly ? ['127.0.0.1'] : ['127.0.0.1', ...lan]
      },
      last: this.last
    }
  }

  private announce(): ControlStatus {
    const st = this.status()
    try {
      this.parts.onStatus(st)
    } catch {
      // the window may be closing
    }
    return st
  }

  async set(patch: ControlPatch): Promise<ControlStatus> {
    const before = this.settings
    this.settings = patchSettings(before, patch ?? {})
    this.parts.save(this.settings)
    const h = (x: ControlSettings) => JSON.stringify(x.http)
    const o = (x: ControlSettings) => JSON.stringify(x.osc)
    if (h(before) !== h(this.settings)) await this.restartHttp()
    if (o(before) !== o(this.settings)) await this.restartOsc()
    return this.announce()
  }

  newKey(): ControlStatus {
    this.settings = { ...this.settings, key: newControlKey() }
    this.parts.save(this.settings)
    this.http.forgetTries()
    return this.announce()
  }

  learn(button: ControlButton, trigger: MidiTrigger | null): ControlStatus {
    const maps = trigger ? learnMap(this.settings.midi.maps, button, trigger) : this.settings.midi.maps.filter((m) => m.button !== button)
    this.settings = cleanSettings({ ...this.settings, midi: { ...this.settings.midi, maps } }, newControlKey)
    this.parts.save(this.settings)
    return this.announce()
  }

  /** A MIDI press arrived in the main window for this button. */
  midi(button: ControlButton): void {
    if (!this.settings.midi.on) return
    const parsed = parseControl(button.split('/'))
    if (parsed && parsed !== 'state' && parsed !== 'ignore') this.run('midi', parsed)
  }

  /** Every action from every device comes through here. A failure never reaches the device's code. */
  run(from: 'http' | 'osc' | 'midi', a: ControlAction): void {
    try {
      this.parts.host.run(a)
    } catch (e) {
      console.error('Zamar: control action failed', e)
    }
    this.last = { from, what: actionName(a), at: Date.now() }
    this.announce()
  }

  /** What is showing changed. */
  push(): void {
    this.osc.push()
  }

  async stop(): Promise<void> {
    await Promise.allSettled([this.http.stop(), this.osc.stop()])
  }
}
