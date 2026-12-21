// The listening pack: the speech model, downloaded once into <library>/models and read
// from there afterwards with no internet. Each file is written as .part and renamed when
// whole, and a model counts as downloaded only when its ready.json is there, so a
// cut-off download never looks finished (and trying again fetches only what is missing).
// The WebAssembly runtime that runs the model ships with Zamar; this finds it.

import fs from 'node:fs'
import path from 'node:path'
import { MODEL_FILES, MODELS, RUNTIME_PREFIX, modelFileUrl, type ListenModelId } from '../../shared/later/listen'

export type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>

export class ListenPacks {
  /**
   * @param root where models are kept (<library>/models)
   * @param runtimeDirs where to look for the runtime: the built app's assets, then node_modules (when developing).
   */
  constructor(
    private root: string,
    private runtimeDirs: string[] = []
  ) {}

  modelDir(id: ListenModelId): string {
    return path.join(this.root, `whisper-${id}`)
  }

  installed(): ListenModelId[] {
    return (Object.keys(MODELS) as ListenModelId[]).filter((id) => fs.existsSync(path.join(this.modelDir(id), 'ready.json')))
  }

  /** The runtime's .wasm file, or null if this copy of Zamar was built without it. */
  runtimeFile(): string | null {
    for (const dir of this.runtimeDirs) {
      try {
        const f = fs.readdirSync(dir).find((n) => n.startsWith(RUNTIME_PREFIX) && n.endsWith('.wasm'))
        if (f) return path.join(dir, f)
      } catch {
        // not there
      }
    }
    return null
  }

  /** Download what is missing. Calls onProgress with bytes done and the expected total. */
  async download(id: ListenModelId, fetchFn: Fetch, onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<void> {
    const model = MODELS[id]
    if (this.installed().includes(id)) return
    // Sizes are guessed (the two .onnx files are nearly all of it) until each file's size is known.
    const guess = (f: string) => (f.endsWith('.onnx') ? (f.includes('encoder') ? 0.3 : 0.65) : 0.01) * model.mb * 1e6
    const jobs = MODEL_FILES.map((f) => ({ url: modelFileUrl(model, f), file: path.join(this.modelDir(id), f) }))
    const sizes = MODEL_FILES.map(guess)
    const done = jobs.map(() => 0)
    const report = () => onProgress(sum(done), Math.max(sum(sizes), sum(done)))
    report()
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i]
      if (fs.existsSync(j.file)) {
        done[i] = sizes[i] = fs.statSync(j.file).size
        report()
        continue
      }
      fs.mkdirSync(path.dirname(j.file), { recursive: true })
      const res = await fetchFn(j.url, { signal })
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${path.basename(j.file)}`)
      const len = Number(res.headers.get('content-length'))
      if (len > 0) sizes[i] = len
      const part = j.file + '.part'
      const out = fs.createWriteStream(part)
      try {
        const reader = res.body.getReader()
        let last = 0
        for (;;) {
          const { done: end, value } = await reader.read()
          if (end) break
          if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()))
          done[i] += value.byteLength
          const now = Date.now()
          if (now - last > 200) {
            last = now
            report()
          }
        }
        await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => (e ? reject(e) : resolve())))
      } catch (e) {
        out.destroy()
        fs.rmSync(part, { force: true })
        throw e
      }
      if (len > 0 && done[i] !== len) {
        fs.rmSync(part, { force: true })
        throw new Error(`${path.basename(j.file)} was cut off`)
      }
      fs.renameSync(part, j.file)
      report()
    }
    fs.writeFileSync(path.join(this.modelDir(id), 'ready.json'), JSON.stringify({ repo: model.repo, files: MODEL_FILES, at: new Date().toISOString() }))
  }

  /** Read a downloaded model and the runtime, to hand to the speech worker. */
  async load(id: ListenModelId): Promise<{ files: Record<string, Uint8Array>; runtime: Uint8Array }> {
    if (!this.installed().includes(id)) throw new Error('The listening pack is not downloaded')
    const runtime = this.runtimeFile()
    if (!runtime) throw new Error('The speech runtime is missing from this copy of Zamar')
    const files: Record<string, Uint8Array> = {}
    for (const f of MODEL_FILES) files[f] = await fs.promises.readFile(path.join(this.modelDir(id), f))
    return { files, runtime: await fs.promises.readFile(runtime) }
  }

  remove(id: ListenModelId): void {
    fs.rmSync(this.modelDir(id), { recursive: true, force: true })
  }
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0)
}
