// The listening engine in the operator window: microphone in, suggestion cards out.
// Microphone → 16 kHz pieces of 5 s (1 s overlap) → speech worker → words → main
// process (references and quotes) → cards. One piece is worked on at a time; if the
// computer is slow, older pieces are skipped (and the operator told) rather than
// queued, so suggestions stay current and nothing else in Zamar slows down.
// Sound is only held in memory for the piece being worked on; it is never saved.

import { useSyncExternalStore } from 'react'
import { listenApi } from './client'
import type { WorkerOut } from './worker'
import { MODELS, type ListenStatus } from '../../../../shared/later/listen'
import { Chunker, Pacer, cleanTranscript, downsample, freshWords, isQuiet, meterLevel, rms } from '../../../../shared/later/listen-audio'
import { mergeSuggestions, pruneSuggestions, type Suggestion } from '../../../../shared/later/listen-list'
import { refKey } from '../../../../shared/later/listen-spot'
import type { ParsedRef } from '../../../../shared/reference'

export type Phase = 'off' | 'needPack' | 'loading' | 'listening' | 'error'
export type Problem = 'noMic' | 'micDenied' | 'failed' | null

export interface ListenState {
  phase: Phase
  problem: Problem
  /** For 'failed': what went wrong, in Pro. */
  detail: string
  /** 0 to 1, for the sound meter. */
  level: number
  /** Pieces are being skipped: the computer cannot keep up. */
  behind: boolean
  /** No sound for a while. */
  quiet: boolean
  /** The last words heard (for the Pro transcript). */
  transcript: string
  cards: Suggestion[]
  status: ListenStatus | null
}

const CHUNK_SEC = 5
const OVERLAP_SEC = 1
const CONTEXT_WORDS = 15
const QUIET_MS = 20_000

let state: ListenState = { phase: 'off', problem: null, detail: '', level: 0, behind: false, quiet: false, transcript: '', cards: [], status: null }
const subs = new Set<() => void>()

function set(patch: Partial<ListenState>): void {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

export function useListen(): ListenState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state
  )
}

// ---------------------------------------------------------------- status from the main process

let statusStarted = false
export function watchStatus(): void {
  if (statusStarted) return
  statusStarted = true
  void listenApi.status().then(gotStatus)
  listenApi.onStatus(gotStatus)
  // Old cards go by themselves.
  setInterval(() => {
    const cards = pruneSuggestions(state.cards, Date.now())
    if (cards.length !== state.cards.length) set({ cards })
  }, 15_000)
}

function gotStatus(s: ListenStatus): void {
  const before = state.status
  set({ status: s })
  if (s.test) installTestHook()
  // The pack just finished downloading while the operator waited: start listening.
  if (state.phase === 'needPack' && s.installed.includes(s.settings.model)) void start()
  // A different microphone or pack chosen while listening: start again with it.
  if (state.phase === 'listening' && before) {
    const a = before.settings
    const b = s.settings
    if (a.deviceId !== b.deviceId || a.model !== b.model || a.language !== b.language) {
      stop()
      void start()
    }
  }
}

// ---------------------------------------------------------------- running

interface Running {
  stream: MediaStream
  audio: AudioContext
  worker: Worker | null
  chunker: Chunker
  pacer: Pacer<Float32Array>
  words: string[]
  last: ParsedRef | null
  lastSound: number
  nextId: number
  levelAt: number
  ready: boolean
}

let run: Running | null = null

export async function toggle(): Promise<void> {
  if (state.phase === 'off' || state.phase === 'error') await start()
  else stop()
}

