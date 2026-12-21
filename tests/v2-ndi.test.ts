import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  cameraFrame,
  cleanCamera,
  cleanNdiOut,
  findNdiLibrary,
  FOURCC_BGRA,
  FOURCC_BGRX,
  fourcc,
  frameBytes,
  FramePacer,
  ndiLibraryCandidates,
  SEND_CREATE_LAYOUT,
  unpremultiply,
  VIDEO_FRAME_V2_LAYOUT
} from '../src/shared/v2/ndi'
import { openNdi } from '../src/main/v2/ndi-native'

describe('finding the NDI runtime', () => {
  const on = (platform: string, arch: string, env: Record<string, string>, files: string[]) =>
    findNdiLibrary({ platform, arch, env, exists: (p) => files.includes(p) })

  it('uses the folder NDI Tools records on Windows, newest NDI first', () => {
    const v6 = 'C:\\Program Files\\NDI\\NDI 6 Runtime\\v6'
    const v5 = 'C:\\Program Files\\NDI\\NDI 5 Runtime\\v5'
    const env = { NDI_RUNTIME_DIR_V6: v6, NDI_RUNTIME_DIR_V5: v5 }
    expect(on('win32', 'x64', env, [`${v5}\\Processing.NDI.Lib.x64.dll`, `${v6}\\Processing.NDI.Lib.x64.dll`])).toBe(`${v6}\\Processing.NDI.Lib.x64.dll`)
    expect(on('win32', 'x64', { NDI_RUNTIME_DIR_V5: v5 }, [`${v5}\\Processing.NDI.Lib.x64.dll`])).toBe(`${v5}\\Processing.NDI.Lib.x64.dll`)
  })

  it('finds the usual Windows install folder even without the setting, and the right file for ARM', () => {
    expect(on('win32', 'x64', {}, ['C:\\Program Files\\NDI\\NDI 6 Runtime\\v6\\Processing.NDI.Lib.x64.dll'])).toBe('C:\\Program Files\\NDI\\NDI 6 Runtime\\v6\\Processing.NDI.Lib.x64.dll')
    const arm = ndiLibraryCandidates({ platform: 'win32', arch: 'arm64', env: { NDI_RUNTIME_DIR_V6: 'D:\\NDI' } })
    expect(arm[0]).toBe('D:\\NDI\\Processing.NDI.Lib.arm64.dll')
    expect(arm.some((p) => p.includes('x64'))).toBe(false)
  })

  it('looks in /usr/local/lib and the NDI SDK folder on a Mac', () => {
    expect(on('darwin', 'arm64', {}, ['/usr/local/lib/libndi.dylib'])).toBe('/usr/local/lib/libndi.dylib')
    expect(on('darwin', 'x64', {}, ['/Library/NDI SDK for Apple/lib/macOS/libndi.dylib'])).toBe('/Library/NDI SDK for Apple/lib/macOS/libndi.dylib')
  })

  it('prefers libndi.so.6 on Linux', () => {
    expect(on('linux', 'x64', {}, ['/usr/lib/libndi.so.5', '/usr/lib/libndi.so.6'])).toBe('/usr/lib/libndi.so.6')
    expect(on('linux', 'x64', {}, ['/usr/lib/x86_64-linux-gnu/libndi.so.5'])).toBe('/usr/lib/x86_64-linux-gnu/libndi.so.5')
  })

  it('says not found when NDI is not installed, and survives an unreadable folder', () => {
    expect(on('win32', 'x64', {}, [])).toBeNull()
    expect(on('darwin', 'arm64', {}, [])).toBeNull()
    expect(
      findNdiLibrary({
        platform: 'linux',
        arch: 'x64',
        env: {},
        exists: (p) => {
          if (p.startsWith('/usr/lib/')) throw new Error('EACCES')
          return p === '/usr/local/lib/libndi.so.6'
        }
      })
    ).toBe('/usr/local/lib/libndi.so.6')
  })

  it('lets a test or support person point at a library directly', () => {
    expect(on('linux', 'x64', { ZAMAR_NDI_LIB: '/tmp/fake/libndi.so.6' }, ['/tmp/fake/libndi.so.6', '/usr/lib/libndi.so.6'])).toBe('/tmp/fake/libndi.so.6')
  })
})

