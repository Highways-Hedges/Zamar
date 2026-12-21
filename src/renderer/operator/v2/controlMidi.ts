// MIDI control in the main window: a pad, key or foot pedal runs a Zamar action.
// Web MIDI lives in the window (not the main process), so this listens here and
// hands each mapped press to the main process. It keeps working while the
// window is behind other windows. Devices plugged in later are picked up.

import { MidiReader, sameTrigger, type ControlStatus, type MidiMap, type MidiTrigger } from '../../../shared/v2/control'

export interface MidiSnapshot {
  /** The church turned MIDI control on. */
  on: boolean
  /** This computer can use MIDI at all. */
  supported: boolean
  /** MIDI could not be opened (refused, or the system has no MIDI). */
  failed: boolean
  devices: string[]
  /** The last press seen, so Settings can show that a device is working. */
  lastPress: MidiTrigger | null
  /** A button is waiting for its press. */
  learning: string | null
}

let access: MIDIAccess | null = null
let opening = false
let maps: MidiMap[] = []
let learnFor: { button: string; done: (t: MidiTrigger) => void } | null = null
const reader = new MidiReader()
const listeners = new Set<() => void>()
let snap: MidiSnapshot = { on: false, supported: true, failed: false, devices: [], lastPress: null, learning: null }

function update(patch: Partial<MidiSnapshot>): void {
  snap = { ...snap, ...patch }
  for (const l of listeners) l()
}

export function midiSnapshot(): MidiSnapshot {
  return snap
}

export function subscribeMidi(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** The next press goes to this button instead of running anything. */
export function learnMidi(button: string, done: (t: MidiTrigger) => void): void {
  learnFor = { button, done }
  update({ learning: button })
}

export function cancelLearn(): void {
  learnFor = null
  update({ learning: null })
}

function onMessage(e: MIDIMessageEvent): void {
  if (!e.data) return
  const press = reader.read(e.data)
  if (!press) return
  if (learnFor) {
    const l = learnFor
    learnFor = null
    update({ lastPress: press, learning: null })
    l.done(press)
    return
  }
  update({ lastPress: press })
  const m = maps.find((x) => sameTrigger(x.trigger, press))
  if (m) void window.zamar.v2.control.midi(m.button).catch(() => undefined)
}

function attach(): void {
  if (!access) return
  const names: string[] = []
  access.inputs.forEach((input) => {
    input.onmidimessage = onMessage
    if (input.state === 'connected') names.push(input.name || input.manufacturer || 'MIDI')
  })
  update({ devices: names })
}

async function open(): Promise<void> {
  if (access || opening) return
  if (typeof navigator.requestMIDIAccess !== 'function') return update({ supported: false })
  opening = true
  try {
    const a = await navigator.requestMIDIAccess({ sysex: false })
    // Turned off while the system was asking.
    if (!snap.on) return
    access = a
    // Plugged in or pulled out: listen to whatever is there now.
    access.onstatechange = () => attach()
    attach()
    update({ failed: false })
  } catch {
    update({ failed: true, devices: [] })
  } finally {
    opening = false
  }
}

function close(): void {
  if (access) {
    access.onstatechange = null
    access.inputs.forEach((input) => {
      input.onmidimessage = null
    })
  }
  access = null
  learnFor = null
  update({ devices: [], learning: null, failed: false })
}

function apply(s: ControlStatus): void {
  maps = s.settings.midi.maps
  const on = s.settings.midi.on
  if (on !== snap.on) update({ on })
  if (on) void open()
  else close()
}

/** Called once when the main window starts. Never throws: MIDI must not stop the window from opening. */
export function startMidiControl(): void {
  try {
    const api = window.zamar.v2.control
    void api.status().then(apply, () => undefined)
    api.onStatus(apply)
  } catch {
    // no MIDI control on this computer
  }
}