export async function start(): Promise<void> {
  if (run) return
  const status = await listenApi.status()
  set({ status, problem: null, detail: '', behind: false, quiet: false })
  const settings = status.settings
  const havePack = status.installed.includes(settings.model)
  if (!havePack && !status.test) {
    set({ phase: 'needPack' })
    return
  }
  set({ phase: 'loading' })
  if (!(await listenApi.askMic())) {
    set({ phase: 'error', problem: 'micDenied' })
    return
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(settings.deviceId ? { deviceId: { exact: settings.deviceId } } : {}),
        channelCount: 1,
        // A sound desk feed is already clean; the room microphone benefits from these.
        echoCancellation: false,
        noiseSuppression: true,
        autoGainControl: true
      }
    })
  } catch (e) {
    const name = (e as DOMException)?.name
    // The chosen input was unplugged: fall back to the default one.
    if (settings.deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
      await listenApi.saveSettings({ deviceId: '' }).catch(() => {})
      set({ phase: 'off' })
      return start()
    }
    set({ phase: 'error', problem: name === 'NotAllowedError' || name === 'SecurityError' ? 'micDenied' : 'noMic', detail: String(e) })
    return
  }

  const audio = new AudioContext()
  const r: Running = {
    stream,
    audio,
    worker: null,
    chunker: new Chunker(CHUNK_SEC, OVERLAP_SEC),
    pacer: new Pacer<Float32Array>(),
    words: [],
    last: null,
    lastSound: Date.now(),
    nextId: 1,
    levelAt: 0,
    ready: false
  }
  run = r
  const source = audio.createMediaStreamSource(stream)
  // ScriptProcessor needs no extra file (the page's security rules allow no others);
  // its work is tiny: averaging samples every quarter second.
  const proc = audio.createScriptProcessor(4096, 1, 1)
  const mute = audio.createGain()
  mute.gain.value = 0
  source.connect(proc)
  proc.connect(mute)
  mute.connect(audio.destination)
  proc.onaudioprocess = (e) => {
    if (run !== r) return
    const input = e.inputBuffer.getChannelData(0)
    const now = Date.now()
    const loud = rms(input)
    if (loud > 0.003) r.lastSound = now
    if (now - r.levelAt > 80) {
      r.levelAt = now
      const quiet = now - r.lastSound > QUIET_MS
      set({ level: meterLevel(loud), ...(quiet !== state.quiet ? { quiet } : {}) })
    }
    for (const piece of r.chunker.push(downsample(input, audio.sampleRate))) {
      if (!r.ready || isQuiet(piece)) continue
      const go = r.pacer.offer(piece, now)
      if (go) send(r, go)
      const behind = r.pacer.behind(now)
      if (behind !== state.behind) set({ behind })
    }
  }

  if (!havePack) {
    // Test mode without a pack: hear the microphone, words come from the test hook.
    set({ phase: 'listening' })
    return
  }
  try {
    const pack = await listenApi.loadPack(settings.model)
    if (run !== r) return
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    r.worker = worker
    worker.onmessage = (e: MessageEvent<WorkerOut>) => onWorker(r, e.data)
    worker.onerror = (e) => fail(r, e.message || 'The speech worker stopped')
    worker.postMessage({ type: 'load', files: pack.files, runtime: pack.runtime, english: MODELS[settings.model].english })
  } catch (e) {
    fail(r, e instanceof Error ? e.message : String(e))
  }
}

function send(r: Running, piece: Float32Array): void {
  const language = state.status?.settings.language ?? 'en'
  r.worker?.postMessage({ type: 'hear', id: r.nextId++, samples: piece, language }, [piece.buffer])
}

function onWorker(r: Running, m: WorkerOut): void {
  if (run !== r) return
  if (m.type === 'ready') {
    r.ready = true
    set({ phase: 'listening' })
    return
  }
  if (m.type === 'error') {
    if (m.id === undefined) return fail(r, m.message)
    // One piece failed: carry on with the next.
    const next = r.pacer.done()
    if (next) send(r, next)
    return
  }
  const next = r.pacer.done()
  if (next) send(r, next)
  void heardText(r, m.text)
}

/** Words heard (from the worker, or the test hook): find verses in them. */
async function heardText(r: Running, raw: string): Promise<void> {
  const text = cleanTranscript(raw)
  if (!text) return
  const fresh = freshWords(r.words, text)
  if (!fresh.length) return
  const before = r.words.slice(-CONTEXT_WORDS).join(' ')
  r.words = [...r.words, ...fresh].slice(-60)
  set({ transcript: r.words.slice(-40).join(' ') })
  const bibleId = localStorage.getItem('zamar.bible') ?? ''
  const sensitivity = state.status?.settings.sensitivity ?? 'normal'
  let found
  try {
    found = await listenApi.heard({ before, text: fresh.join(' '), bibleId, last: r.last, sensitivity })
  } catch {
    return
  }
  if (run !== r || !found.length) return
  const now = Date.now()
  const incoming: Suggestion[] = found.map((f) => ({ ...f, id: `${now}-${refKey(f.ref)}`, key: refKey(f.ref), at: now, seen: now }))
  r.last = found[found.length - 1].ref
  set({ cards: mergeSuggestions(state.cards, incoming, now) })
}

function fail(r: Running, detail: string): void {
  if (run !== r) return
  stop()
  set({ phase: 'error', problem: 'failed', detail })
}

export function stop(): void {
  const r = run
  run = null
  if (r) {
    r.stream.getTracks().forEach((t) => t.stop())
    void r.audio.close().catch(() => {})
    r.worker?.terminate()
    r.pacer.reset()
  }
  set({ phase: 'off', level: 0, behind: false, quiet: false, transcript: '' })
}

// ---------------------------------------------------------------- cards

export function dismiss(id: string): void {
  set({ cards: state.cards.filter((c) => c.id !== id) })
}

export function clearCards(): void {
  set({ cards: [] })
}

/** The operator used a card: keep it longer, and follow on from it ("the next verse"). */
export function markUsed(id: string): void {
  const card = state.cards.find((c) => c.id === id)
  if (run && card) run.last = card.ref
  set({ cards: state.cards.map((c) => (c.id === id ? { ...c, used: true, seen: Date.now() } : c)) })
}

// ---------------------------------------------------------------- test hook

/** Only when Zamar was started with ZAMAR_LISTEN_TEST=1: feed words as if heard. */
function installTestHook(): void {
  const w = window as unknown as { zamarListenTest?: unknown }
  if (w.zamarListenTest) return
  w.zamarListenTest = {
    hear: async (text: string) => {
      if (run) await heardText(run, text)
    },
    state: () => state
  }
}
