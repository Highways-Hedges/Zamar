// The phone remote's small web server. It listens only while the church has the
// remote turned on, answers only phones on the same local network, and every
// request that reads or changes the screen needs the pass key (from the QR code
// or by typing the PIN). No Electron here, so tests can run it directly.

import http from 'node:http'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { hostAllowed, isLocalAddress, parseCommand, type RemoteCommand, type RemoteFound, type RemoteView } from '../../shared/remote'
import { remotePage } from './page'

export interface RemoteHost {
  /** What is on screen now, for the phone. */
  view(): RemoteView
  /** The phone page's words, in the church's wording. */
  words(): Record<string, string>
  run(cmd: RemoteCommand): void
  find(q: string): RemoteFound
  /** Called when the number of connected phones changes. */
  onPhones?(n: number): void
}

export function newPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function newToken(): string {
  return randomBytes(24).toString('base64url')
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const MAX_BODY = 4096
const MAX_PHONES = 12
/** Wrong PINs allowed from one phone before it must wait. */
const PIN_TRIES = 5
const PIN_WAIT_MS = 60_000
/** Wrong PINs allowed from everyone together in one wait period. */
const PIN_TRIES_ALL = 30

export class RemoteServer {
  private server: http.Server | null = null
  private streams = new Set<http.ServerResponse>()
  private wrong = new Map<string, { count: number; until: number }>()
  private wrongAll = { count: 0, until: 0 }
  private beat: NodeJS.Timeout | null = null
  port = 0

  constructor(
    private host: RemoteHost,
    private pin: string,
    private token: string
  ) {}

  get running(): boolean {
    return !!this.server?.listening
  }

  get phones(): number {
    return this.streams.size
  }

  /** Start listening. Tries the next few ports when the first is taken. Returns the port. */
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
        // Keeps phone connections open through Wi-Fi routers that drop quiet ones.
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

  /** Change the PIN and pass key; every phone must connect again. */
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

  /** Send the screen's new state to every phone. */
  push(): void {
    if (!this.streams.size) return
    const data = `event: view\ndata: ${JSON.stringify(this.host.view())}\n\n`
    for (const s of this.streams) s.write(data)
  }

  /** The wording changed (Simple, Pro or language): phones load the page's words again. */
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
    const key = req.headers['x-zamar-key']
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
      // Only the building's own network, and only by plain address.
      if (!isLocalAddress(from) || !hostAllowed(req.headers.host)) return this.send(res, 403, { error: 'local-only' })
      const url = new URL(req.url ?? '/', 'http://zamar.local')
      const route = `${req.method} ${url.pathname}`

      if (route === 'GET /') {
        const nonce = randomBytes(16).toString('base64')
        return this.send(res, 200, remotePage(nonce), {
          'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'`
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
        // A phone's browser cannot add a header to this kind of request, so the key rides in the address.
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
      if (route === 'GET /api/find') return this.send(res, 200, this.host.find((url.searchParams.get('q') ?? '').slice(0, 120)))
      if (route === 'POST /api/do') {
        const cmd = parseCommand(await this.body(req))
        if (!cmd) return this.send(res, 400, { error: 'command' })
        this.host.run(cmd)
        return this.send(res, 200, this.host.view())
      }
      return this.send(res, 404, { error: 'not-found' })
    } catch {
      if (!res.headersSent) this.send(res, 400, { error: 'bad-request' })
      else res.end()
    }
  }
}
