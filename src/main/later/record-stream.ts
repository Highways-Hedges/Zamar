// Going online: ffmpeg takes what the hidden recorder makes and sends it to
// YouTube, Facebook or another server. When the internet drops, ffmpeg stops;
// this tries again by itself, waiting a little longer each time, until the
// person presses stop.

import { spawn, type ChildProcess } from 'node:child_process'
import { ffmpegArgs, hideKeyIn, reconnectDelay, type RecordQuality, type RecordStatus } from '../../shared/later/record-logic'

export interface StreamJob {
  target: string
  key: string
  quality: RecordQuality
  sound: boolean
}

export interface StreamDeps {
  ffmpeg(): string | null
  /** Ask the recorder page for a fresh stream (a new file header each time ffmpeg starts). */
  startRecorder(gen: number): void
  stopRecorder(): void
  onChange(): void
}

/** ffmpeg is quiet this long while it should be sending: treat it as a dropped connection. */
const STALL_MS = 20_000
/** This long without trouble and the count of failed tries starts again. */
const STEADY_MS = 30_000
/** More than this waiting to be sent means the internet cannot keep up: start again. */
const MAX_BACKLOG = 24 * 1024 * 1024

export class StreamRunner {
  private job: StreamJob | null = null
  private proc: ChildProcess | null = null
  private gen = 0
  private retry: NodeJS.Timeout | null = null
  private watch: NodeJS.Timeout | null = null
  private lastProgress = 0
  private liveSince = 0
  private stderr = ''
  state: NonNullable<RecordStatus['stream']> | null = null

  constructor(private d: StreamDeps) {}

  get wanted(): boolean {
    return !!this.job
  }

  start(job: StreamJob): void {
    if (this.job) return
    this.job = job
    this.state = { state: 'starting', startedAt: Date.now(), tries: 0, error: '' }
    this.d.onChange()
    this.d.startRecorder(++this.gen)
  }

  /** The recorder page started stream number `gen` with this type: start ffmpeg for it. */
  recorderStarted(gen: number, mime: string): void {
    if (!this.job || gen !== this.gen) return
    const exe = this.d.ffmpeg()
    if (!exe) return this.dropped('The streaming tool is missing.')
    this.kill()
    this.stderr = ''
    this.lastProgress = Date.now()
    this.liveSince = 0
    const proc = spawn(exe, ffmpegArgs({ target: this.job.target, mime, sound: this.job.sound, quality: this.job.quality }), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.proc = proc
    proc.stdin!.on('error', () => {
      // ffmpeg went away; 'exit' deals with it
    })
    proc.stdout!.setEncoding('utf8')
    proc.stdout!.on('data', (text: string) => {
      if (proc !== this.proc) return
      this.lastProgress = Date.now()
      if (text.includes('progress=continue') && this.state && this.state.state !== 'live') {
        this.state = { ...this.state, state: 'live', error: '' }
        this.liveSince = Date.now()
        this.d.onChange()
      }
    })
    proc.stderr!.setEncoding('utf8')
    proc.stderr!.on('data', (text: string) => {
      this.stderr = (this.stderr + text).slice(-2000)
    })
    proc.on('error', (e) => proc === this.proc && this.dropped(e.message))
    proc.on('exit', (code) => proc === this.proc && this.dropped(lastLine(this.stderr) || `ffmpeg stopped (${code})`))
    if (!this.watch) this.watch = setInterval(() => this.check(), 2000)
  }

  chunk(gen: number, data: Uint8Array): void {
    const p = this.proc
    if (gen !== this.gen || !p || !p.stdin || p.stdin.destroyed) return
    if (p.stdin.writableLength > MAX_BACKLOG) return void this.dropped('The internet is too slow for this picture size.')
    p.stdin.write(data)
  }

  stop(): void {
    if (!this.job) return
    this.job = null
    this.state = null
    this.gen++
    if (this.retry) clearTimeout(this.retry)
    if (this.watch) clearInterval(this.watch)
    this.retry = this.watch = null
    this.d.stopRecorder()
    // Let ffmpeg finish sending what it has, then make sure it is gone.
    const p = this.proc
    this.proc = null
    if (p) {
      try {
        p.stdin?.end()
      } catch {
        // already closed
      }
      setTimeout(() => p.exitCode === null && p.kill('SIGKILL'), 4000).unref()
    }
    this.d.onChange()
  }

  private check(): void {
    if (!this.proc || !this.state) return
    const now = Date.now()
    if (now - this.lastProgress > STALL_MS) return this.dropped('No answer from the server.')
    if (this.state.state === 'live' && this.state.tries && now - this.liveSince > STEADY_MS) {
      this.state = { ...this.state, tries: 0 }
      this.d.onChange()
    }
  }

  /** ffmpeg stopped or got stuck while it should be sending: try again after a pause. */
  private dropped(why: string): void {
    if (!this.job || !this.state) return
    this.kill()
    const tries = this.state.tries + 1
    this.state = { ...this.state, state: 'reconnecting', tries, error: hideKeyIn(why, this.job.key) }
    this.d.onChange()
    this.d.stopRecorder()
    this.gen++
    if (this.retry) clearTimeout(this.retry)
    this.retry = setTimeout(() => {
      this.retry = null
      if (this.job) this.d.startRecorder(this.gen)
    }, reconnectDelay(tries) * 1000)
  }

  /** The recorder page could not make stream number `gen`. */
  recorderFailed(gen: number, why: string): void {
    if (gen === this.gen) this.dropped(why)
  }

  /** The hidden windows had to be made again: ask for a fresh stream. */
  again(): void {
    if (!this.job) return
    this.kill()
    this.d.startRecorder(++this.gen)
  }

  private kill(): void {
    const p = this.proc
    this.proc = null
    if (p && p.exitCode === null) {
      try {
        p.kill('SIGKILL')
      } catch {
        // gone already
      }
    }
  }

  destroy(): void {
    this.stop()
    this.kill()
  }
}

function lastLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .pop() ?? ''
  ).slice(0, 300)
}
