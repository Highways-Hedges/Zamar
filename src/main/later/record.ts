// Recording and streaming from inside Zamar: the main-process side.
// A church with no OBS and no streaming computer presses Record (and Go live)
// in Zamar's top bar. Hidden windows make the video (record-session.ts); this
// file saves it to disk as it comes, and hands it to ffmpeg to go online
// (record-stream.ts). Start and stop keep working under the Sunday lock;
// changing the set-up does not (the channel names see to that).

import { app, dialog, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { LaterParts, LaterFeature } from './parts'
import { getSetting, setSetting } from '../library'
import { RecordSession } from './record-session'
import { StreamRunner } from './record-stream'
import { StreamTool } from './record-tool'
import { readKey, writeKey } from './record-key'
import {
  FILE_TYPES,
  STREAM_TYPES,
  bitrates,
  cleanRecordSettings,
  cleanStreamKey,
  maskKey,
  diskLevel,
  extensionFor,
  minutesLeft,
  recordingName,
  streamTarget,
  validStreamKey,
  validStreamUrl,
  type DiskLevel,
  type RecordSettings,
  type RecordSetup,
  type RecordStatus
} from '../../shared/later/record-logic'

const SETTINGS_KEY = 'record.settings'
/** How long the recorder page may take to start or finish a video. */
const START_MS = 15_000
const STOP_MS = 6_000
/** If the hidden recorder crashes, start again into a new file at most this often in 10 minutes. */
const MAX_RESTARTS = 3

interface Recording {
  gen: number
  folder: string
  file: string
  out: fs.WriteStream | null
  bytes: number
  startedAt: number
  disk: DiskLevel
  minutesLeft: number | null
  bitsPerSecond: number
  started: (mime: string) => void
  stopped: () => void
  /** Settles when the recorder has handed over the last piece. */
  done: Promise<void>
}

function defaultFolder(): string {
  let base: string
  try {
    base = app.getPath('videos')
  } catch {
    base = app.getPath('documents')
  }
  return path.join(base, 'Zamar Recordings')
}

async function freeBytes(folder: string): Promise<number | null> {
  try {
    const s = await fs.promises.statfs(folder)
    return Number(s.bavail) * Number(s.bsize)
  } catch {
    return null
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, code: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(code)), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      }
    )
  })
}

