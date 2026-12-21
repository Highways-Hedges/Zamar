// Speech to text, in a Web Worker so the operator window never stutters.
// Whisper runs through transformers.js on the CPU (WebAssembly, one thread). The model
// and runtime come from the listening pack in the library folder, handed over by the
// window: nothing is fetched from the internet here.

import { env, pipeline } from '@huggingface/transformers'

type In =
  | { type: 'load'; files: Record<string, Uint8Array>; runtime: Uint8Array; english: boolean }
  | { type: 'hear'; id: number; samples: Float32Array; language: string }

export type WorkerOut =
  | { type: 'ready'; ms: number }
  | { type: 'text'; id: number; text: string; ms: number }
  | { type: 'error'; id?: number; message: string }

const ctx = self as unknown as { postMessage(m: WorkerOut): void; onmessage: ((e: MessageEvent<In>) => void) | null }

/** Where transformers.js thinks the model lives; served from memory by env.fetch below. */
const PACK = '/zamar-pack/'
const MODEL = 'whisper'

type Asr = (audio: Float32Array, opts?: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>
let asr: Asr | null = null
let english = true

async function load(msg: Extract<In, { type: 'load' }>): Promise<void> {
  const files = msg.files
  english = msg.english
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = PACK
  env.useBrowserCache = false
  env.useWasmCache = false
  env.fetch = (async (url: string | URL) => {
    const name = String(url).split(`${PACK}${MODEL}/`)[1] ?? ''
    const data = files[decodeURIComponent(name)]
    if (!data) return new Response(null, { status: 404 })
    return new Response(data as unknown as BodyInit, { status: 200, headers: { 'content-length': String(data.byteLength) } })
  }) as typeof env.fetch
  const onnx = env.backends.onnx as { wasm?: { wasmBinary?: ArrayBufferLike | Uint8Array; wasmPaths?: unknown; numThreads?: number; proxy?: boolean } }
  if (onnx.wasm) {
    // The runtime from the pack; never the internet copy transformers.js would otherwise use.
    onnx.wasm.wasmBinary = msg.runtime
    delete onnx.wasm.wasmPaths
    // One thread leaves the rest of the computer (and the big screen) alone.
    onnx.wasm.numThreads = 1
    onnx.wasm.proxy = false
  }
  const started = performance.now()
  asr = (await pipeline('automatic-speech-recognition', MODEL, { device: 'wasm', dtype: 'q8' })) as unknown as Asr
  ctx.postMessage({ type: 'ready', ms: Math.round(performance.now() - started) })
}

async function hear(msg: Extract<In, { type: 'hear' }>): Promise<void> {
  if (!asr) throw new Error('not loaded')
  const started = performance.now()
  const opts: Record<string, unknown> = english ? {} : { task: 'transcribe', ...(msg.language ? { language: msg.language } : {}) }
  const out = await asr(msg.samples, opts)
  const text = Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text
  ctx.postMessage({ type: 'text', id: msg.id, text: text.trim(), ms: Math.round(performance.now() - started) })
}

ctx.onmessage = (e) => {
  const msg = e.data
  const run = msg.type === 'load' ? load(msg) : hear(msg)
  run.catch((err: unknown) => ctx.postMessage({ type: 'error', id: msg.type === 'hear' ? msg.id : undefined, message: err instanceof Error ? err.message : String(err) }))
}