describe('NDI frames', () => {
  it('packs FourCC codes like NDI_LIB_FOURCC', () => {
    expect(FOURCC_BGRA).toBe(0x41524742)
    expect(FOURCC_BGRX).toBe(0x58524742)
    expect(fourcc('UYVY')).toBe(0x59565955)
  })

  it('knows the size of a 1080p frame', () => {
    expect(frameBytes(1920, 1080)).toBe(8_294_400)
    expect(frameBytes(-1, 10)).toBe(0)
  })

  it('turns premultiplied colours into straight alpha, leaving solid and empty pixels alone', () => {
    const px = new Uint8Array([10, 20, 30, 255, 0, 0, 0, 0, 64, 64, 64, 128, 0, 0, 0, 100])
    unpremultiply(px)
    expect([...px.slice(0, 4)]).toEqual([10, 20, 30, 255])
    expect([...px.slice(4, 8)]).toEqual([0, 0, 0, 0])
    expect([...px.slice(8, 12)]).toEqual([128, 128, 128, 128])
    // A shadow (black) stays black.
    expect([...px.slice(12, 16)]).toEqual([0, 0, 0, 100])
  })
})

describe('frame pacing', () => {
  const fakeClock = () => {
    let t = 0
    const timers: { at: number; fn: () => void }[] = []
    return {
      now: () => t,
      later: (fn: () => void, ms: number) => {
        const h = { at: t + ms, fn }
        timers.push(h)
        return h
      },
      cancel: (h: unknown) => {
        const i = timers.indexOf(h as never)
        if (i >= 0) timers.splice(i, 1)
      },
      advance(ms: number) {
        t += ms
        for (const h of [...timers].sort((a, b) => a.at - b.at)) {
          if (h.at <= t) {
            timers.splice(timers.indexOf(h), 1)
            h.fn()
          }
        }
      }
    }
  }

  it('sends at once, then never faster than the frame rate', () => {
    const clock = fakeClock()
    let sent = 0
    const pacer = new FramePacer(33, clock, () => sent++)
    pacer.offer()
    expect(sent).toBe(1)
    pacer.done()
    pacer.offer()
    expect(sent).toBe(1)
    clock.advance(20)
    expect(sent).toBe(1)
    clock.advance(13)
    expect(sent).toBe(2)
  })

  it('never sends while the last frame is still going, and keeps only the newest drawing', () => {
    const clock = fakeClock()
    let sent = 0
    const pacer = new FramePacer(33, clock, () => sent++)
    pacer.offer()
    for (let i = 0; i < 10; i++) {
      clock.advance(10)
      pacer.offer()
    }
    // Still busy: nothing else went out, however many drawings came.
    expect(sent).toBe(1)
    expect(pacer.sending).toBe(true)
    pacer.done()
    expect(sent).toBe(2)
    pacer.done()
    expect(sent).toBe(2)
  })

  it('caps 60 drawings a second to 30 frames', () => {
    const clock = fakeClock()
    let sent = 0
    const pacer = new FramePacer(1000 / 30, clock, () => {
      sent++
      pacer.done()
    })
    for (let i = 0; i < 60; i++) {
      pacer.offer()
      clock.advance(1000 / 60)
    }
    expect(sent).toBeGreaterThanOrEqual(29)
    expect(sent).toBeLessThanOrEqual(31)
  })

  it('stops cleanly and recovers when sending throws', () => {
    const clock = fakeClock()
    let sent = 0
    const pacer = new FramePacer(33, clock, () => {
      sent++
      throw new Error('boom')
    })
    pacer.offer()
    expect(pacer.sending).toBe(false)
    pacer.offer()
    pacer.stop()
    clock.advance(100)
    expect(sent).toBe(1)
  })
})

