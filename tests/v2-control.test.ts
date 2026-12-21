import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import dgram from 'node:dgram'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong } from '../src/main/songs'
import { addServiceItem, createService } from '../src/main/services'
import { BibleStore } from '../src/main/bibles'
import { LiveController } from '../src/main/live'
import { OverlayController } from '../src/main/safety/overlay'
import { makeControlHost } from '../src/main/v2/control-host'
import { HttpControlServer } from '../src/main/v2/control-http'
import { OscControlServer, stateMessages } from '../src/main/v2/control-osc'
import { ControlManager } from '../src/main/v2/control-manager'
import { decodeOsc, encodeBundle, encodeOsc, OscError } from '../src/main/v2/osc'
import {
  buildControlState,
  buttonUrl,
  cleanSettings,
  CONTROL_BUTTONS,
  httpArgs,
  httpPath,
  itemOrder,
  learnMap,
  MidiReader,
  noteName,
  oscPath,
  parseControl,
  patchSettings,
  type ControlAction,
  type ControlSettings,
  type ControlState
} from '../src/shared/v2/control'
import { DEFAULT_LOGO, DEFAULT_THEME, type LiveState } from '../src/shared/types'

const KEY = 'K'.repeat(32)
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-control-'))

// ---------------------------------------------------------------- parser

