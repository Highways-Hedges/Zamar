// Control over the web, for Stream Deck "Website" buttons and Companion's
// Generic HTTP module: simple addresses like
//   http://127.0.0.1:4812/api/next?key=…
// It listens only on this computer unless the church allows other computers,
// and every request needs the key, even from this computer, so a web page open
// in a browser here can never black the screen. No Electron here.

import http from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { isLocalAddress } from '../../shared/remote'
import { httpArgs, httpPath, parseControl, type ArgValue, type ControlAction, type ControlState } from '../../shared/v2/control'
import { allowedHost, lanAddresses } from '../server'

export interface HttpControlHost {
  run(a: ControlAction): void
  state(): ControlState
}

const MAX_BODY = 4096
/** Wrong keys allowed from one address in a minute before its tries are refused for a while. */
const WRONG_TRIES = 30
const WRONG_WAIT_MS = 60_000

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export class HttpControlServer {
  private server: http.Server | null = null
  private wrong = new Map<string, { count: number; until: number }>()
  port = 0
  lan = false
  problem: '' | 'in-use' | 'failed' = ''

  constructor(
    private host: HttpControlHost,
    private key: () => string,
    /** For tests: the computer's own network addresses. */
    private addresses: () => string[] = lanAddresses
  ) {}

  get running(): boolean {
    return !!this.server?.listening
  }

  /** Start on exactly this port: buttons already set up must keep working, so it never moves to another. */
  async start(port: number, lan: boolean): Promise<boolean> {
    await this.stop()
    this.lan = lan
    this.problem = ''
    const server = http.createServer((req, res) => void this.handle(req, res))
    server.requestTimeout = 10_000
    server.headersTimeout = 5_000
    server.keepAliveTimeout = 5_000
    server.maxHeadersCount = 50
    return new Promise((resolve) => {
      server.once('error', (e: NodeJS.ErrnoException) => {
        this.problem = e.code === 'EADDRINUSE' || e.code === 'EACCES' ? 'in-use' : 'failed'
        server.close()
        resolve(false)
      })
      server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
        this.server = server
        this.port = (server.address() as AddressInfo).port
        resolve(true)
      })
    })
  }

  /** A new key was made: old wrong tries no longer count. */
  forgetTries(): void {
    this.wrong.clear()
  }

  async stop(): Promise<void> {
    const server = this.server
    this.server = null
    if (!server) return
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }

  private send(res: http.ServerResponse, status: number, body: unknown): void {
    const text = JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(text),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY'
    })
    res.end(text)
  }

  /** The key, from ?key=, an X-Zamar-Key header, or "Authorization: Bearer …". */
  private keyOf(req: http.IncomingMessage, url: URL): string {
    const q = url.searchParams.get('key')
    if (q) return q
    const h = req.headers['x-zamar-key']
    if (typeof h === 'string') return h
    const auth = req.headers.authorization
    if (typeof auth === 'string' && /^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, '').trim()
    return ''
  }

  /** Values sent in a POST body: JSON ({"value": 3}), a form (value=3) or plain text. */
  private async bodyArgs(req: http.IncomingMessage): Promise<ArgValue[]> {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
      size += (chunk as Buffer).length
      if (size > MAX_BODY) throw new Error('too big')
      chunks.push(chunk as Buffer)
    }
    const text = Buffer.concat(chunks).toString('utf8').trim()
    if (!text) return []
    const type = String(req.headers['content-type'] ?? '')
    if (text.startsWith('{') || type.includes('json')) {
      const b = JSON.parse(text) as Record<string, unknown>
      if (!b || typeof b !== 'object' || Array.isArray(b)) return []
      for (const k of ['value', 'n', 'on', 'minutes', 'text']) {
        const v = b[k]
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return [v]
      }
      return []
    }
    if (type.includes('x-www-form-urlencoded') || /^\w+=/.test(text)) return httpArgs(new URLSearchParams(text))
    return [text]
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    try {
      const from = req.socket.remoteAddress ?? ''
      // A web page elsewhere must not reach Zamar through a made-up name (DNS rebinding),
      // and with other computers allowed, only computers in the building may connect.
      if (!allowedHost(req.headers.host, this.port, this.lan, this.addresses()) || !isLocalAddress(from)) {
        return this.send(res, 403, { ok: false, error: 'not-allowed' })
      }
      // Stream Decks and Companion never send Origin; scripts on web pages do.
      if (req.headers.origin !== undefined) return this.send(res, 403, { ok: false, error: 'not-allowed' })
      if (req.method !== 'GET' && req.method !== 'POST') return this.send(res, 405, { ok: false, error: 'method' })
      const url = new URL(req.url ?? '/', 'http://localhost')
      const path = httpPath(url.pathname)
      if (!path) return this.send(res, 404, { ok: false, error: 'not-found' })

      const now = Date.now()
      const w = this.wrong.get(from)
      if (w && w.until > now && w.count >= WRONG_TRIES) return this.send(res, 429, { ok: false, error: 'wait' })
      const key = this.keyOf(req, url)
      if (!key || !same(key, this.key())) {
        const next = w && w.until > now ? w : { count: 0, until: now + WRONG_WAIT_MS }
        next.count++
        this.wrong.set(from, next)
        if (this.wrong.size > 500) this.wrong.clear()
        return this.send(res, 401, { ok: false, error: 'key' })
      }

      const args = req.method === 'POST' ? await this.bodyArgs(req) : []
      const parsed = parseControl(path, args.length ? args : httpArgs(url.searchParams))
      if (parsed === null) return this.send(res, 404, { ok: false, error: 'unknown-command' })
      if (parsed !== 'state' && parsed !== 'ignore') this.host.run(parsed)
      return this.send(res, 200, { ok: true, ...this.host.state() })
    } catch {
      if (!res.headersSent) this.send(res, 400, { ok: false, error: 'bad-request' })
      else res.end()
    }
  }
}
