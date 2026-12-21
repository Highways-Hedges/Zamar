// Version 2 "control" feature: run Zamar from a Stream Deck (directly or through
// Bitfocus Companion), a MIDI pad or foot pedal, or anything that sends OSC.
// One list of actions, one parser that turns web addresses, OSC messages and
// MIDI presses into those actions, and the state other devices may ask for.
// Shapes and plain logic only, no Electron, so the tests can check all of it.

import type { LiveState } from '../types'
import { slideText } from '../remote'

// ---------------------------------------------------------------- actions

/** true = on, false = off, 'toggle' = the other way round. */
export type Toggle = boolean | 'toggle'

export type ControlAction =
  | { do: 'next' }
  | { do: 'prev' }
  /** Slide number, counted from 1. */
  | { do: 'slide'; n: number }
  | { do: 'nextItem' }
  | { do: 'prevItem' }
  /** Item number in today's list, counted from 1. */
  | { do: 'item'; n: number }
  | { do: 'black'; on: Toggle }
  | { do: 'clear'; on: Toggle }
  | { do: 'logo'; on: Toggle }
  /** on = paused, off = playing. */
  | { do: 'pause'; on: Toggle }
  | { do: 'restart' }
  /** Start a countdown of this many minutes, or null to take it away. */
  | { do: 'countdown'; minutes: number | null }
  /** Show this message along the bottom, or null to take it away. */
  | { do: 'message'; text: string | null }
  /** Start the talk timer for this many minutes, or null to stop it. */
  | { do: 'timer'; minutes: number | null }

/**
 * What a request or message asked for:
 * an action, 'state' (just tell me what is showing), 'ignore' (a button being let go), or null (not understood).
 */
export type Parsed = ControlAction | 'state' | 'ignore' | null

export type ArgValue = string | number | boolean | null

export const MAX_MESSAGE = 200
export const DEFAULT_COUNTDOWN_MINUTES = 5
export const DEFAULT_TIMER_MINUTES = 30

/** "on", "1", 1, true → true; "off", "0", 0, false → false; "toggle" → 'toggle'; anything else → undefined. */
function toggleOf(v: ArgValue | undefined): Toggle | undefined {
  if (v === undefined || v === null) return 'toggle'
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return Number.isFinite(v) ? v > 0.5 : undefined
  const s = v.trim().toLowerCase()
  if (s === '' || s === 'toggle' || s === 'switch') return 'toggle'
  if (['on', '1', 'true', 'yes', 'show'].includes(s)) return true
  if (['off', '0', 'false', 'no', 'hide'].includes(s)) return false
  return undefined
}

/** A whole number from a value, e.g. "3", 3, 3.0 → 3. Floats are rounded (OSC desks often send 3.0). */
function numberOf(v: ArgValue | undefined): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : undefined
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Math.round(Number(v))
  return undefined
}

/** A button press, or its release? OSC buttons often send 1 when pressed and 0 when let go. */
function released(v: ArgValue | undefined): boolean {
  if (v === undefined || v === null) return false
  if (typeof v === 'boolean') return !v
  if (typeof v === 'number') return v === 0
  return v.trim() === '0' || v.trim().toLowerCase() === 'false'
}

const clampMinutes = (n: number) => Math.max(1, Math.min(600, n))

/**
 * Turn a command into an action. `path` is the address after /api/ or /zamar/,
 * split at "/" (e.g. ['black', 'on'] or ['slide', '3']); `args` are values
 * sent with it (OSC arguments, or ?value= and friends in a web address).
 */