describe('control: commands', () => {
  const p = (s: string, ...args: (string | number | boolean | null)[]) => parseControl(s.split('/'), args)

  it('understands slide and list movement', () => {
    expect(p('next')).toEqual({ do: 'next' })
    expect(p('NEXT')).toEqual({ do: 'next' })
    expect(p('next_slide')).toEqual({ do: 'next' })
    expect(p('prev')).toEqual({ do: 'prev' })
    expect(p('previous')).toEqual({ do: 'prev' })
    expect(p('back')).toEqual({ do: 'prev' })
    expect(p('slide/next')).toEqual({ do: 'next' })
    expect(p('slide/prev')).toEqual({ do: 'prev' })
    expect(p('slide/3')).toEqual({ do: 'slide', n: 3 })
    expect(p('slide', 3)).toEqual({ do: 'slide', n: 3 })
    expect(p('slide', 3.0)).toEqual({ do: 'slide', n: 3 })
    expect(p('slide', '4')).toEqual({ do: 'slide', n: 4 })
    expect(p('item/next')).toEqual({ do: 'nextItem' })
    expect(p('nextitem')).toEqual({ do: 'nextItem' })
    expect(p('item/prev')).toEqual({ do: 'prevItem' })
    expect(p('item/previous')).toEqual({ do: 'prevItem' })
    expect(p('item/2')).toEqual({ do: 'item', n: 2 })
    expect(p('item', 2)).toEqual({ do: 'item', n: 2 })
  })

  it('switches the screen on, off or the other way', () => {
    expect(p('black')).toEqual({ do: 'black', on: 'toggle' })
    expect(p('black/on')).toEqual({ do: 'black', on: true })
    expect(p('black/off')).toEqual({ do: 'black', on: false })
    expect(p('black/toggle')).toEqual({ do: 'black', on: 'toggle' })
    expect(p('black', 1)).toEqual({ do: 'black', on: true })
    expect(p('black', 0)).toEqual({ do: 'black', on: false })
    expect(p('black', 1.0)).toEqual({ do: 'black', on: true })
    expect(p('black', 0.0)).toEqual({ do: 'black', on: false })
    expect(p('black', true)).toEqual({ do: 'black', on: true })
    expect(p('black', 'false')).toEqual({ do: 'black', on: false })
    expect(p('blank', 'on')).toEqual({ do: 'black', on: true })
    expect(p('clear/on')).toEqual({ do: 'clear', on: true })
    expect(p('hidewords')).toEqual({ do: 'clear', on: 'toggle' })
    expect(p('hide-words', 1)).toEqual({ do: 'clear', on: true })
    expect(p('logo/off')).toEqual({ do: 'logo', on: false })
    expect(p('black/maybe')).toBeNull()
  })

  it('pauses, plays and restarts', () => {
    expect(p('pause')).toEqual({ do: 'pause', on: 'toggle' })
    expect(p('pause', 1)).toEqual({ do: 'pause', on: true })
    expect(p('pause/toggle')).toEqual({ do: 'pause', on: 'toggle' })
    expect(p('play')).toEqual({ do: 'pause', on: false })
    expect(p('playpause')).toEqual({ do: 'pause', on: 'toggle' })
    expect(p('restart')).toEqual({ do: 'restart' })
  })

  it('treats a button being let go as nothing', () => {
    // TouchOSC push buttons send 1 when pressed and 0 when let go.
    expect(p('next', 1)).toEqual({ do: 'next' })
    expect(p('next', 0)).toBe('ignore')
    expect(p('next', 0.0)).toBe('ignore')
    expect(p('prev', false)).toBe('ignore')
    expect(p('restart', 0)).toBe('ignore')
    expect(p('item/next', 0)).toBe('ignore')
    expect(p('play', 0)).toBe('ignore')
    expect(p('slide', 0)).toBe('ignore')
    expect(p('countdown', 0)).toBe('ignore')
    expect(p('countdown/stop', 0)).toBe('ignore')
    expect(p('message/hide', 0)).toBe('ignore')
    expect(p('message', 0)).toBe('ignore')
  })

  it('starts and stops the countdown, message and timer', () => {
    expect(p('countdown')).toEqual({ do: 'countdown', minutes: 5 })
    expect(p('countdown/10')).toEqual({ do: 'countdown', minutes: 10 })
    expect(p('countdown', 3)).toEqual({ do: 'countdown', minutes: 3 })
    expect(p('countdown/start', 7)).toEqual({ do: 'countdown', minutes: 7 })
    expect(p('countdown/start/8')).toEqual({ do: 'countdown', minutes: 8 })
    expect(p('countdown', 99999)).toEqual({ do: 'countdown', minutes: 600 })
    expect(p('countdown/stop')).toEqual({ do: 'countdown', minutes: null })
    expect(p('countdown/soon')).toBeNull()
    expect(p('timer')).toEqual({ do: 'timer', minutes: 30 })
    expect(p('timer/45')).toEqual({ do: 'timer', minutes: 45 })
    expect(p('timer/stop')).toEqual({ do: 'timer', minutes: null })
    expect(p('message', 'Car  ABC 123 ')).toEqual({ do: 'message', text: 'Car ABC 123' })
    expect(p('message/show', 'Hello')).toEqual({ do: 'message', text: 'Hello' })
    expect(p('message/Hello there')).toEqual({ do: 'message', text: 'Hello there' })
    expect(p('message', '')).toEqual({ do: 'message', text: null })
    expect(p('message/hide')).toEqual({ do: 'message', text: null })
    expect(p('message', 'x'.repeat(500))).toEqual({ do: 'message', text: 'x'.repeat(200) })
    expect(p('message')).toBeNull()
  })

  it('asks for the state', () => {
    expect(p('state')).toBe('state')
    expect(p('status')).toBe('state')
    expect(p('state/now')).toBeNull()
  })

  it('refuses what it does not know', () => {
    expect(parseControl([])).toBeNull()
    expect(p('explode')).toBeNull()
    expect(p('next/now')).toBeNull()
    expect(p('slide')).toBeNull()
    expect(p('slide', 'two')).toBeNull()
    expect(p('slide', -1)).toBeNull()
    expect(p('slide', 100000)).toBeNull()
    expect(p('slide', Number.NaN)).toBeNull()
    expect(p('item', 'x')).toBeNull()
    expect(p('a/b/c/d/e')).toBeNull()
  })

  it('reads web addresses and OSC addresses', () => {
    expect(httpPath('/api/black/on')).toEqual(['black', 'on'])
    expect(httpPath('/API/next/')).toEqual(['next'])
    expect(httpPath('/api/message/Hello%20there')).toEqual(['message', 'Hello there'])
    expect(httpPath('/other/next')).toBeNull()
    expect(httpPath('/api/%E0%A4%A')).toBeNull()
    expect(oscPath('/zamar/slide/3')).toEqual(['slide', '3'])
    expect(oscPath('/Zamar/next')).toEqual(['next'])
    expect(oscPath('/propresenter/next')).toBeNull()
    expect(httpArgs(new URLSearchParams('n=3&key=x'))).toEqual(['3'])
    expect(httpArgs(new URLSearchParams('text=Hi'))).toEqual(['Hi'])
    expect(httpArgs(new URLSearchParams('key=x'))).toEqual([])
  })

  it('every ready-made button is a valid command', () => {
    for (const b of CONTROL_BUTTONS) {
      const r = parseControl(b.split('/'))
      expect(r, b).not.toBeNull()
      expect(r, b).not.toBe('ignore')
      expect(r, b).not.toBe('state')
    }
  })

  it('makes copyable links', () => {
    expect(buttonUrl('127.0.0.1', 4812, 'black/toggle', 'ab_c-1')).toBe('http://127.0.0.1:4812/api/black/toggle?key=ab_c-1')
  })

  it('orders today’s list for next and previous', () => {
    expect(itemOrder('next', -1, 3)).toEqual([0, 1, 2])
    expect(itemOrder('next', 0, 3)).toEqual([1, 2])
    expect(itemOrder('next', 2, 3)).toEqual([])
    expect(itemOrder('prev', 2, 3)).toEqual([1, 0])
    expect(itemOrder('prev', 0, 3)).toEqual([])
    expect(itemOrder('prev', -1, 3)).toEqual([0])
    expect(itemOrder(2, -1, 3)).toEqual([1])
    expect(itemOrder(4, -1, 3)).toEqual([])
    expect(itemOrder('next', -1, 0)).toEqual([])
  })
})

// ---------------------------------------------------------------- OSC codec

