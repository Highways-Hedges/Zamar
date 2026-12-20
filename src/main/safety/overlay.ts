// The countdown, message and talk timer. Kept in the settings so a countdown
// carries on after a crash, and cleared by itself when its time has passed.

import { cleanOverlay, EMPTY_OVERLAY, nextOverlayChange, pruneOverlay, type Banner, type Countdown, type OverlayState, type TalkTimer } from '../../shared/safety'

export class OverlayController {
  state: OverlayState = EMPTY_OVERLAY
  private timer: NodeJS.Timeout | null = null
  private listeners = new Set<(o: OverlayState) => void>()

  constructor(
    saved: unknown,
    private save: (o: OverlayState) => void,
    private now: () => number = Date.now
  ) {
    this.state = pruneOverlay(cleanOverlay(saved), this.now())
    this.schedule()
  }

  onChange(cb: (o: OverlayState) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private commit(next: OverlayState): OverlayState {
    this.state = pruneOverlay(cleanOverlay(next), this.now())
    this.save(this.state)
    this.schedule()
    for (const cb of this.listeners) cb(this.state)
    return this.state
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const at = nextOverlayChange(this.state)
    if (at === null) return
    // Long waits are re-checked every so often; setTimeout cannot wait more than about 24 days.
    const wait = Math.min(Math.max(0, at - this.now()) + 20, 60 * 60 * 1000)
    this.timer = setTimeout(() => {
      const pruned = pruneOverlay(this.state, this.now())
      if (pruned !== this.state) this.commit(pruned)
      else this.schedule()
    }, wait)
  }

  setCountdown(c: Countdown | null): OverlayState {
    return this.commit({ ...this.state, countdown: c })
  }

  setBanner(b: Banner | null): OverlayState {
    return this.commit({ ...this.state, banner: b })
  }

  setTimer(t: TalkTimer | null): OverlayState {
    return this.commit({ ...this.state, timer: t })
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}
