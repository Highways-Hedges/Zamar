import { afterEach, describe, expect, it } from 'vitest'
import http from 'node:http'
import { checkContrast, contrastRatio, luminance, parseColour, type Rgb } from '../src/shared/contrast'
import { allowedHost, LocalServer } from '../src/main/server'

describe('contrast guard', () => {
  const fill = (c: Rgb, n = 100): Rgb[] => Array.from({ length: n }, () => c)
  const base = { color: '#FFFFFF', background: '#0B1A2E', picture: null, video: false, dim: 0, guard: true }

  it('measures contrast the usual way', () => {
    expect(contrastRatio(luminance(parseColour('#fff')), luminance(parseColour('#000')))).toBeCloseTo(21, 5)
    expect(contrastRatio(luminance(parseColour('#777777')), luminance(parseColour('#777777')))).toBe(1)
    expect(parseColour('#abc')).toEqual([170, 187, 204])
  })

  it('is happy with white on navy and unhappy with white on white', () => {
    expect(checkContrast(base).state).toBe('ok')
    const bad = checkContrast({ ...base, background: '#FFFFFF' })
    expect(bad.state).toBe('poor')
    expect(bad.guardDim).toBe(0)
  })

  it('darkens a bright picture just enough for white words', () => {
    const r = checkContrast({ ...base, picture: fill([230, 230, 220]) })
    expect(r.state).toBe('fixed')
    expect(r.guardDim).toBeGreaterThan(0)
    expect(r.guardDim % 5).toBe(0)
    expect(r.ratio!).toBeGreaterThanOrEqual(4.5)
    // One step less would not have been enough.
    const less = checkContrast({ ...base, picture: fill([230, 230, 220]), dim: r.guardDim - 5, guard: false })
    expect(less.ratio!).toBeLessThan(4.5)
  })

  it('leaves a dark picture alone, and respects darkening the church already chose', () => {
    expect(checkContrast({ ...base, picture: fill([20, 30, 40]) })).toMatchObject({ state: 'ok', guardDim: 0 })
    expect(checkContrast({ ...base, picture: fill([230, 230, 220]), dim: 80 })).toMatchObject({ state: 'ok', guardDim: 0 })
  })

  it('judges by the bright part of a mixed picture', () => {
    const mixed = [...fill([10, 10, 10], 70), ...fill([250, 250, 250], 30)]
    expect(checkContrast({ ...base, picture: mixed }).state).toBe('fixed')
  })

  it('does nothing when switched off, cannot help dark words, and cannot measure a video', () => {
    expect(checkContrast({ ...base, picture: fill([230, 230, 220]), guard: false })).toMatchObject({ state: 'poor', guardDim: 0 })
    expect(checkContrast({ ...base, color: '#000000', picture: fill([15, 15, 15]) })).toMatchObject({ state: 'poor', guardDim: 0 })
    expect(checkContrast({ ...base, video: true })).toEqual({ ratio: null, state: 'unknown', guardDim: 0 })
  })
})

describe('local web server for the livestream caption', () => {
  let server: LocalServer | null = null
  afterEach(async () => {
    await server?.stop()
    server = null
  })

  const get = (port: number, path: string, host?: string) =>
    new Promise<{ status: number; body: string; type: string }>((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port, path, headers: host ? { Host: host } : {} }, (res) => {
        let body = ''
        res.on('data', (d) => (body += d))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body, type: String(res.headers['content-type'] ?? '') }))
      })
      req.on('error', reject)
    })

  async function started(): Promise<number> {
    server = new LocalServer()
    server.route('/', (_req, res) => void res.writeHead(200).end('front'))
    server.route('/hello', (_req, res) => void res.writeHead(200, { 'Content-Type': 'text/plain' }).end('hi'))
    server.route('/files/', (_req, res, url) => void res.writeHead(200).end(url.pathname))
    server.events('/events')
    for (let port = 47610; port < 47630; port++) if (await server.start({ port, lan: false })) return port
    throw new Error('no free port')
  }

  it('serves only its routes, and only GET', async () => {
    const port = await started()
    expect(await get(port, '/hello')).toMatchObject({ status: 200, body: 'hi' })
    expect((await get(port, '/files/a.js')).body).toBe('/files/a.js')
    expect((await get(port, '/')).body).toBe('front')
    expect((await get(port, '/other')).status).toBe(404)
    expect((await get(port, '/main/index.js')).status).toBe(404)
    expect((await get(port, '/hello/more')).status).toBe(404)
    const post = await new Promise<number>((resolve) => http.request({ host: '127.0.0.1', port, path: '/hello', method: 'POST' }, (r) => resolve(r.statusCode ?? 0)).end())
    expect(post).toBe(405)
  })

  it('refuses a request that names another host', async () => {
    const port = await started()
    expect((await get(port, '/hello', 'evil.example')).status).toBe(403)
    expect((await get(port, '/hello', `localhost:${port}`)).status).toBe(200)
    expect(allowedHost('127.0.0.1:4826', 4826, false)).toBe(true)
    expect(allowedHost('127.0.0.1:9999', 4826, false)).toBe(false)
    expect(allowedHost('192.168.1.20:4826', 4826, false, ['192.168.1.20'])).toBe(false)
    expect(allowedHost('192.168.1.20:4826', 4826, true, ['192.168.1.20'])).toBe(true)
    expect(allowedHost('192.168.1.99:4826', 4826, true, ['192.168.1.20'])).toBe(false)
    expect(allowedHost(undefined, 4826, true)).toBe(false)
  })

  it('pushes frames to a listening page, latest first for a late joiner', async () => {
    const port = await started()
    server!.push('/events', { n: 1 })
    const seen: string[] = []
    const req = http.get({ host: '127.0.0.1', port, path: '/events' }, (res) => {
      expect(res.headers['content-type']).toBe('text/event-stream')
      res.on('data', (d) => seen.push(String(d)))
    })
    await new Promise((r) => setTimeout(r, 150))
    expect(server!.listeners('/events')).toBe(1)
    server!.push('/events', { n: 2 })
    await new Promise((r) => setTimeout(r, 150))
    expect(seen.join('')).toBe('data: {"n":1}\n\ndata: {"n":2}\n\n')
    req.destroy()
  })

  it('says when the port is taken', async () => {
    const port = await started()
    const second = new LocalServer()
    expect(await second.start({ port, lan: false })).toBe(false)
    expect(second.error).toBe('in-use')
    expect(second.running).toBe(false)
  })
})