describe('settings', () => {
  it('keeps NDI off unless asked', () => {
    expect(cleanNdiOut(null)).toEqual({ slides: false, words: false })
    expect(cleanNdiOut({ slides: true, words: 'yes' })).toEqual({ slides: true, words: false })
  })

  it('cannot turn on a camera that was never chosen, and keeps darkening in range', () => {
    expect(cleanCamera({ on: true })).toMatchObject({ on: false, deviceId: '' })
    expect(cleanCamera({ on: true, deviceId: 'abc', dim: 300 })).toMatchObject({ on: true, dim: 80 })
    expect(cleanCamera({ deviceId: 'abc', dim: 'x' }).dim).toBe(35)
    expect(cameraFrame(cleanCamera({ on: false, deviceId: 'abc' }))).toBeNull()
    expect(cameraFrame(cleanCamera({ on: true, deviceId: 'abc', label: 'USB', dim: 20 }))).toEqual({ deviceId: 'abc', label: 'USB', dim: 20 })
  })
})

// A stand-in NDI library built from tests/fixtures/ndi/fake-ndi.c, with the same C
// structures as the real one. Checks the FFI layout and the calls. Needs a C compiler.
const cc = (() => {
  if (process.platform !== 'linux' && process.platform !== 'darwin') return null
  try {
    execFileSync('cc', ['--version'], { stdio: 'ignore' })
    return 'cc'
  } catch {
    return null
  }
})()

describe.skipIf(!cc)('talking to an NDI library through FFI', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-ndi-'))
  const lib = path.join(dir, process.platform === 'darwin' ? 'libndi.dylib' : 'libndi.so.6')
  execFileSync(cc!, ['-shared', '-fPIC', '-O1', '-o', lib, path.join(__dirname, 'fixtures/ndi/fake-ndi.c')])
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const koffi = require('koffi')
  const probe = koffi.load(lib)
  const lastInt = probe.func('int fake_last_int(int)')
  const frames = probe.func('int fake_frames()')
  const lastName = probe.func('const char *fake_last_name()')
  const lastSum = probe.func('uint32_t fake_last_sum()')

  it('lays the structures out exactly like the C header', () => {
    expect(lastInt(10)).toBe(VIDEO_FRAME_V2_LAYOUT.size)
    expect(lastInt(11)).toBe(VIDEO_FRAME_V2_LAYOUT.p_data)
    expect(lastInt(12)).toBe(VIDEO_FRAME_V2_LAYOUT.timestamp)
    expect(lastInt(13)).toBe(SEND_CREATE_LAYOUT.size)
  })

  it('starts NDI, makes a named source and sends a 1080p frame with the right fields', async () => {
    const ndi = await openNdi(lib)
    expect(ndi.version).toContain('FAKE')
    const s = ndi.sender('Zamar – Slides')
    expect(lastName()).toBe('Zamar – Slides')
    const w = 1920
    const h = 1080
    const px = new Uint8Array(frameBytes(w, h))
    for (let i = 0; i < px.length; i++) px[i] = (i * 7) & 255
    s.send(px, w, h, false)
    expect(frames()).toBe(1)
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => lastInt(i))).toEqual([w, h, FOURCC_BGRX, 30, 1, 1, w * 4])
    expect(lastInt(7)).toBe(1) // timecode: let NDI make it
    expect(lastInt(8)).toBe(Math.trunc((w / h) * 1000))
    expect(lastInt(9)).toBe(1) // no metadata
    // NDI read the very bytes Zamar drew.
    let sum = 0
    for (let i = 0; i < px.length; i++) sum = (Math.imul(sum, 31) + px[i]) >>> 0
    expect(lastSum()).toBe(sum)
    s.send(px.subarray(0, 4 * 4 * 2), 4, 2, true)
    expect(lastInt(2) >>> 0).toBe(FOURCC_BGRA)
    expect(s.connections()).toBe(2)
    ndi.close()
    expect(s.connections()).toBe(-1)
  })

  it('reports a missing library plainly', async () => {
    await expect(openNdi(path.join(dir, 'nope.so'))).rejects.toThrow()
  })
})