export function parseControl(path: string[], args: ArgValue[] = []): Parsed {
  const parts = path.map((s) => s.trim()).filter(Boolean)
  if (!parts.length || parts.length > 4) return null
  const name = parts[0].toLowerCase().replace(/[-_]/g, '')
  const sub = parts[1]?.toLowerCase()
  // Anything after the command in the address counts as its first value: /slide/3 is the same as /slide 3.
  const rest: ArgValue[] = [...parts.slice(1), ...args]
  const a = rest[0]

  const momentary = (act: ControlAction): Parsed => (parts.length > 1 ? null : released(args[0]) ? 'ignore' : act)
  const toggle = (k: 'black' | 'clear' | 'logo' | 'pause'): Parsed => {
    const on = toggleOf(a)
    return on === undefined ? null : { do: k, on }
  }

  switch (name) {
    case 'state':
    case 'status':
      return parts.length > 1 ? null : 'state'
    case 'next':
    case 'nextslide':
      return momentary({ do: 'next' })
    case 'prev':
    case 'previous':
    case 'back':
    case 'previousslide':
    case 'prevslide':
      return momentary({ do: 'prev' })
    case 'slide':
      if (sub === 'next') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: 'next' }
      if (sub === 'prev' || sub === 'previous') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: 'prev' }
      return slideAt(a)
    case 'nextitem':
      return momentary({ do: 'nextItem' })
    case 'previtem':
    case 'previousitem':
      return momentary({ do: 'prevItem' })
    case 'item':
      if (sub === 'next') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: 'nextItem' }
      if (sub === 'prev' || sub === 'previous') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: 'prevItem' }
      return itemAt(a)
    case 'black':
    case 'blank':
      return toggle('black')
    case 'clear':
    case 'hidewords':
      return toggle('clear')
    case 'logo':
      return toggle('logo')
    case 'pause':
      return toggle('pause')
    case 'play':
      // "play 0" from an OSC button being let go must not pause.
      return parts.length > 1 ? null : released(args[0]) ? 'ignore' : { do: 'pause', on: false }
    case 'playpause':
      return parts.length > 1 ? null : released(args[0]) ? 'ignore' : { do: 'pause', on: 'toggle' }
    case 'restart':
      return momentary({ do: 'restart' })
    case 'countdown':
    case 'timer': {
      const kind = name
      if (sub === 'stop' || sub === 'off' || sub === 'hide') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: kind, minutes: null }
      const v = sub === 'start' ? rest[1] : a
      if (sub === 'start' && parts.length > 3) return null
      if (sub !== 'start' && parts.length > 2) return null
      if (v === undefined || v === null || v === '') return { do: kind, minutes: kind === 'countdown' ? DEFAULT_COUNTDOWN_MINUTES : DEFAULT_TIMER_MINUTES }
      const n = numberOf(v)
      if (n === undefined) return null
      // 0 is a button being let go, never "stop": stopping has its own address.
      if (n <= 0) return 'ignore'
      return { do: kind, minutes: clampMinutes(n) }
    }
    case 'message': {
      if (sub === 'hide' || sub === 'off' || sub === 'stop') return parts.length > 2 ? null : released(args[0]) ? 'ignore' : { do: 'message', text: null }
      const v = sub === 'show' ? rest[1] : a
      if (v === undefined || v === null || typeof v === 'boolean') return null
      if (typeof v === 'number') return released(v) ? 'ignore' : null
      const text = v.replace(/\s+/g, ' ').trim()
      if (!text) return { do: 'message', text: null }
      return { do: 'message', text: text.slice(0, MAX_MESSAGE) }
    }
    default:
      return null
  }
}

function slideAt(v: ArgValue | undefined): Parsed {
  const n = numberOf(v)
  if (n === undefined) return null
  if (n === 0) return 'ignore'
  return n > 0 && n < 10000 ? { do: 'slide', n } : null
}

function itemAt(v: ArgValue | undefined): Parsed {
  const n = numberOf(v)
  if (n === undefined) return null
  if (n === 0) return 'ignore'
  return n > 0 && n < 10000 ? { do: 'item', n } : null
}

/** An OSC address (e.g. /zamar/slide/3) to the path parseControl wants, or null when it is not for Zamar. */
export function oscPath(address: string): string[] | null {
  const parts = address.split('/').filter(Boolean)
  if (parts[0]?.toLowerCase() !== 'zamar') return null
  return parts.slice(1)
}

/** A web address path (e.g. /api/black/on) to the path parseControl wants, or null. */
export function httpPath(pathname: string): string[] | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const parts = decoded.split('/').filter(Boolean)
  if (parts[0]?.toLowerCase() !== 'api') return null
  return parts.slice(1)
}