describe('control: OSC packets', () => {
  it('round-trips messages with whole numbers, decimals and words', () => {
    const buf = encodeOsc('/zamar/slide', [3, 1.5, 'hello', true, false, null, -7])
    expect(buf.length % 4).toBe(0)
    expect(decodeOsc(buf)).toEqual([{ address: '/zamar/slide', args: [3, 1.5, 'hello', true, false, null, -7] }])
  })

  it('matches the OSC 1.0 byte layout', () => {
    // From the OSC 1.0 specification: "/oscillator/4/frequency" ,f 440.0
    const buf = encodeOsc('/oscillator/4/frequency', [440.5])
    expect(buf.toString('hex')).toBe('2f6f7363696c6c61746f722f342f6672657175656e6379' + '00' + '2c660000' + '43dc4000')
    expect(encodeOsc('/a', []).toString('hex')).toBe('2f6100002c000000')
  })

  it('reads a message with no type tags', () => {
    expect(decodeOsc(Buffer.from('/zamar/next\0', 'binary'))).toEqual([{ address: '/zamar/next', args: [] }])
  })

  it('reads doubles, 64-bit numbers, blobs and arrays', () => {
    const parts = [
      Buffer.from('/x\0\0', 'binary'),
      Buffer.from(',dhb[i]\0', 'binary'),
      (() => {
        const b = Buffer.alloc(8)
        b.writeDoubleBE(2.25)
        return b
      })(),
      (() => {
        const b = Buffer.alloc(8)
        b.writeBigInt64BE(42n)
        return b
      })(),
      Buffer.from([0, 0, 0, 3, 1, 2, 3, 0]),
      Buffer.from([0, 0, 0, 9])
    ]
    const [m] = decodeOsc(Buffer.concat(parts))
    expect(m.args[0]).toBe(2.25)
    expect(m.args[1]).toBe(42)
    expect(Array.from(m.args[2] as Uint8Array)).toEqual([1, 2, 3])
    expect(m.args[3]).toBe(9)
  })

  it('opens bundles, nested ones too', () => {
    const inner = encodeBundle([encodeOsc('/zamar/black', [1])])
    const outer = encodeBundle([encodeOsc('/zamar/next'), inner, encodeOsc('/zamar/slide', [2])])
    expect(decodeOsc(outer)).toEqual([
      { address: '/zamar/next', args: [] },
      { address: '/zamar/black', args: [1] },
      { address: '/zamar/slide', args: [2] }
    ])
    expect(decodeOsc(encodeBundle([]))).toEqual([])
  })

  it('throws on broken packets instead of guessing', () => {
    const bad: Buffer[] = [
      Buffer.alloc(0),
      Buffer.from('/ab'), // not a multiple of four
      Buffer.from('/abc'), // no end to the address
      Buffer.from('abc\0'), // not an address
      Buffer.from('/a\0\0x\0\0\0'), // tags without a comma
      Buffer.from('/a\0\0,i\0\0'), // number missing
      Buffer.from('/a\0\0,z\0\0'), // unknown type
      Buffer.from('/a\0\0,s\0\0abcd'), // string not ended
      Buffer.concat([Buffer.from('/a\0\0,b\0\0'), Buffer.from([0x7f, 0, 0, 0])]), // blob far too big
      Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(4)]), // time tag cut short
      Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8), Buffer.from([0, 0, 0, 64])]), // element bigger than the packet
      Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8), Buffer.from([0xff, 0xff, 0xff, 0xfc])]), // negative size
      Buffer.concat([Buffer.from('#bundlx\0'), Buffer.alloc(8)]),
      Buffer.alloc(9000, 0x2f) // far too big
    ]
    for (const b of bad) expect(() => decodeOsc(b), b.toString('hex').slice(0, 40)).toThrow(OscError)
    // Bundles inside bundles inside bundles… stop somewhere.
    let deep = encodeOsc('/zamar/next')
    for (let i = 0; i < 10; i++) deep = encodeBundle([deep])
    expect(() => decodeOsc(deep)).toThrow(OscError)
    // Hundreds of messages in one packet are not a person pressing a button.
    expect(() => decodeOsc(encodeBundle(Array.from({ length: 100 }, () => encodeOsc('/zamar/next'))))).toThrow(OscError)
  })

  it('survives random bytes', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    for (let i = 0; i < 2000; i++) {
      const b = Buffer.from(Array.from({ length: 4 * Math.floor(rnd() * 16) }, () => Math.floor(rnd() * 256)))
      if (rnd() < 0.5 && b.length > 8) b.write('/zamar/', 0, 'binary')
      try {
        decodeOsc(b)
      } catch (e) {
        expect(e).toBeInstanceOf(OscError)
      }
    }
  })
})

// ---------------------------------------------------------------- MIDI

