// What a Stream Deck, Companion, MIDI pedal or OSC desk may do, built from the
// same pieces the main window and the phone remote use. No Electron here, so
// the tests can drive it with a real library in memory.

import type { DatabaseSync } from 'node:sqlite'
import type { LogoSettings, Theme } from '../../shared/types'
import type { Banner, Countdown, OverlayState, TalkTimer } from '../../shared/safety'
import { buildControlState, itemOrder, type ControlAction, type ControlState, type Toggle } from '../../shared/v2/control'
import type { BibleStore } from '../bibles'
import type { LiveController } from '../live'
import { buildItem } from '../items'
import { listServices, serviceItems } from '../services'

export interface ControlHostParts {
  db: DatabaseSync
  bibles: BibleStore
  live: LiveController
  theme(): Theme
  logo(): LogoSettings
  /** The countdown, message and talk timer (Sunday safety). */
  overlay: {
    state: OverlayState
    setCountdown(c: Countdown | null): unknown
    setBanner(b: Banner | null): unknown
    setTimer(t: TalkTimer | null): unknown
  }
  /** The words above a countdown, e.g. "Service starts in". */
  countdownLabel(): string
  /** Today's list: the one open in the main window. */
  serviceId(): number | null
  now?: () => number
}

export interface ControlHost {
  run(a: ControlAction): void
  state(): ControlState
}

const flip = (on: Toggle, cur: boolean) => (on === 'toggle' ? !cur : on)

export function makeControlHost(p: ControlHostParts): ControlHost {
  const now = p.now ?? Date.now
  const service = () => {
    const all = listServices(p.db)
    return all.find((s) => s.id === p.serviceId()) ?? all[0] ?? null
  }
  const listItems = () => {
    const s = service()
    return s ? serviceItems(p.db, s.id) : []
  }

  /** Show the first of these places in today's list that has something to show. */
  const showFromList = (kind: 'next' | 'prev' | number) => {
    const items = listItems()
    const pos = p.live.state.serviceItemId === null ? -1 : items.findIndex((i) => i.id === p.live.state.serviceItemId)
    for (const at of itemOrder(kind, pos, items.length)) {
      const it = items[at]
      const item = buildItem(p.db, p.bibles, it.ref, p.theme())
      if (item?.slides.length) {
        p.live.show(item, 0, it.id)
        return
      }
    }
  }

  return {
    run(a: ControlAction): void {
      const live = p.live
      const s = live.state
      switch (a.do) {
        case 'next':
          return live.step(1)
        case 'prev':
          return live.step(-1)
        case 'slide':
          return live.go(a.n - 1)
        case 'nextItem':
          return showFromList('next')
        case 'prevItem':
          return showFromList('prev')
        case 'item':
          return showFromList(a.n)
        case 'black':
          return live.setBlack(flip(a.on, s.black))
        case 'clear':
          return live.setClear(flip(a.on, s.clear))
        case 'logo': {
          // No logo added yet: nothing to show, so never a blank "logo" screen.
          const on = flip(a.on, s.logo)
          return live.setLogo(on && !!p.logo().file)
        }
        case 'pause': {
          const kind = s.item?.slides[s.index]?.content.kind
          if (kind !== 'video' && kind !== 'audio') return
          return live.setPaused(flip(a.on, !!s.paused))
        }
        case 'restart':
          return live.restartMedia()
        case 'countdown':
          p.overlay.setCountdown(a.minutes === null ? null : { endsAt: now() + a.minutes * 60_000, label: p.countdownLabel(), place: 'full' })
          return
        case 'message':
          p.overlay.setBanner(a.text === null ? null : { text: a.text, place: 'bottom', until: null })
          return
        case 'timer':
          p.overlay.setTimer(a.minutes === null ? null : { startedAt: now(), length: a.minutes * 60_000 })
          return
      }
    },
    state(): ControlState {
      const o = p.overlay.state
      return buildControlState(p.live.state, {
        list: service()?.name ?? '',
        listItems: listItems().map((i) => ({ id: i.id, title: i.title })),
        countdown: !!o.countdown,
        message: !!o.banner,
        timer: !!o.timer
      })
    }
  }
}