export function setupRecord(p: LaterParts): LaterFeature {
  const { lib } = p
  const settings = (): RecordSettings => cleanRecordSettings(getSetting<unknown>(lib, SETTINGS_KEY, null))
  const folderOf = (s: RecordSettings) => s.folder || defaultFolder()

  let session: RecordSession | null = null
  let opening: Promise<RecordSession> | null = null
  let rec: Recording | null = null
  let fileGen = 0
  let problem = ''
  let lastFile = ''
  let tick: NodeJS.Timeout | null = null
  let restarts: number[] = []
  // Read once at start-up (the key store answers asynchronously), then kept in memory.
  let key = ''
  void readKey().then((k) => {
    key = k
    tell()
  })

  const tool = new StreamTool(path.join(lib.root, 'tools'), (s) => p.broadcast('record:tool', s))

  const status = (): RecordStatus => {
    const s = settings()
    return {
      recording: rec && rec.startedAt ? { startedAt: rec.startedAt, file: path.basename(rec.file), bytes: rec.bytes, disk: rec.disk, minutesLeft: rec.minutesLeft } : null,
      stream: runner.state,
      streamReady: !!tool.path() && !!streamTarget(s.service, s.customUrl, key),
      problem,
      service: s.service,
      folder: folderOf(s)
    }
  }
  const tell = () => p.broadcast('record:status', status())

  const runner = new StreamRunner({
    ffmpeg: () => tool.path(),
    startRecorder: (gen) => {
      const q = settings().quality
      const bits = bitrates(q, 'stream')
      void ensureSession()
        .then((s) => s.start('stream', gen, { target: 'stream', mimeTypes: STREAM_TYPES, videoBits: bits.video, audioBits: bits.audio }))
        .catch((e) => runner.recorderFailed(gen, String(e instanceof Error ? e.message : e)))
    },
    stopRecorder: () => session?.stop('stream'),
    onChange: tell
  })

  // ---- the hidden windows

  const ensureSession = (): Promise<RecordSession> => {
    if (session) return Promise.resolve(session)
    if (opening) return opening
    const s = new RecordSession(p, settings(), {
      started: (t, gen, mime) => {
        if (t === 'stream') runner.recorderStarted(gen, mime)
        else if (rec && rec.gen === gen) rec.started(mime)
      },
      chunk: (t, gen, data) => {
        if (t === 'stream') return runner.chunk(gen, data)
        if (!rec || rec.gen !== gen || !rec.out) return
        rec.out.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength))
        rec.bytes += data.byteLength
      },
      stopped: (t, gen) => {
        if (t === 'file' && rec && rec.gen === gen) rec.stopped()
      },
      failed: (t, gen, why) => {
        if (t === 'stream') return runner.recorderFailed(gen, why)
        if (rec && rec.gen === gen) {
          problem = 'failed'
          void stopRecording()
        }
      },
      level: (n) => p.broadcast('record:level', n),
      gone: () => {
        if (session === s) session = null
        void recover()
      }
    })
    opening = s
      .open()
      .then(() => {
        session = s
        return s
      })
      .catch((e) => {
        s.close()
        throw e
      })
      .finally(() => {
        opening = null
      })
    return opening
  }

  /** Close the hidden windows when nothing needs them. */
  const closeIfIdle = () => {
    if (rec || runner.wanted || opening) return
    session?.close()
    session = null
  }

  /** The hidden recorder crashed: the video so far is on disk; carry on into a new file. */
  const recover = async () => {
    const was = rec
    const now = Date.now()
    restarts = restarts.filter((t) => now - t < 10 * 60_000)
    if (was) {
      was.out?.end()
      lastFile = was.file
      rec = null
      stopTick()
    }
    if (restarts.length >= MAX_RESTARTS) {
      problem = 'crashed'
      runner.stop()
      tell()
      return
    }
    restarts.push(now)
    problem = 'restarted'
    try {
      if (was) await startRecording()
      if (runner.wanted) runner.again()
    } catch {
      problem = 'crashed'
    }
    tell()
  }

  // ---- recording to a file

  const checkDisk = async () => {
    const r = rec
    if (!r) return
    const free = await freeBytes(r.folder)
    if (rec !== r) return
    r.disk = diskLevel(free, r.bitsPerSecond)
    r.minutesLeft = free === null ? null : minutesLeft(free, r.bitsPerSecond)
    if (r.disk === 'critical') {
      // Stop while the file is still whole, rather than when the disk is full.
      problem = 'diskFull'
      void stopRecording()
    }
  }

  const startTick = () => {
    stopTick()
    let n = 0
    tick = setInterval(() => {
      if (++n % 10 === 0) void checkDisk()
      tell()
    }, 1000)
  }
  const stopTick = () => {
    if (tick) clearInterval(tick)
    tick = null
  }

  async function startRecording(): Promise<RecordStatus> {
    if (rec) return status()
    const s = settings()
    const folder = folderOf(s)
    try {
      fs.mkdirSync(folder, { recursive: true })
    } catch {
      throw new Error('folder')
    }
    const bits = bitrates(s.quality, 'file')
    const bitsPerSecond = bits.video + bits.audio
    const free = await freeBytes(folder)
    if (diskLevel(free, bitsPerSecond) === 'critical') throw new Error('noSpace')
    problem = problem === 'restarted' ? problem : ''
    const sess = await ensureSession()
    const gen = ++fileGen
    let started!: (mime: string) => void
    let stopped!: () => void
    const startedP = new Promise<string>((r) => (started = r))
    const stoppedP = new Promise<void>((r) => (stopped = r))
    const r: Recording = { gen, folder, file: '', out: null, bytes: 0, startedAt: 0, disk: diskLevel(free, bitsPerSecond), minutesLeft: free === null ? null : minutesLeft(free, bitsPerSecond), bitsPerSecond, started: () => {}, stopped, done: stoppedP }
    // The file is made as soon as the recorder says which kind of video it makes,
    // before the first piece arrives, and every piece is written as it comes:
    // if the computer crashes, everything up to that moment is kept.
    r.started = (mime) => {
      const name = recordingName(new Date(), extensionFor(mime), (n) => fs.existsSync(path.join(folder, n)))
      r.file = path.join(folder, name)
      r.out = fs.createWriteStream(r.file, { flags: 'wx' })
      r.out.on('error', () => {
        if (rec === r) {
          problem = 'write'
          void stopRecording()
        }
      })
      started(mime)
    }
    rec = r
    sess.start('file', gen, { target: 'file', mimeTypes: FILE_TYPES, videoBits: bits.video, audioBits: bits.audio })
    try {
      await withTimeout(startedP, START_MS, 'timeout')
    } catch (e) {
      rec = null
      closeIfIdle()
      throw e
    }
    r.startedAt = Date.now()
    if (sess.warning) problem = sess.warning
    startTick()
    tell()
    return status()
  }

  async function stopRecording(): Promise<RecordStatus> {
    const r = rec
    if (!r) return status()
    session?.stop('file')
    try {
      await withTimeout(r.done, STOP_MS, 'timeout')
    } catch {
      // the recorder did not answer: keep what was written
    }
    await new Promise<void>((resolve) => (r.out ? r.out.end(() => resolve()) : resolve()))
    if (rec === r) rec = null
    lastFile = r.file
    stopTick()
    closeIfIdle()
    tell()
    return status()
  }

  // ---- going online

  async function goLive(): Promise<RecordStatus> {
    if (runner.wanted) return status()
    const s = settings()
    if (!key) throw new Error('noKey')
    if (!tool.path()) throw new Error('noTool')
    const target = streamTarget(s.service, s.customUrl, key)
    if (!target) throw new Error(s.service === 'custom' && !validStreamUrl(s.customUrl) ? 'badUrl' : 'badKey')
    problem = ''
    const sess = await ensureSession()
    if (sess.warning) problem = sess.warning
    runner.start({ target, key, quality: s.quality, sound: sess.sound })
    return status()
  }

  function endLive(): RecordStatus {
    runner.stop()
    closeIfIdle()
    return status()
  }

  // ---- the big screen changed: the hidden copies follow it

  let framesQueued = false
  const framesChanged = () => {
    if (!session || framesQueued) return
    framesQueued = true
    queueMicrotask(() => {
      framesQueued = false
      try {
        session?.pushFrames()
      } catch {
        // never let the recording trouble the big screen
      }
    })
  }
  // Every change on the big screen passes through these two; follow them without changing what they do.
  const origProjectorSend = p.projector.send.bind(p.projector)
  p.projector.send = () => {
    origProjectorSend()
    framesChanged()
  }
  const origExtrasSend = p.extras.send.bind(p.extras)
  p.extras.send = () => {
    origExtrasSend()
    framesChanged()
  }

  // ---- what the operator window asks

  const setup = async (): Promise<RecordSetup> => {
    const s = settings()
    const folder = folderOf(s)
    return { settings: s, folder, key: { hasKey: !!key, masked: maskKey(key) }, tool: tool.status(), freeBytes: await freeBytes(fs.existsSync(folder) ? folder : path.dirname(folder)) }
  }

  p.handle('record:status', () => status())
  p.handle('record:config', () => setup())
  p.handle('record:start', () => startRecording())
  p.handle('record:stop', () => stopRecording())
  p.handle('record:goLive', () => goLive())
  p.handle('record:endLive', () => endLive())
  p.handle('record:dismiss', () => {
    problem = ''
    tell()
  })
  p.handle('record:openFolder', async () => {
    const folder = folderOf(settings())
    if (lastFile && fs.existsSync(lastFile)) return shell.showItemInFolder(lastFile)
    fs.mkdirSync(folder, { recursive: true })
    await shell.openPath(folder)
  })
  // ---- set-up: refused under the Sunday lock by their names
  p.handle('record:save', async (_e, patch: Partial<RecordSettings>) => {
    const next = cleanRecordSettings({ ...settings(), ...(patch && typeof patch === 'object' ? patch : {}) })
    setSetting(lib, SETTINGS_KEY, next)
    tell()
    return setup()
  })
  p.handle('record:chooseFolder', async () => {
    const win = p.window()
    const opts = { defaultPath: folderOf(settings()), properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[] }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (!r.canceled && r.filePaths[0]) setSetting(lib, SETTINGS_KEY, { ...settings(), folder: r.filePaths[0] })
    return setup()
  })
  p.handle('record:saveKey', async (_e, raw: string) => {
    const k = cleanStreamKey(String(raw ?? ''))
    if (!validStreamKey(k)) throw new Error('badKey')
    await writeKey(k)
    key = k
    tell()
    return setup()
  })
  p.handle('record:removeKey', async () => {
    await writeKey('')
    key = ''
    tell()
    return setup()
  })
  p.handle('record:setupTool', async () => {
    try {
      await tool.get()
    } catch {
      // the tool's status says what went wrong
    }
    tell()
    return setup()
  })

  return {
    stop() {
      stopTick()
      runner.destroy()
      // Quitting: what was written is kept; the last second may be lost.
      rec?.out?.end()
      rec = null
      session?.close()
      session = null
      p.projector.send = origProjectorSend
      p.extras.send = origExtrasSend
    }
  }
}

