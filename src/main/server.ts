// A very small web server on this computer. The livestream caption page is
// served from it, so a streaming program (OBS, vMix) can show Zamar's words
// with a truly see-through background.
//
// It listens only on this computer unless `lan` is on. It serves nothing but
// the routes registered here; there is no way to reach other files.

import http from 'node:http'
import os from 'node:os'

export type Handler = (req: http.IncomingMessage, res: http.ServerResponse, url: URL) => void | Promise<void>

export class LocalServer {
  private server: http.Server | null = null
  private routes: { prefix: string; handler: Handler }[] = []
  private streams = new Map<string, Set<http.ServerResponse>>()
  private last = new Map<string, string>()
  private beat: NodeJS.Timeout | null = null
  port = 0
  lan = false
  error = ''

  /** Handle every GET whose path is `prefix` or starts with it (when prefix ends in "/"). */
  route(prefix: string, handler: Handler): void {
    this.routes.push({ prefix, handler })
    this.routes.sort((a, b) => b.prefix.length - a.prefix.length)
  }

  /** A path that pushes messages to the page as they happen (server-sent events). */
  events(path: string): void {
    this.streams.set(path, new Set())
    this.route(path, (req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      const last = this.last.get(path)
      if (last) res.write(`data: ${last}\n\n`)
      const set = this.streams.get(path)!
      set.add(res)
      req.on('close', () => set.delete(res))
    })
  }

  /** Send to every page listening on `path`; a page that connects later gets the latest one first. */
  push(path: string, payload: unknown): void {
    const text = JSON.stringify(payload)
    this.last.set(path, text)
    for (const res of this.streams.get(path) ?? []) res.write(`data: ${text}\n\n`)
  }

  get running(): boolean {
    return !!this.server?.listening
  }

  listeners(path: string): number {
    return this.streams.get(path)?.size ?? 0
  }

  async start(opts: { port: number; lan: boolean }): Promise<boolean> {
    await this.stop()
    this.port = opts.port
    this.lan = opts.lan
    this.error = ''
    const server = http.createServer((req, res) => void this.handle(req, res))
    this.server = server
    return new Promise((resolve) => {
      server.once('error', (e: NodeJS.ErrnoException) => {
        this.error = e.code === 'EADDRINUSE' ? 'in-use' : e.code === 'EACCES' ? 'not-allowed' : 'failed'
        this.server = null
        resolve(false)
      })
      server.listen(opts.port, opts.lan ? '0.0.0.0' : '127.0.0.1', () => {
        // Keeps idle connections from being dropped by anything in between.
        this.beat = setInterval(() => {
          for (const set of this.streams.values()) for (const res of set) res.write(': still here\n\n')
        }, 25_000)
        resolve(true)
      })
    })
  }

  async stop(): Promise<void> {
    if (this.beat) clearInterval(this.beat)
    this.beat = null
    const server = this.server
    this.server = null
    if (!server) return
    for (const set of this.streams.values()) {
      for (const res of set) res.end()
      set.clear()
    }
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end()
        return
      }
      // A web page elsewhere must not reach this server through a made-up name (DNS rebinding).
      if (!allowedHost(req.headers.host, this.port, this.lan)) {
        res.writeHead(403).end()
        return
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      // "/" alone means only the front page, never everything.
      const route = this.routes.find((r) => (r.prefix.length > 1 && r.prefix.endsWith('/') ? url.pathname.startsWith(r.prefix) : url.pathname === r.prefix))
      if (!route) {
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found')
        return
      }
      await route.handler(req, res, url)
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  }
}

/** This computer's addresses on the local network, e.g. 192.168.1.20. */
export function lanAddresses(): string[] {
  const out: string[] = []
  for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address)
  return out
}

/** Only requests addressed to this computer by number (or "localhost") are answered. */
export function allowedHost(host: string | undefined, port: number, lan: boolean, addresses: string[] = lanAddresses()): boolean {
  if (!host) return false
  const m = /^(\[[0-9a-f:]+\]|[^:]+)(?::(\d+))?$/i.exec(host.trim())
  if (!m) return false
  if (m[2] !== undefined && Number(m[2]) !== port) return false
  const name = m[1].toLowerCase()
  if (name === 'localhost' || name === '127.0.0.1' || name === '[::1]') return true
  return lan && addresses.includes(name)
}
