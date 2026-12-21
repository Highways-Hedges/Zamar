// The hidden recorder page. It gathers the picture (the hidden copy of the big
// screen, or the camera with the words laid over it) and the sound, and makes
// the video with the browser's own recorder. Pieces go to the main process
// every second: to the file, and to ffmpeg when going online. Both can run at
// once; each gets its own recorder so either can stop or start again alone.

import { SOUND_DEFAULT, SOUND_NONE, pickMime, withoutSound, type RecorderJob, type RecorderStart } from '../../shared/later/record-logic'

type Target = 'file' | 'stream'

interface Bridge {
  send(channel: string, ...args: unknown[]): void
  on(channel: string, cb: (...args: any[]) => void): () => void
}

interface CaptionPiece {
  x: number
  y: number
  width: number
  height: number
  fullWidth: number
  fullHeight: number
  /** Blue, green, red, alpha (premultiplied), as Chromium draws off-screen pages. */
  data: Uint8Array
}

const bridge = (window as unknown as { zamarRecorder: Bridge }).zamarRecorder

let mixed: MediaStream | null = null
let hasSound = false
const recorders: Partial<Record<Target, { r: MediaRecorder; gen: number }>> = {}

// ---------------------------------------------------------------- devices

/** The chosen device, found by its id or else by its name; undefined means the computer's usual one. */
async function findDevice(kind: MediaDeviceKind, id: string, label: string): Promise<{ deviceId?: string; missing: boolean }> {
  const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === kind)
  if (id && list.some((d) => d.deviceId === id)) return { deviceId: id, missing: false }
  const byName = label ? list.find((d) => d.label === label) : undefined
  if (byName) return { deviceId: byName.deviceId, missing: false }
  return { deviceId: undefined, missing: !!(id || label) }
}

/** Sound exactly as it comes in: echo and noise cancelling would spoil music. */
async function openSound(job: RecorderJob): Promise<{ stream: MediaStream | null; warning: string }> {
  if (job.soundId === SOUND_NONE) return { stream: null, warning: '' }
  const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } }
  const want = job.soundId === SOUND_DEFAULT ? { deviceId: undefined, missing: false } : await findDevice('audioinput', job.soundId, job.soundLabel)
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: want.deviceId ? { ...plain, deviceId: { exact: want.deviceId } } : plain, video: false })
    return { stream, warning: want.missing ? 'soundFallback' : '' }
  } catch {
    // The chosen input is busy or gone: the computer's usual one is better than none.
    if (!want.deviceId) throw new Error('sound')
    const stream = await navigator.mediaDevices.getUserMedia({ audio: plain, video: false }).catch(() => {
      throw new Error('sound')
    })
    return { stream, warning: 'soundFallback' }
  }
}

function watchLevel(stream: MediaStream): void {
  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Float32Array(analyser.fftSize)
  setInterval(() => {
    analyser.getFloatTimeDomainData(buf)
    let peak = 0
    for (const v of buf) peak = Math.max(peak, Math.abs(v))
    bridge.send('rec:level', Math.min(1, peak))
  }, 150)
}

// ---------------------------------------------------------------- the picture

async function slidesPicture(job: RecorderJob): Promise<MediaStreamTrack> {
  // Chromium's own way to film one of the app's windows; works while the window is hidden.
  const constraints = {
    audio: false,
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: job.slidesSourceId, maxWidth: job.width, maxHeight: job.height, maxFrameRate: job.fps } }
  } as unknown as MediaStreamConstraints
  const s = await navigator.mediaDevices.getUserMedia(constraints).catch(() => {
    throw new Error('picture')
  })
  return s.getVideoTracks()[0]
}

async function openCamera(job: RecorderJob): Promise<{ track: MediaStreamTrack; warning: string }> {
  const want = await findDevice('videoinput', job.cameraId, job.cameraLabel)
  const size = { width: { ideal: job.width }, height: { ideal: job.height }, frameRate: { ideal: job.fps } }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: want.deviceId ? { ...size, deviceId: { exact: want.deviceId } } : size })
    return { track: s.getVideoTracks()[0], warning: want.missing ? 'cameraFallback' : '' }
  } catch {
    if (!want.deviceId) throw new Error('camera')
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: size }).catch(() => {
      throw new Error('camera')
    })
    return { track: s.getVideoTracks()[0], warning: 'cameraFallback' }
  }
}

/** The words, kept at the size the caption page was drawn at. */
const caption = document.createElement('canvas')
const captionCtx = caption.getContext('2d')!

function captionPiece(p: CaptionPiece): void {
  if (caption.width !== p.fullWidth || caption.height !== p.fullHeight) {
    caption.width = p.fullWidth
    caption.height = p.fullHeight
  }
  const img = new ImageData(p.width, p.height)
  const s = p.data
  const d = img.data
  for (let i = 0; i + 3 < s.length && i + 3 < d.length; i += 4) {
    const a = s[i + 3]
    if (!a) continue
    const k = 255 / a
    d[i] = Math.min(255, s[i + 2] * k)
    d[i + 1] = Math.min(255, s[i + 1] * k)
    d[i + 2] = Math.min(255, s[i] * k)
    d[i + 3] = a
  }
  captionCtx.putImageData(img, p.x, p.y)
  bridge.send('rec:captionDone')
}

