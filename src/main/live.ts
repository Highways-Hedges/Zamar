// What is on the projector right now. Every change is written to
// live-state.json so Zamar can reopen on the same slide after a crash.

import fs from 'node:fs'
import type { LiveState, PresentItem } from '../shared/types'

export class LiveController {
  state: LiveState = { item: null, index: 0, black: false, clear: false, logo: false, serviceItemId: null }
  private listeners = new Set<(s: LiveState) => void>()

  constructor(private file: string) {}

  /** Load the last saved state. Returns true when there was something on screen. */
  restore(): boolean {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) as LiveState
      if (saved && typeof saved.index === 'number') {
        this.state = { item: saved.item ?? null, index: saved.index, black: !!saved.black, clear: !!saved.clear, logo: !!saved.logo, serviceItemId: saved.serviceItemId ?? null, paused: !!saved.paused, restart: 0 }
        return !!saved.item
      }
    } catch {
      // no saved state
    }
    return false
  }

  onChange(cb: (s: LiveState) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private commit(next: LiveState): void {
    this.state = next
    this.persist()
    for (const cb of this.listeners) cb(next)
  }

  persist(): void {
    try {
      const tmp = this.file + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(this.state))
      fs.renameSync(tmp, this.file)
    } catch (e) {
      console.error('Could not save live state', e)
    }
  }

  show(item: PresentItem, index: number, serviceItemId: number | null): void {
    const i = Math.max(0, Math.min(index, item.slides.length - 1))
    this.commit({ ...this.state, item, index: i, black: false, clear: false, logo: false, serviceItemId, paused: false, restart: (this.state.restart ?? 0) + 1 })
  }

  go(index: number): void {
    const item = this.state.item
    if (!item) return
    const i = Math.max(0, Math.min(index, item.slides.length - 1))
    const moved = i !== this.state.index
    this.commit({ ...this.state, index: i, black: false, logo: false, paused: moved ? false : this.state.paused, restart: (this.state.restart ?? 0) + (moved ? 1 : 0) })
  }

  step(delta: number): void {
    if (!this.state.item) return
    this.go(this.state.index + delta)
  }

  setBlack(on: boolean): void {
    this.commit({ ...this.state, black: on, logo: on ? false : this.state.logo })
  }

  /** Fill the screen with the church logo alone. */
  setLogo(on: boolean): void {
    this.commit({ ...this.state, logo: on, black: on ? false : this.state.black })
  }

  /** Pause or play the video or sound on screen. */
  setPaused(paused: boolean): void {
    this.commit({ ...this.state, paused })
  }

  /** Start the video or sound on screen again from the beginning. */
  restartMedia(): void {
    this.commit({ ...this.state, paused: false, restart: (this.state.restart ?? 0) + 1 })
  }

  setClear(on: boolean): void {
    this.commit({ ...this.state, clear: on })
  }

  /** Swap in a rebuilt copy of the live item (after a song edit or theme change), keeping the slide. */
  refreshItem(item: PresentItem | null): void {
    if (!item) return
    const index = Math.min(this.state.index, Math.max(0, item.slides.length - 1))
    this.commit({ ...this.state, item, index })
  }
}
