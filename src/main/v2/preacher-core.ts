// The preacher's remote and verse lists, without Electron, so tests can run them:
// the saved verse lists, what the preacher's phone sees and may do, and the
// on/off switch with its PIN and QR code.

import os from 'node:os'
import { randomBytes } from 'node:crypto'
import type { ParsedRef } from '../../shared/reference'
import { localAddresses, type RemoteLink } from '../../shared/remote'
import { slideText } from '../../shared/remote'
import type { LiveState } from '../../shared/types'
import type { OverlayState } from '../../shared/safety'
import {
  cleanRef,
  DEFAULT_PREACHER_PORT,
  MAX_VERSES,
  parseVerseList,
  preacherMayMove,
  sameRef,
  type PreacherCommand,
  type PreacherEvent,
  type PreacherSettingsSaved,
  type PreacherStatus,
  type PreacherVerse,
  type PreacherView,
  type VerseAddResult,
  type VerseListState
} from '../../shared/v2/preacher'
import { newPin, newToken } from '../remote/server'
import { qrRows } from '../remote/manager'
import { PreacherServer, type PreacherHost } from './preacher-server'

// ---------------------------------------------------------------- verse lists, one per service

type Saved = Record<string, PreacherVerse[]>

export class VerseLists {
  private lists: Saved = {}
  private asked: { serviceId: number; id: string } | null = null

  constructor(
    load: () => unknown,
    private save: (v: Saved) => void
  ) {
    const raw = load()
    if (raw && typeof raw === 'object') {
      for (const [k, list] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^\d+$/.test(k) || !Array.isArray(list)) continue
        const clean: PreacherVerse[] = []
        for (const v of list as Record<string, unknown>[]) {
          const ref = cleanRef(v?.ref)
          if (ref && typeof v.id === 'string' && typeof v.label === 'string') clean.push({ id: v.id, ref, label: v.label.slice(0, 80), from: v.from === 'operator' ? 'operator' : 'preacher' })
        }
        if (clean.length) this.lists[k] = clean.slice(0, MAX_VERSES)
      }
    }
  }

  list(serviceId: number | null): PreacherVerse[] {
    return serviceId == null ? [] : (this.lists[String(serviceId)] ?? [])
  }

  state(serviceId: number | null): VerseListState {
    const asked = this.asked && this.asked.serviceId === serviceId && this.list(serviceId).some((v) => v.id === this.asked!.id) ? this.asked.id : null
    return { serviceId, verses: this.list(serviceId), askedId: asked }
  }

  /** Add what was typed, skipping verses already on the list. exists() checks the verses are really in the Bible. */
  add(serviceId: number | null, text: string, from: PreacherVerse['from'], exists: (ref: ParsedRef) => boolean = () => true): VerseAddResult {
    const parsed = parseVerseList(text)
    const result: VerseAddResult = { added: 0, already: 0, notUnderstood: [...parsed.notUnderstood] }
    if (serviceId == null) {
      result.notUnderstood.push(...parsed.refs.map((r) => r.text))
      return result
    }
    const list = [...this.list(serviceId)]
    for (const r of parsed.refs) {
      if (!exists(r.ref)) {
        result.notUnderstood.push(r.text)
        continue
      }
      if (list.some((v) => sameRef(v.ref, r.ref))) {
        result.already++
        continue
      }
      if (list.length >= MAX_VERSES) {
        result.notUnderstood.push(r.text)
        continue
      }
      list.push({ id: randomBytes(5).toString('hex'), ref: r.ref, label: r.label, from })
      result.added++
    }
    if (result.added) this.write(serviceId, list)
    return result
  }

  remove(serviceId: number | null, id: string): void {
    if (serviceId == null) return
    this.write(
      serviceId,
      this.list(serviceId).filter((v) => v.id !== id)
    )
  }

  clear(serviceId: number | null): void {
    if (serviceId == null) return
    this.write(serviceId, [])
  }

  /** The preacher tapped a verse: the operator sees it marked. */
  ask(serviceId: number | null, id: string): PreacherVerse | null {
    const v = this.list(serviceId).find((x) => x.id === id)
    if (!v || serviceId == null) return null
    this.asked = { serviceId, id }
    return v
  }

  dismissAsk(): void {
    this.asked = null
  }

  /** Forget the lists of services that were deleted. */
  keepOnly(serviceIds: number[]): void {
    const keep = new Set(serviceIds.map(String))
    const gone = Object.keys(this.lists).filter((k) => !keep.has(k))
    if (!gone.length) return
    for (const k of gone) delete this.lists[k]
    this.save(this.lists)
  }

  private write(serviceId: number, list: PreacherVerse[]): void {
    if (list.length) this.lists[String(serviceId)] = list
    else delete this.lists[String(serviceId)]
    if (this.asked && this.asked.serviceId === serviceId && !list.some((v) => v.id === this.asked!.id)) this.asked = null
    this.save(this.lists)
  }
}

// ---------------------------------------------------------------- what the preacher's phone sees and does

export interface PreacherHostParts {
  live: { state: LiveState; step(delta: number): void }
  overlay(): OverlayState
  verses: VerseLists
  serviceId(): number | null
  listName(): string
  allowSlides(): boolean
  /** The first verses' words, for the preacher's list (empty when no Bible has them). */
  verseText(ref: ParsedRef): string
  exists?(ref: ParsedRef): boolean
  words(): Record<string, string>
  names: () => { picture: string; video: string; sound: string }
  /** The verse list changed. */
  changed(): void
  event(e: PreacherEvent): void
}