/** The values a web address carries in its query (?n=3, ?on=1, ?minutes=5, ?text=…). */
export function httpArgs(q: URLSearchParams): ArgValue[] {
  for (const k of ['value', 'n', 'on', 'minutes', 'text']) {
    const v = q.get(k)
    if (v !== null) return [v]
  }
  return []
}

// ---------------------------------------------------------------- the buttons people set up

/** Ready-made commands Settings offers with a "Copy link" button and MIDI "Learn". */
export const CONTROL_BUTTONS = [
  'next',
  'prev',
  'slide/1',
  'item/next',
  'item/prev',
  'black/toggle',
  'clear/toggle',
  'logo/toggle',
  'pause/toggle',
  'restart',
  'countdown/stop',
  'message/hide'
] as const

export type ControlButton = (typeof CONTROL_BUTTONS)[number]

export function isControlButton(s: unknown): s is ControlButton {
  return typeof s === 'string' && (CONTROL_BUTTONS as readonly string[]).includes(s)
}

/** A short name for logs and the "last button pressed" line. */
export function actionName(a: ControlAction): string {
  switch (a.do) {
    case 'slide':
    case 'item':
      return `${a.do} ${a.n}`
    case 'black':
    case 'clear':
    case 'logo':
    case 'pause':
      return `${a.do} ${a.on === 'toggle' ? 'toggle' : a.on ? 'on' : 'off'}`
    case 'countdown':
    case 'timer':
      return a.minutes === null ? `${a.do} stop` : `${a.do} ${a.minutes}`
    case 'message':
      return a.text === null ? 'message hide' : 'message'
    case 'nextItem':
      return 'item next'
    case 'prevItem':
      return 'item prev'
    default:
      return a.do
  }
}

// ---------------------------------------------------------------- state for button feedback

export interface ControlState {
  /** What kind of thing is on screen: song, bible, media, presentation… or '' for nothing. */
  showing: string
  title: string
  /** Slide number counted from 1; 0 when nothing is showing. */
  slide: number
  slides: number
  label: string
  /** The words of the slide, shortened. */
  text: string
  black: boolean
  clear: boolean
  logo: boolean
  /** A video or sound is on screen. */
  media: 'video' | 'audio' | null
  paused: boolean
  /** Today's list. */
  list: string
  /** Position of the showing item in today's list, counted from 1; 0 when it is not from the list. */
  item: number
  items: number
  nextItem: string
  countdown: boolean
  message: boolean
  timer: boolean
}

export interface StateExtra {
  list: string
  listItems: { id: number; title: string }[]
  countdown: boolean
  message: boolean
  timer: boolean
}

export function buildControlState(live: LiveState, extra: StateExtra): ControlState {
  const item = live.item
  const slide = item?.slides[live.index]
  const content = slide?.content
  const pos = live.serviceItemId === null ? -1 : extra.listItems.findIndex((i) => i.id === live.serviceItemId)
  const text = content ? slideText(content, { picture: '', video: '', sound: '' }).replace(/\s+/g, ' ').trim() : ''
  const next = extra.listItems[pos + 1]
  return {
    showing: item ? item.ref.kind : '',
    title: item?.title ?? '',
    slide: item ? live.index + 1 : 0,
    slides: item?.slides.length ?? 0,
    label: slide?.label ?? '',
    text: text.length > 120 ? text.slice(0, 119) + '…' : text,
    black: live.black,
    clear: live.clear,
    logo: live.logo,
    media: content?.kind === 'video' ? 'video' : content?.kind === 'audio' ? 'audio' : null,
    paused: !!live.paused,
    list: extra.list,
    item: pos + 1,
    items: extra.listItems.length,
    nextItem: next?.title ?? '',
    countdown: extra.countdown,
    message: extra.message,
    timer: extra.timer
  }
}

/**
 * Which item of today's list to show next. `pos` is the showing item's place (from 0), or -1.
 * Returns the places to try in order, so an item that cannot be shown is skipped.
 */