describe('control: MIDI presses', () => {
  it('reads notes, controllers and program changes', () => {
    const r = new MidiReader()
    expect(r.read([0x90, 60, 100])).toEqual({ type: 'note', channel: 0, number: 60 })
    expect(r.read([0x80, 60, 0])).toBeNull()
    expect(r.read([0x95, 61, 0])).toBeNull() // note on with no force = note off
    expect(r.read([0x9f, 36, 1])).toEqual({ type: 'note', channel: 15, number: 36 })
    expect(r.read([0xc2, 4])).toEqual({ type: 'pc', channel: 2, number: 4 })
    expect(r.read([0xf8])).toBeNull() // clock
    expect(r.read([0xfe])).toBeNull() // active sensing
    expect(r.read([0xe0, 0, 64])).toBeNull() // pitch bend
    expect(r.read([])).toBeNull()
  })

  it('counts a sustain pedal or a slowly turned knob as one press', () => {
    const r = new MidiReader()
    expect(r.read([0xb0, 64, 127])).toEqual({ type: 'cc', channel: 0, number: 64 })
    expect(r.read([0xb0, 64, 127])).toBeNull()
    expect(r.read([0xb0, 64, 0])).toBeNull()
    expect(r.read([0xb0, 64, 127])).toEqual({ type: 'cc', channel: 0, number: 64 })
    const knob = [10, 40, 63, 64, 80, 127, 90, 70].map((v) => r.read([0xb1, 7, v]))
    expect(knob.filter(Boolean)).toHaveLength(1)
  })

  it('names notes like keyboards do', () => {
    expect(noteName(60)).toBe('C4')
    expect(noteName(61)).toBe('C#4')
    expect(noteName(0)).toBe('C-1')
  })

  it('learns one press per action and one action per press', () => {
    const a = { type: 'note' as const, channel: 0, number: 60 }
    const b = { type: 'cc' as const, channel: 0, number: 64 }
    let maps = learnMap([], 'next', a)
    maps = learnMap(maps, 'prev', b)
    expect(maps).toHaveLength(2)
    maps = learnMap(maps, 'next', b)
    expect(maps).toEqual([{ button: 'next', trigger: b }])
  })
})

// ---------------------------------------------------------------- settings

describe('control: settings', () => {
  it('starts with everything off and a new key', () => {
    const s = cleanSettings(null, () => 'n'.repeat(32))
    expect(s.http).toEqual({ on: false, port: 4812, lan: false })
    expect(s.osc.on).toBe(false)
    expect(s.osc.port).toBe(4813)
    expect(s.osc.localOnly).toBe(true)
    expect(s.midi).toEqual({ on: false, maps: [] })
    expect(s.key).toBe('n'.repeat(32))
  })

  it('throws away bad saved values', () => {
    const s = cleanSettings(
      {
        key: 'short',
        http: { on: 'yes', port: 80, lan: 1 },
        osc: { on: true, port: 70000, localOnly: false, feedbackHost: 'bad host!', feedbackPort: 9000 },
        midi: {
          on: true,
          maps: [
            { button: 'next', trigger: { type: 'note', channel: 0, number: 60 } },
            { button: 'next', trigger: { type: 'note', channel: 0, number: 61 } },
            { button: 'explode', trigger: { type: 'note', channel: 0, number: 62 } },
            { button: 'prev', trigger: { type: 'note', channel: 16, number: 1 } },
            { button: 'restart', trigger: { type: 'note', channel: 0, number: 60 } },
            'junk'
          ]
        }
      },
      () => 'n'.repeat(32)
    )
    expect(s.key).toBe('n'.repeat(32))
    expect(s.http).toEqual({ on: false, port: 4812, lan: false })
    expect(s.osc).toEqual({ on: true, port: 4813, localOnly: false, feedbackHost: '', feedbackPort: 9000 })
    expect(s.midi.maps).toEqual([{ button: 'next', trigger: { type: 'note', channel: 0, number: 60 } }])
  })

  it('applies changes from Settings without touching the key', () => {
    const s = cleanSettings({ key: KEY }, () => 'x')
    const next = patchSettings(s, { http: { on: true, port: 5000 }, osc: { feedbackHost: ' 10.0.0.9 ', port: 5 }, midi: { on: true } })
    expect(next.key).toBe(KEY)
    expect(next.http).toEqual({ on: true, port: 5000, lan: false })
    expect(next.osc.feedbackHost).toBe('10.0.0.9')
    expect(next.osc.port).toBe(4813)
    expect(next.midi.on).toBe(true)
    expect(s.http.on).toBe(false)
  })
})

// ---------------------------------------------------------------- the host: real library, real live controller

function setup(logoFile: string | null = null) {
  const dir = tmp()
  const db = new DatabaseSync(':memory:')
  migrate(db)
  const song = (title: string, lyrics: string) => saveSong(db, { title, author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2, lyrics })
  const a = song('Amazing Grace', '[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\n[Verse 2]\nTwas grace that taught my heart to fear\nAnd grace my fears relieved\n\n[Verse 3]\nThrough many dangers toils and snares\nI have already come')
  const b = song('Be Thou My Vision', '[Verse 1]\nBe thou my vision O Lord of my heart\nNaught be all else to me save that thou art')
  const c = song('Come Thou Fount', '[Verse 1]\nCome thou fount of every blessing\nTune my heart to sing thy grace')
  const service = createService(db, 'Sunday')
  addServiceItem(db, service.id, { kind: 'song', songId: a.id }, a.title)
  // A song that was deleted: the list still has it, but it cannot be shown, so it is skipped.
  addServiceItem(db, service.id, { kind: 'song', songId: 99999 }, 'Gone')
  addServiceItem(db, service.id, { kind: 'song', songId: b.id }, b.title)
  const items = addServiceItem(db, service.id, { kind: 'song', songId: c.id }, c.title)
  const live = new LiveController(path.join(dir, 'live.json'))
  const overlay = new OverlayController(null, () => undefined, () => 1_000_000)
  const host = makeControlHost({
    db,
    bibles: new BibleStore(path.join(dir, 'none'), path.join(dir, 'none2')),
    live,
    theme: () => DEFAULT_THEME,
    logo: () => ({ ...DEFAULT_LOGO, file: logoFile }),
    overlay,
    countdownLabel: () => 'Service starts in',
    serviceId: () => service.id,
    now: () => 1_000_000
  })
  return { db, live, host, overlay, items }
}

