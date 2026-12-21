// The preacher's own phone remote: a small web server, separate from the
// operator's phone remote (its own port, its own PIN and pass key), so a key
// from one never opens the other and each can be turned off on its own.
// The same rules as the operator's remote: only phones on the building's own
// network, plain addresses only, PIN tries limited, pass keys compared in
// constant time, small request bodies. No Electron here, so tests can run it.

import http from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { hostAllowed, isLocalAddress } from '../../shared/remote'
import { MAX_LIST_TEXT, parsePreacherCommand, type PreacherCommand, type PreacherView } from '../../shared/v2/preacher'
import { preacherPage } from './preacher-page'

export interface PreacherHost {
  view(): PreacherView
  words(): Record<string, string>
  /** Returns an answer for the phone (e.g. which verses were not understood), or null. */
  run(cmd: PreacherCommand): unknown
  onPhones?(n: number): void
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// A verse list in JSON, with room to spare; still far too small to hurt.
const MAX_BODY = MAX_LIST_TEXT * 2 + 512
/** A preacher, maybe a guest speaker and a worship leader: a few phones at most. */
const MAX_PHONES = 4
const PIN_TRIES = 5
const PIN_WAIT_MS = 60_000
const PIN_TRIES_ALL = 30

export class PreacherServer {
  private server: http.Server | null = null
  private streams = new Set<http.ServerResponse>()
  private wrong = new Map<string, { count: number; until: number }>()
  private wrongAll = { count: 0, until: 0 }
  private beat: NodeJS.Timeout | null = null
  port = 0

  constructor(
    private host: PreacherHost,
    private pin: string,
    private token: string
  ) {}

  get running(): boolean {
    return !!this.server?.listening
  }

  get phones(): number {
    return this.streams.size
  }

  async start(port: number, tries = 10, address = '0.0.0.0'): Promise<number> {
    await this.stop()
    let lastError: unknown
    for (let p = port; p < port + tries; p++) {
      const server = http.createServer((req, res) => void this.handle(req, res))
      server.requestTimeout = 15_000
      server.headersTimeout = 10_000
      try {
        await new Promise<void>((resolve, reject) => {
          server.once('error', reject)
          server.listen(p, address, () => {
            server.off('error', reject)
            resolve()
          })
        })
        this.server = server
        this.port = (server.address() as AddressInfo).port
        this.beat = setInterval(() => this.streams.forEach((s) => s.write(': still here\n\n')), 20_000)
        this.beat.unref()
        return this.port
      } catch (e) {
        lastError = e
        server.close()
        if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' && port !== 0) break
      }
    }
    throw lastError
  }

  async stop(): Promise<void> {
    if (this.beat) clearInterval(this.beat)
    this.beat = null
    const server = this.server
    this.server = null
    this.dropPhones()
    if (!server) return
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }

  setCode(pin: string, token: string): void {
    this.pin = pin
    this.token = token
    this.wrong.clear()
    this.wrongAll = { count: 0, until: 0 }
    this.dropPhones()
  }

  private dropPhones(): void {
    if (!this.streams.size) return
    for (const s of this.streams) s.end()
    this.streams.clear()
    this.host.onPhones?.(0)
  }

  push(): void {
    if (!this.streams.size) return
    const data = `event: view\ndata: ${JSON.stringify(this.host.view())}\n\n`
    for (const s of this.streams) s.write(data)
  }

  pushWords(): void {
    const data = `event: words\ndata: ${JSON.stringify(this.host.words())}\n\n`
    for (const s of this.streams) s.write(data)
    this.push()
  }

  private send(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(text),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      ...headers
    })
    res.end(text)
  }

  private allowed(req: http.IncomingMessage): boolean {
    const key = req.headers['x-zamar-preacher-key']
    return typeof key === 'string' && same(key, this.token)
  }

  private async body(req: http.IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
      size += (chunk as Buffer).length
      if (size > MAX_BODY) throw new Error('too big')
      chunks.push(chunk as Buffer)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    try {
      const from = req.socket.remoteAddress ?? ''
      if (!isLocalAddress(from) || !hostAllowed(req.headers.host)) return this.send(res, 403, { error: 'local-only' })
      const url = new URL(req.url ?? '/', 'http://zamar.local')
      const route = `${req.method} ${url.pathname}`

      if (route === 'GET /') {
        const nonce = randomBytes(16).toString('base64')
        return this.send(res, 200, preacherPage(nonce), {
          'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; media-src data:; base-uri 'none'; form-action 'none'`
        })
      }
      if (route === 'GET /api/words') return this.send(res, 200, this.host.words())

      if (route === 'POST /api/pair') {
        const now = Date.now()
        if (this.wrongAll.until > now && this.wrongAll.count >= PIN_TRIES_ALL) return this.send(res, 429, { error: 'wait' })
        const w = this.wrong.get(from)
        if (w && w.until > now && w.count >= PIN_TRIES) return this.send(res, 429, { error: 'wait' })
        const b = (await this.body(req)) as { pin?: unknown } | null
        const pin = typeof b?.pin === 'string' ? b.pin.replace(/\D/g, '') : ''
        if (pin.length === this.pin.length && same(pin, this.pin)) {
          this.wrong.delete(from)
          return this.send(res, 200, { key: this.token })
        }
        const next = w && w.until > now ? w : { count: 0, until: now + PIN_WAIT_MS }
        next.count++
        this.wrong.set(from, next)
        if (this.wrong.size > 500) this.wrong.clear()
        if (this.wrongAll.until <= now) this.wrongAll = { count: 0, until: now + PIN_WAIT_MS }
        this.wrongAll.count++
        return this.send(res, 401, { error: 'pin' })
      }

      if (route === 'GET /api/events') {
        if (!same(url.searchParams.get('k') ?? '', this.token)) return this.send(res, 401, { error: 'key' })
        if (this.streams.size >= MAX_PHONES) return this.send(res, 503, { error: 'full' })
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        })
        res.write(`retry: 2000\nevent: view\ndata: ${JSON.stringify(this.host.view())}\n\n`)
        this.streams.add(res)
        this.host.onPhones?.(this.streams.size)
        req.socket.setTimeout(0)
        res.on('close', () => {
          if (this.streams.delete(res)) this.host.onPhones?.(this.streams.size)
        })
        return
      }

      if (!url.pathname.startsWith('/api/')) return this.send(res, 404, { error: 'not-found' })
      if (!this.allowed(req)) return this.send(res, 401, { error: 'key' })

      if (route === 'GET /api/view') return this.send(res, 200, this.host.view())
      if (route === 'POST /api/do') {
        const cmd = parsePreacherCommand(await this.body(req))
        if (!cmd) return this.send(res, 400, { error: 'command' })
        const answer = this.host.run(cmd)
        return this.send(res, 200, { view: this.host.view(), answer: answer ?? null })
      }
      return this.send(res, 404, { error: 'not-found' })
    } catch {
      if (!res.headersSent) this.send(res, 400, { error: 'bad-request' })
      else res.end()
    }
  }
}