export function makePreacherHost(p: PreacherHostParts): Omit<PreacherHost, 'onPhones'> {
  const view = (): PreacherView => {
    const live = p.live.state
    const item = live.item
    const slide = (i: number) => {
      const s = item?.slides[i]
      return s ? { label: s.label, text: slideText(s.content, p.names()) } : null
    }
    const o = p.overlay()
    const sid = p.serviceId()
    const st = p.verses.state(sid)
    return {
      title: item?.title ?? '',
      current: slide(live.index),
      next: slide(live.index + 1),
      index: live.index,
      total: item?.slides.length ?? 0,
      screen: live.black ? 'black' : live.logo ? 'logo' : !item ? 'nothing' : live.clear ? 'clear' : 'slide',
      move: preacherMayMove(live, p.allowSlides()),
      now: Date.now(),
      timer: o.timer ? { startedAt: o.timer.startedAt, length: o.timer.length } : null,
      countdown: o.countdown ? { endsAt: o.countdown.endsAt, label: o.countdown.label } : null,
      verses: st.verses.map((v) => {
        const text = p.verseText(v.ref)
        return { id: v.id, label: v.label, text: text.length > 140 ? text.slice(0, 140) + '…' : text, asked: v.id === st.askedId }
      }),
      listName: p.listName()
    }
  }
  return {
    view,
    words: p.words,
    run(cmd: PreacherCommand): unknown {
      switch (cmd.do) {
        case 'next':
        case 'prev': {
          // Checked here again, at the moment of the press: the operator may have just put a song up.
          if (preacherMayMove(p.live.state, p.allowSlides()) !== 'ok') return { moved: false }
          p.live.step(cmd.do === 'next' ? 1 : -1)
          return { moved: true }
        }
        case 'send': {
          const r = p.verses.add(p.serviceId(), cmd.text, 'preacher', p.exists)
          if (r.added || r.already) p.changed()
          if (r.added) p.event({ kind: 'sent', n: r.added, notUnderstood: r.notUnderstood.length })
          return r
        }
        case 'ask': {
          // Never shown straight away: the operator decides, and the preacher sees it is marked.
          const v = p.verses.ask(p.serviceId(), cmd.id)
          if (v) {
            p.changed()
            p.event({ kind: 'ask', id: v.id, label: v.label })
          }
          return { asked: !!v }
        }
        case 'remove':
          p.verses.remove(p.serviceId(), cmd.id)
          p.changed()
          return null
      }
    }
  }
}

// ---------------------------------------------------------------- on and off, PIN and QR code

export interface PreacherManagerParts {
  load(): Partial<PreacherSettingsSaved>
  save(s: PreacherSettingsSaved): void
  host: Omit<PreacherHost, 'onPhones'>
  onStatus(s: PreacherStatus): void
  interfaces?: () => ReturnType<typeof os.networkInterfaces>
}

export class PreacherManager {
  settings: PreacherSettingsSaved
  private server: PreacherServer
  private problem: PreacherStatus['problem'] = ''

  constructor(private parts: PreacherManagerParts) {
    const saved = parts.load() ?? {}
    this.settings = {
      on: !!saved.on,
      pin: typeof saved.pin === 'string' && /^\d{6}$/.test(saved.pin) ? saved.pin : newPin(),
      token: typeof saved.token === 'string' && saved.token.length >= 24 ? saved.token : newToken(),
      port: Number.isInteger(saved.port) && saved.port! > 1023 && saved.port! < 65526 ? saved.port! : DEFAULT_PREACHER_PORT,
      allowSlides: saved.allowSlides !== false
    }
    this.server = new PreacherServer({ ...parts.host, onPhones: () => parts.onStatus(this.status()) }, this.settings.pin, this.settings.token)
  }

  async resume(): Promise<void> {
    if (this.settings.on) await this.listen()
  }

  private async listen(): Promise<void> {
    try {
      await this.server.start(this.settings.port)
      this.problem = ''
    } catch (e) {
      console.error("Preacher's remote could not start", e)
      this.problem = 'port'
    }
  }

  status(): PreacherStatus {
    const running = this.server.running
    const addresses = running ? localAddresses((this.parts.interfaces ?? os.networkInterfaces)()) : []
    const links: RemoteLink[] = addresses.slice(0, 4).map((a) => {
      const address = `http://${a}:${this.server.port}`
      return { address, qr: qrRows(`${address}/#k=${this.settings.token}`) }
    })
    return {
      on: this.settings.on,
      running,
      problem: this.settings.on ? this.problem || (running && !links.length ? 'no-network' : '') : '',
      port: running ? this.server.port : this.settings.port,
      pin: this.settings.pin,
      links,
      phones: this.server.phones,
      allowSlides: this.settings.allowSlides
    }
  }

  async setOn(on: boolean): Promise<PreacherStatus> {
    this.settings.on = !!on
    this.parts.save(this.settings)
    if (on) await this.listen()
    else {
      await this.server.stop()
      this.problem = ''
    }
    return this.announce()
  }

  newCode(): PreacherStatus {
    this.settings.pin = newPin()
    this.settings.token = newToken()
    this.parts.save(this.settings)
    this.server.setCode(this.settings.pin, this.settings.token)
    return this.announce()
  }

  setAllowSlides(on: boolean): PreacherStatus {
    this.settings.allowSlides = !!on
    this.parts.save(this.settings)
    this.server.push()
    return this.announce()
  }

  private announce(): PreacherStatus {
    const s = this.status()
    this.parts.onStatus(s)
    return s
  }

  push(): void {
    this.server.push()
  }

  pushWords(): void {
    this.server.pushWords()
  }

  stop(): Promise<void> {
    return this.server.stop()
  }
}