describe('control: actions on the real screen state', () => {
  it('walks through today’s list, skipping what cannot be shown', () => {
    const { host, live, items } = setup()
    expect(host.state().showing).toBe('')
    host.run({ do: 'nextItem' })
    expect(live.state.item?.title).toBe('Amazing Grace')
    expect(live.state.serviceItemId).toBe(items[0].id)
    host.run({ do: 'nextItem' })
    expect(live.state.item?.title).toBe('Be Thou My Vision')
    host.run({ do: 'nextItem' })
    expect(live.state.item?.title).toBe('Come Thou Fount')
    host.run({ do: 'nextItem' }) // the end: stays
    expect(live.state.item?.title).toBe('Come Thou Fount')
    host.run({ do: 'prevItem' })
    expect(live.state.item?.title).toBe('Be Thou My Vision')
    host.run({ do: 'prevItem' })
    expect(live.state.item?.title).toBe('Amazing Grace')
    host.run({ do: 'item', n: 4 })
    expect(live.state.item?.title).toBe('Come Thou Fount')
    host.run({ do: 'item', n: 2 }) // the deleted song: nothing changes
    expect(live.state.item?.title).toBe('Come Thou Fount')
    host.run({ do: 'item', n: 9 })
    expect(live.state.item?.title).toBe('Come Thou Fount')
  })

  it('moves between slides and reports slide n of m', () => {
    const { host, live } = setup()
    host.run({ do: 'item', n: 1 })
    host.run({ do: 'next' })
    expect(live.state.index).toBe(1)
    host.run({ do: 'slide', n: 3 })
    expect(live.state.index).toBe(2)
    host.run({ do: 'slide', n: 50 })
    expect(live.state.index).toBe(2)
    host.run({ do: 'prev' })
    const s = host.state()
    expect(s).toMatchObject({ showing: 'song', title: 'Amazing Grace', slide: 2, slides: 3, label: 'V2', item: 1, items: 4, list: 'Sunday', nextItem: 'Gone' })
    expect(s.text).toContain('Twas grace')
  })

  it('switches black, hide words and logo', () => {
    const { host, live } = setup()
    host.run({ do: 'item', n: 1 })
    host.run({ do: 'black', on: 'toggle' })
    expect(live.state.black).toBe(true)
    host.run({ do: 'black', on: 'toggle' })
    expect(live.state.black).toBe(false)
    host.run({ do: 'black', on: true })
    host.run({ do: 'black', on: true })
    expect(live.state.black).toBe(true)
    host.run({ do: 'clear', on: 'toggle' })
    expect(live.state.clear).toBe(true)
    // No logo added: the logo screen never shows.
    host.run({ do: 'logo', on: 'toggle' })
    expect(live.state.logo).toBe(false)
    const withLogo = setup('logo.png')
    withLogo.host.run({ do: 'logo', on: 'toggle' })
    expect(withLogo.live.state.logo).toBe(true)
    withLogo.host.run({ do: 'logo', on: 'toggle' })
    expect(withLogo.live.state.logo).toBe(false)
  })

  it('pauses only a video or sound', () => {
    const { host, live } = setup()
    host.run({ do: 'item', n: 1 })
    host.run({ do: 'pause', on: true })
    expect(live.state.paused).toBeFalsy()
    const restart = live.state.restart ?? 0
    host.run({ do: 'restart' })
    expect(live.state.restart).toBe(restart + 1)
  })

  it('starts and stops the countdown, message and timer', () => {
    const { host, overlay } = setup()
    host.run({ do: 'countdown', minutes: 5 })
    expect(overlay.state.countdown).toEqual({ endsAt: 1_000_000 + 300_000, label: 'Service starts in', place: 'full' })
    host.run({ do: 'message', text: 'Car ABC 123' })
    expect(overlay.state.banner).toEqual({ text: 'Car ABC 123', place: 'bottom', until: null })
    host.run({ do: 'timer', minutes: 30 })
    expect(overlay.state.timer).toEqual({ startedAt: 1_000_000, length: 1_800_000 })
    expect(host.state()).toMatchObject({ countdown: true, message: true, timer: true })
    host.run({ do: 'countdown', minutes: null })
    host.run({ do: 'message', text: null })
    host.run({ do: 'timer', minutes: null })
    expect(overlay.state).toEqual({ countdown: null, banner: null, timer: null })
    overlay.stop()
  })

  it('builds the state from nothing on screen', () => {
    const live: LiveState = { item: null, index: 0, black: false, clear: false, logo: false, serviceItemId: null }
    expect(buildControlState(live, { list: '', listItems: [], countdown: false, message: false, timer: false })).toMatchObject({ showing: '', slide: 0, slides: 0, item: 0, media: null })
  })
})

// ---------------------------------------------------------------- web server

