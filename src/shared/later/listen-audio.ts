// Sound in, words out: the parts that need no microphone, so they can be tested.
// The microphone gives sound at 44.1 or 48 kHz; speech-to-text wants 16 kHz mono in
// pieces of a few seconds. Pieces overlap by a second so a word cut in half is heard
// whole in the next one, and the repeated words are removed when the text is joined.

export const RATE = 16_000

/** Bring sound down to 16 kHz by averaging (also a simple low-pass, so no whistling). */
export function downsample(input: Float32Array, fromRate: number, toRate = RATE): Float32Array {
  if (fromRate === toRate) return input.slice()
  if (fromRate < toRate) throw new Error('Cannot raise the sample rate')
  const ratio = fromRate / toRate
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio)
    const b = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let k = a; k < b; k++) sum += input[k]
    out[i] = b > a ? sum / (b - a) : 0
  }
  return out
}

/** Collects sound and hands out pieces of `chunkSec` seconds that overlap by `overlapSec`. */
export class Chunker {
  private buf: Float32Array
  private used = 0
  readonly size: number
  readonly keep: number

  constructor(chunkSec = 5, overlapSec = 1, rate = RATE) {
    this.size = Math.round(chunkSec * rate)
    this.keep = Math.round(overlapSec * rate)
    if (this.keep >= this.size) throw new Error('Overlap must be shorter than a piece')
    this.buf = new Float32Array(this.size)
  }

  /** Add sound; returns every whole piece now ready. */
  push(samples: Float32Array): Float32Array[] {
    const out: Float32Array[] = []
    let i = 0
    while (i < samples.length) {
      const n = Math.min(this.size - this.used, samples.length - i)
      this.buf.set(samples.subarray(i, i + n), this.used)
      this.used += n
      i += n
      if (this.used === this.size) {
        out.push(this.buf.slice())
        // Start the next piece with the end of this one.
        this.buf.copyWithin(0, this.size - this.keep, this.size)
        this.used = this.keep
      }
    }
    return out
  }

  reset(): void {
    this.used = 0
  }
}

/** Loudness as root mean square, 0 to 1. */
export function rms(samples: Float32Array): number {
  if (!samples.length) return 0
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

/** A 0 to 1 level for the sound meter: -60 dB is empty, 0 dB is full. */
export function meterLevel(r: number): number {
  if (r <= 0) return 0
  const db = 20 * Math.log10(r)
  return Math.max(0, Math.min(1, (db + 60) / 60))
}

/** Too quiet to hold speech: not worth the computer's time (and quiet makes the model invent words). */
export function isQuiet(chunk: Float32Array, threshold = 0.004): boolean {
  // Loudest tenth of the piece, so a short sentence in a long pause still counts.
  const part = Math.max(1, Math.floor(chunk.length / 10))
  let loudest = 0
  for (let i = 0; i + part <= chunk.length; i += part) loudest = Math.max(loudest, rms(chunk.subarray(i, i + part)))
  return loudest < threshold
}

/**
 * Keeps speech-to-text from falling behind: one piece is worked on, at most one waits.
 * A newer piece replaces a waiting one (the old one is skipped), so suggestions are
 * always about what was just said, and a slow computer never builds up a queue.
 */
export class Pacer<T> {
  private busy = false
  private waiting: T | null = null
  private skips: number[] = []

  constructor(private windowMs = 60_000, private skipsToWarn = 3) {}

  /** A new piece: returns it if it should be worked on now. */
  offer(piece: T, now: number): T | null {
    if (!this.busy) {
      this.busy = true
      return piece
    }
    if (this.waiting !== null) this.skips.push(now)
    this.waiting = piece
    return null
  }

  /** The piece being worked on is done: returns the next one, if any. */
  done(): T | null {
    const next = this.waiting
    this.waiting = null
    this.busy = next !== null
    return next
  }

  /** Pieces were skipped often lately: the computer cannot keep up. */
  behind(now: number): boolean {
    this.skips = this.skips.filter((t) => now - t < this.windowMs)
    return this.skips.length >= this.skipsToWarn
  }

  reset(): void {
    this.busy = false
    this.waiting = null
    this.skips = []
  }
}

/** Things speech-to-text writes for silence, music or noise, which are not words. */
const NOT_SPEECH = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+|♫+/g
const ONLY_FILLER = /^(thank you\.?|thanks for watching!?|you|bye\.?|\.+|okay\.?|so\.?)$/i

export function cleanTranscript(text: string): string {
  const t = text.replace(NOT_SPEECH, ' ').replace(/\s+/g, ' ').trim()
  return ONLY_FILLER.test(t) ? '' : t
}

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * The new words of a piece, without the words heard twice
 * because the pieces overlap ("... so turn to John" + "to John three sixteen").
 */
export function freshWords(before: string[], text: string, maxOverlap = 8): string[] {
  const next = text.split(/\s+/).filter(Boolean)
  const limit = Math.min(maxOverlap, before.length, next.length)
  for (let k = limit; k >= 1; k--) {
    let same = true
    for (let i = 0; i < k; i++) {
      if (norm(before[before.length - k + i]) !== norm(next[i])) {
        same = false
        break
      }
    }
    if (same) return next.slice(k)
  }
  return next
}