/** Fill the picture with the camera, cutting off the edges rather than leaving black bars. */
function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number): void {
  if (!sw || !sh) return
  const k = Math.max(w / sw, h / sh)
  const dw = sw * k
  const dh = sh * k
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

/** The camera with the words over it, as a new picture track. */
function cameraWithWords(cam: MediaStreamTrack, job: RecorderJob): MediaStreamTrack {
  const { width: w, height: h } = job
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  const g = window as unknown as { MediaStreamTrackProcessor?: any; MediaStreamTrackGenerator?: any }
  if (g.MediaStreamTrackProcessor && g.MediaStreamTrackGenerator) {
    // Driven by the camera's own frames: no timers, and it keeps going while the window is hidden.
    const out = new g.MediaStreamTrackGenerator({ kind: 'video' })
    const writer = out.writable.getWriter()
    const reader = new g.MediaStreamTrackProcessor({ track: cam }).readable.getReader()
    void (async () => {
      for (;;) {
        const { value: frame, done } = await reader.read()
        if (done) break
        const ts = frame.timestamp
        drawCover(ctx, frame, frame.displayWidth, frame.displayHeight, w, h)
        frame.close()
        if (caption.width) ctx.drawImage(caption, 0, 0, w, h)
        try {
          await writer.write(new VideoFrame(canvas, { timestamp: ts }))
        } catch {
          break
        }
      }
    })()
    return out as MediaStreamTrack
  }
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = new MediaStream([cam])
  void video.play()
  setInterval(() => {
    drawCover(ctx, video, video.videoWidth, video.videoHeight, w, h)
    if (caption.width) ctx.drawImage(caption, 0, 0, w, h)
  }, 1000 / job.fps)
  return canvas.captureStream(job.fps).getVideoTracks()[0]
}

// ---------------------------------------------------------------- making the video

async function prepare(job: RecorderJob): Promise<string> {
  const warnings: string[] = []
  const sound = await openSound(job)
  if (sound.warning) warnings.push(sound.warning)
  let picture: MediaStreamTrack
  if (job.source === 'camera') {
    const cam = await openCamera(job)
    if (cam.warning) warnings.push(cam.warning)
    picture = cameraWithWords(cam.track, job)
  } else picture = await slidesPicture(job)
  picture.addEventListener('ended', () => {
    for (const [t, x] of Object.entries(recorders)) bridge.send('rec:failed', t, x.gen, 'picture')
  })
  hasSound = !!sound.stream
  mixed = new MediaStream([picture, ...(sound.stream?.getAudioTracks() ?? [])])
  if (sound.stream) watchLevel(sound.stream)
  return warnings[0] ?? ''
}

function start(target: Target, gen: number, how: RecorderStart): void {
  stop(target)
  if (!mixed) return bridge.send('rec:failed', target, gen, 'picture')
  const types = hasSound ? how.mimeTypes : how.mimeTypes.map(withoutSound)
  const mime = pickMime(types, (t) => MediaRecorder.isTypeSupported(t))
  if (!mime) return bridge.send('rec:failed', target, gen, 'format')
  // A key picture every 2 seconds, as YouTube and Facebook ask; it also makes a damaged file easier to rescue.
  const options = { mimeType: mime, videoBitsPerSecond: how.videoBits, audioBitsPerSecond: how.audioBits, videoKeyFrameIntervalDuration: 2000 } as MediaRecorderOptions
  const r = new MediaRecorder(mixed, options)
  // Pieces are sent in order, even though reading each one takes a moment.
  let chain = Promise.resolve()
  r.ondataavailable = (e) => {
    if (!e.data.size) return
    const blob = e.data
    chain = chain.then(async () => bridge.send('rec:chunk', target, gen, new Uint8Array(await blob.arrayBuffer())))
  }
  r.onstop = () => {
    chain = chain.then(() => bridge.send('rec:stopped', target, gen))
  }
  r.onerror = () => bridge.send('rec:failed', target, gen, 'recorder')
  recorders[target] = { r, gen }
  r.start(1000)
  bridge.send('rec:started', target, gen, mime)
}

function stop(target: Target): void {
  const x = recorders[target]
  delete recorders[target]
  if (x && x.r.state !== 'inactive') x.r.stop()
}

bridge.on('rec:job', (job: RecorderJob) => {
  prepare(job).then(
    (warning) => bridge.send('rec:prepared', { ok: true, warning }),
    (e) => bridge.send('rec:prepared', { ok: false, error: e instanceof Error ? e.message : String(e) })
  )
})
bridge.on('rec:start', (target: Target, gen: number, how: RecorderStart) => start(target, gen, how))
bridge.on('rec:stop', (target: Target) => stop(target))
bridge.on('rec:caption', (p: CaptionPiece) => captionPiece(p))
bridge.send('rec:ready')