export function itemOrder(kind: 'next' | 'prev' | number, pos: number, count: number): number[] {
  if (!count) return []
  if (typeof kind === 'number') return kind >= 1 && kind <= count ? [kind - 1] : []
  if (kind === 'next') {
    const from = pos < 0 ? 0 : pos + 1
    return Array.from({ length: Math.max(0, count - from) }, (_, i) => from + i)
  }
  if (pos < 0) return [0]
  return Array.from({ length: pos }, (_, i) => pos - 1 - i)
}

// ---------------------------------------------------------------- MIDI

export interface MidiTrigger {
  type: 'note' | 'cc' | 'pc'
  /** 0 to 15 (shown as 1 to 16). */
  channel: number
  /** Note, controller or program number, 0 to 127. */
  number: number
}

export interface MidiMap {
  button: ControlButton
  trigger: MidiTrigger
}

export const sameTrigger = (a: MidiTrigger, b: MidiTrigger) => a.type === b.type && a.channel === b.channel && a.number === b.number

/**
 * Remembers the last value of each controller, so a pedal or pad that sends
 * 127 then 0 counts as one press, and a knob turned slowly does not repeat.
 */
export class MidiReader {
  private cc = new Map<number, number>()

  /** A press from raw MIDI bytes, or null for anything that is not one (note off, clock, release…). */
  read(data: ArrayLike<number>): MidiTrigger | null {
    if (!data || data.length < 2) return null
    const status = data[0]
    if (status < 0x80 || status >= 0xf0) return null
    const type = status & 0xf0
    const channel = status & 0x0f
    const n = data[1] & 0x7f
    if (type === 0x90) return data.length >= 3 && (data[2] & 0x7f) > 0 ? { type: 'note', channel, number: n } : null
    if (type === 0xb0) {
      if (data.length < 3) return null
      const key = channel * 128 + n
      const value = data[2] & 0x7f
      const was = this.cc.get(key) ?? 0
      this.cc.set(key, value)
      return value > 63 && was <= 63 ? { type: 'cc', channel, number: n } : null
    }
    if (type === 0xc0) return { type: 'pc', channel, number: n }
    return null
  }
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** 60 → "C4" (middle C, as most keyboards and DAWs name it). */
export function noteName(n: number): string {
  return `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`
}

// ---------------------------------------------------------------- settings and status

export const DEFAULT_HTTP_PORT = 4812
/** UDP, so it never meets the phone remote (TCP 4810) or the livestream page (TCP 4826). */
export const DEFAULT_OSC_PORT = 4813

/** Saved in the library settings under 'v2.control'. */
export interface ControlSettings {
  /** The secret every web request must carry. */
  key: string
  http: { on: boolean; port: number; lan: boolean }
  osc: {
    on: boolean
    port: number
    /** Only accept messages from this computer (e.g. Companion running here). */
    localOnly: boolean
    /** Send what is showing to this address after every change ('' = do not). */
    feedbackHost: string
    feedbackPort: number
  }
  midi: { on: boolean; maps: MidiMap[] }
}

/** What Settings may change (everything except the key, which only "New key" makes). */
export type ControlPatch = {
  http?: Partial<ControlSettings['http']>
  osc?: Partial<ControlSettings['osc']>
  midi?: { on?: boolean }
}

export interface ControlStatus {
  settings: ControlSettings
  http: { running: boolean; problem: '' | 'in-use' | 'failed'; port: number; addresses: string[] }
  osc: { running: boolean; problem: '' | 'in-use' | 'failed'; port: number; addresses: string[] }
  /** The last thing a device asked for, so setting up a button shows it worked. */
  last: { from: 'http' | 'osc' | 'midi'; what: string; at: number } | null
}

const validPort = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 1024 && v <= 65535 ? v : fallback)

/** A host name or address to send OSC feedback to: letters, digits, dots, dashes and colons only. */
export function cleanHost(v: unknown): string {
  return typeof v === 'string' && /^[a-zA-Z0-9.:-]{1,253}$/.test(v.trim()) ? v.trim() : ''
}

export function validKey(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{24,128}$/.test(v)
}

