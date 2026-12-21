// What is on the projector right now. Every change is written to
// live-state.json so Zamar can reopen on the same slide after a crash.

import fs from 'node:fs'
import type { LiveState, PresentItem, SlideContent } from '../shared/types'

export class LiveController {
  state: LiveState = { item: null, index: 0, black: false, clear: false, logo: false, serviceItemId: null }
  /** While rehearsing: what the big screen keeps showing. The operator moves `state` freely. */
  private held: LiveState | null = null
  private listeners = new Set<(s: LiveState) => void>()

  /**
   * steps(slide) = how many lines of that slide wait for a press of Next (0 = none wait).
   * Set by whoever knows the church's chosen word effect.
   */
  constructor(
    private file: string,
    private steps: (slide: SlideContent | undefined) => number = () => 0
  ) {}

  /** The build count for arriving on a slide: its first line, or every line when coming back to it. */
  private buildFor(item: PresentItem, index: number, whole = false): number | undefined {
    const n = this.steps(item.slides[index]?.content)
    return n ? (whole ? n : 1) : undefined
  }

  /** Load the last saved state. Returns true when there was something on screen. */
  restore(): boolean {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) as LiveState
      if (saved && typeof saved.index === 'number') {
        this.state = { item: saved.item ?? null, index: saved.index, black: !!saved.black, clear: !!saved.clear, logo: !!saved.logo, serviceItemId: saved.serviceItemId ?? null, paused: !!saved.paused, restart: 0, build: typeof saved.build === 'number' ? saved.build : undefined, noBackground: !!saved.noBackground }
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
      // After a crash during a rehearsal, the big screen comes back on what it really showed.
      fs.writeFileSync(tmp, JSON.stringify(this.held ?? this.state))
      fs.renameSync(tmp, this.file)
    } catch (e) {
      console.error('Could not save live state', e)
    }
  }

  show(item: PresentItem, index: number, serviceItemId: number | null): void {
    const i = Math.max(0, Math.min(index, item.slides.length - 1))
    const k = item.slides[i]?.content.kind
    // A new picture or video brings the background back: the person clearly wants it seen.
    const noBackground = k === 'image' || k === 'video' ? false : this.state.noBackground
    this.commit({ ...this.state, item, index: i, black: false, clear: false, logo: false, serviceItemId, paused: false, restart: (this.state.restart ?? 0) + 1, build: this.buildFor(item, i), noBackground })
  }

  /** What the big screen and the other outputs show: the held state while rehearsing. */
  onAir(): LiveState {
    return this.held ?? this.state
  }

  get rehearsing(): boolean {
    return this.held !== null
  }

  /**
   * Start or end a rehearsal. Starting keeps the big screen as it is and lets the
   * operator move freely; ending brings the operator back to what the room sees.
   */
  setRehearse(on: boolean): void {
    if (on && !this.held) {
      this.held = { ...this.state, rehearse: false }
      const h = this.held
      const onAir = { title: h.item?.title ?? '', label: h.item?.slides[h.index]?.label ?? '', hidden: h.black ? 'black' : h.logo ? 'logo' : h.clear ? 'clear' : '' } as const
      this.commit({ ...this.state, rehearse: true, onAir })
    } else if (!on && this.held) {
      const back = { ...this.held, rehearse: false, onAir: undefined }
      this.held = null
      this.commit(back)
    }
  }

  /** Hide or show only the background picture or video. */
  setNoBackground(on: boolean): void {
    this.commit({ ...this.state, noBackground: on })
  }

  go(index: number, whole = false): void {
    const item = this.state.item
    if (!item) return
    const i = Math.max(0, Math.min(index, item.slides.length - 1))
    const moved = i !== this.state.index
    this.commit({
      ...this.state,
      index: i,
      black: false,
      logo: false,
      paused: moved ? false : this.state.paused,
      restart: (this.state.restart ?? 0) + (moved ? 1 : 0),
      build: moved ? this.buildFor(item, i, whole) : this.state.build
    })
  }

  /** Next or Previous. When lines wait for a press, this shows or hides one line before it changes slide. */
  step(delta: number): void {
    const { item, index, build } = this.state
    if (!item) return
    const lines = this.steps(item.slides[index]?.content)
    if (lines && build !== undefined && !this.state.black && !this.state.logo && !this.state.clear) {
      if (delta > 0 && build < lines) return this.commit({ ...this.state, build: build + 1 })
      if (delta < 0 && build > 1) return this.commit({ ...this.state, build: build - 1 })
    }
    // Going back lands on the whole of the slide before, not its first line.
    this.go(index + delta, delta < 0)
  }

  /** The word effect changed: lines no longer wait (or now do). */
  resetBuild(): void {
    const { item, index } = this.state
    if (!item) return
    const n = this.steps(item.slides[index]?.content)
    const build = n ? Math.min(this.state.build ?? n, n) : undefined
    if (build !== this.state.build) this.commit({ ...this.state, build })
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
    const n = this.steps(item.slides[index]?.content)
    this.commit({ ...this.state, item, index, build: n ? Math.min(this.state.build ?? n, n) : undefined })
  }
}