class FakeHost {
  runs: ControlAction[] = []
  run(a: ControlAction) {
    this.runs.push(a)
  }
  state(): ControlState {
    return buildControlState({ item: null, index: 0, black: this.runs.some((r) => r.do === 'black'), clear: false, logo: false, serviceItemId: null }, { list: 'Sunday', listItems: [], countdown: false, message: false, timer: false })
  }
}

let servers: { stop(): Promise<void> }[] = []
afterEach(async () => {
  await Promise.all(servers.map((s) => s.stop()))
  servers = []
})

function request(port: number, p: string, opts: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method: opts.method ?? 'GET', headers: { Host: `127.0.0.1:${port}`, ...(opts.headers ?? {}) } }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let json: Record<string, unknown> = {}
        try {
          json = JSON.parse(text)
        } catch {
          // not JSON
        }
        resolve({ status: res.statusCode ?? 0, json })
      })
    })
    req.on('error', reject)
    if (opts.body) req.write(opts.body)
    req.end()
  })
}

async function startHttp(host = new FakeHost(), lan = false, addresses: string[] = []) {
  const server = new HttpControlServer(host, () => KEY, () => addresses)
  servers.push(server)
  expect(await server.start(0, lan)).toBe(true)
  return { server, host, port: server.port }
}

describe('control: web links', () => {
  it('listens only on this computer unless other computers are allowed', async () => {
    const { server } = await startHttp()
    expect(server.running).toBe(true)
    const local = new HttpControlServer(new FakeHost(), () => KEY)
    servers.push(local)
    await local.start(0, false)
    // Reaching it by a network address fails: it is bound to 127.0.0.1 only.
    const lanAddress = Object.values(os.networkInterfaces())
      .flat()
      .find((a) => a && a.family === 'IPv4' && !a.internal)?.address
    if (lanAddress) {
      const reached = await new Promise<boolean>((resolve) => {
        const sock = net.connect({ host: lanAddress, port: local.port }, () => {
          sock.destroy()
          resolve(true)
        })
        sock.on('error', () => resolve(false))
      })
      expect(reached).toBe(false)
    }
  })

  it('always needs the key, even from this computer', async () => {
    const { port, host } = await startHttp()
    expect((await request(port, '/api/next')).status).toBe(401)
    expect((await request(port, '/api/next?key=wrong')).status).toBe(401)
    expect((await request(port, '/api/next?key=' + KEY.slice(0, -1))).status).toBe(401)
    expect((await request(port, '/api/state')).status).toBe(401)
    expect(host.runs).toEqual([])
    expect((await request(port, '/api/next?key=' + KEY)).status).toBe(200)
    expect((await request(port, '/api/next', { headers: { 'X-Zamar-Key': KEY } })).status).toBe(200)
    expect((await request(port, '/api/next', { headers: { Authorization: 'Bearer ' + KEY } })).status).toBe(200)
    expect(host.runs).toEqual([{ do: 'next' }, { do: 'next' }, { do: 'next' }])
  })

  it('refuses made-up host names, web pages and other methods', async () => {
    const { port, host } = await startHttp()
    const q = '/api/black?key=' + KEY
    expect((await request(port, q, { headers: { Host: 'evil.example.com' } })).status).toBe(403)
    expect((await request(port, q, { headers: { Host: `evil.example.com:${port}` } })).status).toBe(403)
    expect((await request(port, q, { headers: { Host: `127.0.0.1:${port + 1}` } })).status).toBe(403)
    expect((await request(port, q, { headers: { Host: `localhost:${port}` } })).status).toBe(200)
    // A script on a web page always says where it comes from.
    expect((await request(port, q, { headers: { Origin: 'https://evil.example.com' } })).status).toBe(403)
    expect((await request(port, q, { headers: { Origin: 'null' } })).status).toBe(403)
    expect((await request(port, q, { method: 'PUT' })).status).toBe(405)
    expect((await request(port, q, { method: 'OPTIONS' })).status).toBe(405)
    expect(host.runs).toEqual([{ do: 'black', on: 'toggle' }])
  })

  it('accepts network addresses only when other computers are allowed', async () => {
    const lan = await startHttp(new FakeHost(), true, ['192.168.1.20'])
    expect((await request(lan.port, '/api/state?key=' + KEY, { headers: { Host: `192.168.1.20:${lan.port}` } })).status).toBe(200)
    expect((await request(lan.port, '/api/state?key=' + KEY, { headers: { Host: `192.168.1.99:${lan.port}` } })).status).toBe(403)
    const local = await startHttp(new FakeHost(), false, ['192.168.1.20'])
    expect((await request(local.port, '/api/state?key=' + KEY, { headers: { Host: `192.168.1.20:${local.port}` } })).status).toBe(403)
  })

  it('runs the right action for each address and answers with the state', async () => {
    const { port, host } = await startHttp()
    const k = 'key=' + KEY
    const ok = async (p: string, opts = {}) => {
      const r = await request(port, p, opts)
      expect(r.status, p).toBe(200)
      return r.json
    }
    await ok(`/api/prev?${k}`)
    await ok(`/api/slide/3?${k}`)
    await ok(`/api/slide?n=4&${k}`)
    await ok(`/api/item/next?${k}`)
    await ok(`/api/item/2?${k}`)
    await ok(`/api/black/on?${k}`)
    await ok(`/api/clear?on=0&${k}`)
    await ok(`/api/logo/toggle?${k}`)
    await ok(`/api/playpause?${k}`)
    await ok(`/api/restart?${k}`)
    await ok(`/api/countdown/5?${k}`)
    await ok(`/api/countdown/stop?${k}`)
    await ok(`/api/message?text=Car%20ABC&${k}`)
    await ok(`/api/message/hide?${k}`)
    await ok(`/api/timer/30?${k}`)
    await ok(`/api/slide/3?${k}`, { method: 'POST' })
    await ok(`/api/slide?${k}`, { method: 'POST', body: '{"n":5}', headers: { 'Content-Type': 'application/json' } })
    await ok(`/api/black?${k}`, { method: 'POST', body: 'on=0', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
    await ok(`/api/message?${k}`, { method: 'POST', body: 'Hello', headers: { 'Content-Type': 'text/plain' } })
    expect(host.runs).toEqual([
      { do: 'prev' },
      { do: 'slide', n: 3 },
      { do: 'slide', n: 4 },
      { do: 'nextItem' },
      { do: 'item', n: 2 },
      { do: 'black', on: true },
      { do: 'clear', on: false },
      { do: 'logo', on: 'toggle' },
      { do: 'pause', on: 'toggle' },
      { do: 'restart' },
      { do: 'countdown', minutes: 5 },
      { do: 'countdown', minutes: null },
      { do: 'message', text: 'Car ABC' },
      { do: 'message', text: null },
      { do: 'timer', minutes: 30 },
      { do: 'slide', n: 3 },
      { do: 'slide', n: 5 },
      { do: 'black', on: false },
      { do: 'message', text: 'Hello' }
    ])
    const state = await ok(`/api/state?${k}`)
    expect(state).toMatchObject({ ok: true, list: 'Sunday', black: true, slide: 0 })
    expect(host.runs).toHaveLength(19)
  })

  it('says so for unknown commands and bad bodies', async () => {
    const { port, host } = await startHttp()
    const k = 'key=' + KEY
    expect((await request(port, `/api/explode?${k}`)).status).toBe(404)
    expect((await request(port, `/elsewhere?${k}`)).status).toBe(404)
    expect((await request(port, `/?${k}`)).status).toBe(404)
    expect((await request(port, `/api/slide?${k}`, { method: 'POST', body: '{bad json', headers: { 'Content-Type': 'application/json' } })).status).toBe(400)
    expect((await request(port, `/api/next?${k}`, { method: 'POST', body: 'x'.repeat(5000) })).status).toBe(400)
    expect(host.runs).toEqual([])
  })

  it('slows down someone guessing keys, without locking out the right one from elsewhere', async () => {
    const { port } = await startHttp()
    for (let i = 0; i < 30; i++) expect((await request(port, '/api/next?key=guess' + i)).status).toBe(401)
    expect((await request(port, '/api/next?key=guess')).status).toBe(429)
  })

  it('reports a port already in use instead of moving to another', async () => {
    const first = await startHttp()
    const second = new HttpControlServer(new FakeHost(), () => KEY)
    servers.push(second)
    expect(await second.start(first.port, false)).toBe(false)
    expect(second.problem).toBe('in-use')
    expect(second.running).toBe(false)
  })
})

// ---------------------------------------------------------------- OSC server

describe('control: OSC', () => {
  it('runs messages from this computer, bundles included, and drops junk', async () => {
    const host = new FakeHost()
    const osc = new OscControlServer(host)
    servers.push(osc)
    expect(await osc.start(0, true)).toBe(true)
    const me = { address: '127.0.0.1', port: 9 }
    osc.receive(encodeOsc('/zamar/next', [1]), me)
    osc.receive(encodeOsc('/zamar/next', [0]), me) // button let go
    osc.receive(encodeOsc('/zamar/slide', [3]), me)
    osc.receive(encodeOsc('/zamar/black', [1.0]), me)
    osc.receive(encodeBundle([encodeOsc('/zamar/item/next'), encodeOsc('/zamar/countdown', [10])]), me)
    osc.receive(encodeOsc('/other/next'), me)
    osc.receive(encodeOsc('/zamar/explode'), me)
    osc.receive(Buffer.from('garbage!'), me)
    osc.receive(Buffer.alloc(3), me)
    // From another computer while only this computer may send.
    osc.receive(encodeOsc('/zamar/prev'), { address: '192.168.1.50', port: 9 })
    expect(host.runs).toEqual([{ do: 'next' }, { do: 'slide', n: 3 }, { do: 'black', on: true }, { do: 'nextItem' }, { do: 'countdown', minutes: 10 }])
  })

  it('accepts the building’s network, never the internet, when other computers are allowed', async () => {
    const host = new FakeHost()
    const osc = new OscControlServer(host)
    servers.push(osc)
    await osc.start(0, false)
    osc.receive(encodeOsc('/zamar/prev'), { address: '192.168.1.50', port: 9 })
    osc.receive(encodeOsc('/zamar/next'), { address: '8.8.8.8', port: 9 })
    expect(host.runs).toEqual([{ do: 'prev' }])
  })

  it('works over real UDP and answers /zamar/state to the sender', async () => {
    const host = new FakeHost()
    const osc = new OscControlServer(host)
    servers.push(osc)
    await osc.start(0, true)
    const client = dgram.createSocket('udp4')
    await new Promise<void>((r) => client.bind(0, '127.0.0.1', () => r()))
    const got: { address: string; args: unknown[] }[] = []
    client.on('message', (m) => got.push(...decodeOsc(m)))
    client.send(encodeOsc('/zamar/black', [1]), osc.port, '127.0.0.1')
    await new Promise((r) => setTimeout(r, 50))
    client.send(encodeOsc('/zamar/state'), osc.port, '127.0.0.1')
    await new Promise((r) => setTimeout(r, 150))
    client.close()
    expect(host.runs).toEqual([{ do: 'black', on: true }])
    expect(got).toContainEqual({ address: '/zamar/state/black', args: [1] })
    expect(got).toContainEqual({ address: '/zamar/state/list', args: ['Sunday'] })
    expect(got).toContainEqual({ address: '/zamar/state/slide', args: [0] })
  })

  it('sends changes to the feedback address', async () => {
    const host = new FakeHost()
    const osc = new OscControlServer(host)
    servers.push(osc)
    await osc.start(0, true)
    const listener = dgram.createSocket('udp4')
    await new Promise<void>((r) => listener.bind(0, '127.0.0.1', () => r()))
    const got: string[] = []
    listener.on('message', (m) => got.push(...decodeOsc(m).map((x) => x.address)))
    osc.setFeedback({ host: '127.0.0.1', port: listener.address().port })
    osc.push()
    osc.push()
    await new Promise((r) => setTimeout(r, 150))
    listener.close()
    // Two changes close together send once.
    expect(got.filter((a) => a === '/zamar/state/slide')).toHaveLength(1)
    expect(got).toContain('/zamar/state/title')
  })

  it('turns the whole state into messages', () => {
    const msgs = stateMessages(new FakeHost().state()).map((b) => decodeOsc(b)[0])
    expect(msgs.find((m) => m.address === '/zamar/state/media')?.args).toEqual([''])
    expect(msgs.find((m) => m.address === '/zamar/state/countdown')?.args).toEqual([0])
  })
})

// ---------------------------------------------------------------- manager

describe('control: turning it on and off', () => {
  it('saves settings, restarts on change, and runs MIDI only when on', async () => {
    let saved: ControlSettings | null = null
    const host = new FakeHost()
    const statuses: unknown[] = []
    const m = new ControlManager({
      load: () => ({ http: { on: false, port: 0 } }),
      save: (s) => (saved = s),
      host,
      onStatus: (s) => statuses.push(s),
      interfaces: () => ({})
    })
    servers.push(m)
    expect(saved!.key).toHaveLength(32)
    await m.resume()
    expect(m.http.running).toBe(false)
    expect(m.osc.running).toBe(false)

    let st = await m.set({ http: { on: true, port: 0 } })
    // Port 0 is not a valid choice: the default stays.
    expect(st.settings.http.port).toBe(4812)
    const free = await new Promise<number>((resolve) => {
      const s = net.createServer().listen(0, '127.0.0.1', () => {
        const p = (s.address() as net.AddressInfo).port
        s.close(() => resolve(p))
      })
    })
    st = await m.set({ http: { port: free } })
    expect(st.http.running).toBe(true)
    expect(st.http.port).toBe(free)
    expect(st.http.addresses).toEqual(['127.0.0.1'])
    const r = await request(free, `/api/next?key=${st.settings.key}`)
    expect(r.status).toBe(200)
    expect(st.last).toBeNull()
    expect(m.status().last).toMatchObject({ from: 'http', what: 'next' })

    const oldKey = st.settings.key
    st = m.newKey()
    expect(st.settings.key).not.toBe(oldKey)
    expect((await request(free, `/api/next?key=${oldKey}`)).status).toBe(401)

    m.midi('black/toggle')
    expect(host.runs).toEqual([{ do: 'next' }])
    await m.set({ midi: { on: true } })
    m.midi('black/toggle')
    expect(host.runs).toEqual([{ do: 'next' }, { do: 'black', on: 'toggle' }])
    expect(m.status().last).toMatchObject({ from: 'midi', what: 'black toggle' })

    st = m.learn('next', { type: 'note', channel: 0, number: 60 })
    expect(st.settings.midi.maps).toEqual([{ button: 'next', trigger: { type: 'note', channel: 0, number: 60 } }])
    st = m.learn('next', null)
    expect(st.settings.midi.maps).toEqual([])

    st = await m.set({ http: { on: false } })
    expect(st.http.running).toBe(false)
    expect(saved!.http.on).toBe(false)
    expect(statuses.length).toBeGreaterThan(3)
  })

  it('never lets a failing action reach the device', async () => {
    const m = new ControlManager({
      load: () => null,
      save: () => undefined,
      host: {
        run: () => {
          throw new Error('boom')
        },
        state: () => new FakeHost().state()
      },
      onStatus: () => undefined
    })
    expect(() => m.run('osc', { do: 'next' })).not.toThrow()
    expect(m.status().last).toMatchObject({ from: 'osc', what: 'next' })
  })
})