function cleanTrigger(v: unknown): MidiTrigger | null {
  if (!v || typeof v !== 'object') return null
  const t = v as Record<string, unknown>
  const int = (x: unknown, max: number) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null)
  const channel = int(t.channel, 15)
  const number = int(t.number, 127)
  if ((t.type !== 'note' && t.type !== 'cc' && t.type !== 'pc') || channel === null || number === null) return null
  return { type: t.type, channel, number }
}

/** Tidy saved or sent settings; anything missing or wrong gets the safe default (everything off). */
export function cleanSettings(raw: unknown, newKey: () => string): ControlSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Record<string, unknown> | undefined>
  const http = r.http ?? {}
  const osc = r.osc ?? {}
  const midi = r.midi ?? {}
  const maps: MidiMap[] = []
  if (Array.isArray(midi.maps)) {
    for (const m of midi.maps.slice(0, 64) as unknown[]) {
      const button = (m as { button?: unknown })?.button
      const trigger = cleanTrigger((m as { trigger?: unknown })?.trigger)
      if (!isControlButton(button) || !trigger) continue
      // One button per action and one action per press.
      if (maps.some((x) => x.button === button || sameTrigger(x.trigger, trigger))) continue
      maps.push({ button, trigger })
    }
  }
  return {
    key: validKey((raw as { key?: unknown } | null)?.key) ? (raw as { key: string }).key : newKey(),
    http: { on: http.on === true, port: validPort(http.port, DEFAULT_HTTP_PORT), lan: http.lan === true },
    osc: {
      on: osc.on === true,
      port: validPort(osc.port, DEFAULT_OSC_PORT),
      localOnly: osc.localOnly !== false,
      feedbackHost: cleanHost(osc.feedbackHost),
      feedbackPort: validPort(osc.feedbackPort, 4814)
    },
    midi: { on: midi.on === true, maps }
  }
}

/** Apply a change from Settings. */
export function patchSettings(cur: ControlSettings, p: ControlPatch): ControlSettings {
  const next: ControlSettings = JSON.parse(JSON.stringify(cur))
  if (p.http) {
    if (typeof p.http.on === 'boolean') next.http.on = p.http.on
    if (typeof p.http.lan === 'boolean') next.http.lan = p.http.lan
    if (p.http.port !== undefined) next.http.port = validPort(p.http.port, cur.http.port)
  }
  if (p.osc) {
    if (typeof p.osc.on === 'boolean') next.osc.on = p.osc.on
    if (typeof p.osc.localOnly === 'boolean') next.osc.localOnly = p.osc.localOnly
    if (p.osc.port !== undefined) next.osc.port = validPort(p.osc.port, cur.osc.port)
    if (p.osc.feedbackHost !== undefined) next.osc.feedbackHost = cleanHost(p.osc.feedbackHost)
    if (p.osc.feedbackPort !== undefined) next.osc.feedbackPort = validPort(p.osc.feedbackPort, cur.osc.feedbackPort)
  }
  if (p.midi && typeof p.midi.on === 'boolean') next.midi.on = p.midi.on
  return next
}

/** Learn: this press now runs this button; any other button using the same press lets go of it. */
export function learnMap(maps: MidiMap[], button: ControlButton, trigger: MidiTrigger): MidiMap[] {
  return [...maps.filter((m) => m.button !== button && !sameTrigger(m.trigger, trigger)), { button, trigger }]
}

/** The web address for one button, ready to paste into a Stream Deck or Companion. */
export function buttonUrl(host: string, port: number, button: string, key: string): string {
  return `http://${host}:${port}/api/${button}?key=${encodeURIComponent(key)}`
}

/** What the main window may ask of this feature (window.zamar.v2.control). */
export interface ControlApi {
  status(): Promise<ControlStatus>
  set(patch: ControlPatch): Promise<ControlStatus>
  /** Make a new key; every Stream Deck button must be copied again. */
  newKey(): Promise<ControlStatus>
  /** Save a MIDI press for a button (or null to forget it). */
  learn(button: ControlButton, trigger: MidiTrigger | null): Promise<ControlStatus>
  /** A MIDI press arrived for this button: run it. */
  midi(button: ControlButton): Promise<void>
  /** Put a link or the key on the clipboard. */
  copy(text: string): Promise<void>
  onStatus(cb: (s: ControlStatus) => void): () => void
}
