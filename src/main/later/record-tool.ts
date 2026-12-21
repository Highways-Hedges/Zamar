// The streaming tool: ffmpeg, which sends the video to YouTube, Facebook or
// another server. It is large (about 25 MB), so it is not part of Zamar: one
// press downloads a pinned build, checks it, and keeps it in <library>/tools.

import { net } from 'electron'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { toolBuild, toolFileName, type ToolStatus } from '../../shared/later/record-logic'

export class StreamTool {
  private progress: number | null = null
  private error = ''
  private busy: Promise<void> | null = null

  constructor(
    private dir: string,
    private onChange: (s: ToolStatus) => void
  ) {}

  /** Where ffmpeg is, or null when it is not on this computer yet. ZAMAR_FFMPEG is for automated tests. */
  path(): string | null {
    const env = process.env.ZAMAR_FFMPEG
    if (env && fs.existsSync(env)) return env
    const p = path.join(this.dir, toolFileName(process.platform))
    return fs.existsSync(p) ? p : null
  }

  status(): ToolStatus {
    const b = toolBuild(process.platform, process.arch)
    return { ready: !!this.path(), available: !!b, progress: this.progress, error: this.error, size: b?.size ?? 0 }
  }

  /** Download and check it. Several presses share one download. */
  get(): Promise<void> {
    if (!this.busy) {
      this.busy = this.download().finally(() => {
        this.busy = null
        this.progress = null
        this.onChange(this.status())
      })
    }
    return this.busy
  }

  private async download(): Promise<void> {
    const b = toolBuild(process.platform, process.arch)
    if (!b) throw new Error('no-build')
    this.error = ''
    this.progress = 0
    this.onChange(this.status())
    fs.mkdirSync(this.dir, { recursive: true })
    const part = path.join(this.dir, 'ffmpeg.download')
    const final = path.join(this.dir, toolFileName(process.platform))
    try {
      // net.fetch goes through the computer's proxy settings, like the rest of Zamar.
      const res = await net.fetch(b.url)
      if (!res.ok || !res.body) throw new Error('download-failed')
      const hash = createHash('sha256')
      const out = fs.createWriteStream(part)
      let got = 0
      let lastTold = 0
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        got += value.length
        if (got > b.size) throw new Error('download-wrong')
        hash.update(value)
        if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()))
        const p = got / b.size
        if (p - lastTold > 0.02) {
          lastTold = p
          this.progress = p
          this.onChange(this.status())
        }
      }
      await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => (e ? reject(e) : resolve())))
      // A file that is not exactly the one checked when Zamar was made is never run.
      if (got !== b.size || hash.digest('hex') !== b.sha256) throw new Error('download-wrong')
      const data = fs.readFileSync(part)
      fs.writeFileSync(final + '.new', b.gzip ? zlib.gunzipSync(data) : data, { mode: 0o755 })
      fs.renameSync(final + '.new', final)
    } catch (e) {
      this.error = e instanceof Error && e.message === 'download-wrong' ? 'wrong' : 'failed'
      throw e
    } finally {
      fs.rmSync(part, { force: true })
      fs.rmSync(final + '.new', { force: true })
    }
  }
}
