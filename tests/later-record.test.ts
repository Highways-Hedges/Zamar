import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RECORD,
  DISK_STOP_BYTES,
  FILE_TYPES,
  STREAM_TYPES,
  SOUND_DEFAULT,
  bitrates,
  cleanRecordSettings,
  cleanStreamKey,
  diskLevel,
  elapsedText,
  extensionFor,
  ffmpegArgs,
  hideKeyIn,
  isH264,
  maskKey,
  minutesLeft,
  pickMime,
  reconnectDelay,
  recordingName,
  sizeText,
  streamTarget,
  toolBuild,
  toolFileName,
  validStreamKey,
  validStreamUrl,
  videoSize,
  withoutSound
} from '../src/shared/later/record-logic'
import { RECORD_HELP, RECORD_WORDS } from '../src/shared/later/record'
import { blockedWhenLocked } from '../src/shared/safety'

describe('recording file names', () => {
  const when = new Date(2026, 11, 27, 10, 30, 15)
  it('names the file by the date and time', () => {
    expect(recordingName(when, 'mp4')).toBe('Zamar 2026-12-27 10-30.mp4')
    expect(recordingName(new Date(2027, 0, 3, 9, 5), '.webm')).toBe('Zamar 2027-01-03 09-05.webm')
  })
  it('never overwrites a file from the same minute', () => {
    const taken = new Set(['Zamar 2026-12-27 10-30.mp4', 'Zamar 2026-12-27 10-30 (2).mp4'])
    expect(recordingName(when, 'mp4', (n) => taken.has(n))).toBe('Zamar 2026-12-27 10-30 (3).mp4')
  })
  it('uses no characters Windows forbids', () => {
    expect(recordingName(when, 'mp4')).not.toMatch(/[<>:"/\\|?*]/)
  })
})

describe('choosing the video type', () => {
  const supports = (list: string[]) => (t: string) => list.includes(t)
  it('prefers MP4 with AAC sound', () => {
    expect(pickMime(FILE_TYPES, supports(['video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']))).toBe('video/mp4;codecs=avc1,mp4a.40.2')
  })
  it('takes MP4 with Opus sound before WebM (what Linux Chromium offers)', () => {
    expect(pickMime(FILE_TYPES, supports(['video/webm;codecs=vp9,opus', 'video/mp4;codecs=avc1,opus', 'video/mp4']))).toBe('video/mp4;codecs=avc1,opus')
  })
  it('falls back to WebM, and to nothing', () => {
    expect(pickMime(FILE_TYPES, supports(['video/webm;codecs=vp8,opus', 'video/webm']))).toBe('video/webm;codecs=vp8,opus')
    expect(pickMime(FILE_TYPES, supports([]))).toBeNull()
  })
  it('survives a support check that throws', () => {
    expect(
      pickMime(['bad', 'video/webm'], (t) => {
        if (t === 'bad') throw new Error('nope')
        return true
      })
    ).toBe('video/webm')
  })
  it('prefers H.264 for the stream so ffmpeg need not encode again', () => {
    expect(pickMime(STREAM_TYPES, supports(STREAM_TYPES))).toBe('video/x-matroska;codecs=avc1,opus')
    expect(pickMime(STREAM_TYPES, supports(['video/webm;codecs=vp8,opus']))).toBe('video/webm;codecs=vp8,opus')
  })
  it('drops the sound codec when there is no sound', () => {
    expect(withoutSound('video/mp4;codecs=avc1,mp4a.40.2')).toBe('video/mp4;codecs=avc1')
    expect(withoutSound('video/webm;codecs=vp9,opus')).toBe('video/webm;codecs=vp9')
    expect(withoutSound('video/mp4;codecs="avc1,opus"')).toBe('video/mp4;codecs=avc1')
    expect(withoutSound('video/webm')).toBe('video/webm')
  })
  it('knows extensions and H.264', () => {
    expect(extensionFor('video/mp4;codecs=avc1,opus')).toBe('mp4')
    expect(extensionFor('video/webm;codecs=vp8')).toBe('webm')
    expect(extensionFor('video/x-matroska;codecs=avc1')).toBe('mkv')
    expect(isH264('video/x-matroska;codecs=avc1,opus')).toBe(true)
    expect(isH264('video/webm;codecs=h264')).toBe(true)
    expect(isH264('video/webm;codecs=vp8,opus')).toBe(false)
  })
})

describe('sizes and rates', () => {
  it('has two picture sizes at 30 frames a second', () => {
    expect(videoSize('720p')).toEqual({ width: 1280, height: 720, fps: 30 })
    expect(videoSize('1080p')).toEqual({ width: 1920, height: 1080, fps: 30 })
  })
  it('sends less over the internet than it saves', () => {
    for (const q of ['720p', '1080p'] as const) expect(bitrates(q, 'stream').video).toBeLessThan(bitrates(q, 'file').video)
    expect(bitrates('720p', 'stream').video).toBeLessThanOrEqual(4_000_000)
  })
})

describe('stream addresses and keys', () => {
  it('accepts rtmp and rtmps addresses only', () => {
    expect(validStreamUrl('rtmp://live.example.org/app')).toBe(true)
    expect(validStreamUrl('rtmps://a.rtmps.youtube.com:443/live2')).toBe(true)
    expect(validStreamUrl('https://youtube.com')).toBe(false)
    expect(validStreamUrl('rtmp://')).toBe(false)
    expect(validStreamUrl('rtmp://has space/app')).toBe(false)
    expect(validStreamUrl('')).toBe(false)
  })
  it('checks keys', () => {
    expect(validStreamKey('abcd-efgh-ijkl-mnop-qrst')).toBe(true)
    expect(validStreamKey('FB-1234567890-0-AbCdEf?s_bl=1&s_sw=0')).toBe(true)
    expect(validStreamKey('  /abcd-1234  ')).toBe(true)
    expect(validStreamKey('ab')).toBe(false)
    expect(validStreamKey('has space inside')).toBe(false)
    expect(cleanStreamKey('  /abcd ')).toBe('abcd')
  })
  it('never shows a whole key', () => {
    expect(maskKey('abcd-efgh-ijkl-mnop')).toBe('••••••••mnop')
    expect(maskKey('short')).toBe('••••••••')
    expect(maskKey('')).toBe('')
    expect(maskKey('abcd-efgh-ijkl-mnop')).not.toContain('abcd')
  })
  it('builds the full address', () => {
    expect(streamTarget('youtube', '', 'abcd-efgh')).toBe('rtmps://a.rtmps.youtube.com:443/live2/abcd-efgh')
    expect(streamTarget('facebook', 'ignored', 'FB-1?s=1')).toBe('rtmps://live-api-s.facebook.com:443/rtmp/FB-1?s=1')
    expect(streamTarget('custom', 'rtmp://my.server/live/', 'key1')).toBe('rtmp://my.server/live/key1')
    expect(streamTarget('custom', 'http://nope', 'key1')).toBeNull()
    expect(streamTarget('youtube', '', '')).toBeNull()
  })
  it('hides the key inside messages', () => {
    expect(hideKeyIn('rtmp://x/live2/secret-key-1234: Input/output error', 'secret-key-1234')).toBe('rtmp://x/live2/••••••••1234: Input/output error')
    expect(hideKeyIn('no key here', '')).toBe('no key here')
  })
})

describe('ffmpeg arguments', () => {
  const target = 'rtmps://a.rtmps.youtube.com:443/live2/key'
  const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1]
  it('passes H.264 on untouched and makes AAC sound', () => {
    const a = ffmpegArgs({ target, mime: 'video/x-matroska;codecs=avc1,opus', sound: true, quality: '720p' })
    expect(after(a, '-i')).toBe('pipe:0')
    expect(after(a, '-c:v')).toBe('copy')
    expect(after(a, '-c:a')).toBe('aac')
    expect(a).not.toContain('libx264')
    expect(a).not.toContain('anullsrc=channel_layout=stereo:sample_rate=48000')
    expect(after(a, '-f')).toBe('flv')
    expect(a[a.length - 1]).toBe(target)
    expect(a.filter((x) => x === '-map')).toHaveLength(2)
    expect(a).toContain('0:a:0')
  })
  it('turns VP8/VP9 into H.264 with a key picture every 2 seconds', () => {
    const a = ffmpegArgs({ target, mime: 'video/webm;codecs=vp8,opus', sound: true, quality: '1080p' })
    expect(after(a, '-c:v')).toBe('libx264')
    expect(after(a, '-preset')).toBe('veryfast')
    expect(after(a, '-g')).toBe('60')
    expect(after(a, '-keyint_min')).toBe('60')
    expect(after(a, '-b:v')).toBe('4500k')
    expect(after(a, '-pix_fmt')).toBe('yuv420p')
  })
  it('adds silence when no sound was chosen', () => {
    const a = ffmpegArgs({ target, mime: 'video/x-matroska;codecs=avc1', sound: false, quality: '720p' })
    expect(a).toContain('anullsrc=channel_layout=stereo:sample_rate=48000')
    expect(a).toContain('1:a:0')
    expect(a).toContain('-shortest')
  })
  it('keeps the target as one argument, never through a shell', () => {
    const a = ffmpegArgs({ target: 'rtmp://x/y/k;rm -rf', mime: 'video/webm', sound: true, quality: '720p' })
    expect(a[a.length - 1]).toBe('rtmp://x/y/k;rm -rf')
  })
})

describe('trying again', () => {
  it('waits longer each time, at most 30 seconds', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(reconnectDelay)).toEqual([0, 2, 4, 8, 16, 30, 30, 30])
  })
})

describe('the streaming tool', () => {
  it('has a pinned build for each computer Zamar runs on', () => {
    for (const [p, a] of [
      ['win32', 'x64'],
      ['win32', 'arm64'],
      ['darwin', 'x64'],
      ['darwin', 'arm64'],
      ['linux', 'x64']
    ]) {
      const b = toolBuild(p, a)
      expect(b, `${p}-${a}`).not.toBeNull()
      expect(b!.url).toMatch(/^https:\/\/github\.com\/eugeneware\/ffmpeg-static\/releases\/download\//)
      expect(b!.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(b!.size).toBeGreaterThan(10_000_000)
    }
    expect(toolBuild('win32', 'ia32')).toBeNull()
    expect(toolFileName('win32')).toBe('ffmpeg.exe')
    expect(toolFileName('darwin')).toBe('ffmpeg')
  })
})

describe('disk space', () => {
  const GB = 1024 ** 3
  const rate = bitrates('720p', 'file').video + bitrates('720p', 'file').audio
  it('is fine with plenty of room', () => {
    expect(diskLevel(50 * GB, rate)).toBe('ok')
    expect(diskLevel(null, rate)).toBe('ok')
  })
  it('warns with under half an hour left', () => {
    // 5.16 Mbit/s is about 0.65 MB a second: 1 GB is about 25 minutes after the reserve.
    expect(diskLevel(1 * GB, rate)).toBe('low')
    expect(diskLevel(2 * GB, rate)).toBe('ok')
  })
  it('will not go on below the reserve', () => {
    expect(diskLevel(DISK_STOP_BYTES - 1, rate)).toBe('critical')
  })
  it('works out minutes left', () => {
    expect(minutesLeft(DISK_STOP_BYTES + 60 * 1_000_000, 8_000_000)).toBe(1)
    expect(minutesLeft(0, 8_000_000)).toBe(0)
  })
})

describe('numbers for people', () => {
  it('shows sizes and times', () => {
    expect(sizeText(500)).toBe('500 bytes')
    expect(sizeText(1536)).toBe('1.5 KB')
    expect(sizeText(250 * 1024 * 1024)).toBe('250 MB')
    expect(sizeText(3.5 * 1024 ** 3)).toBe('3.5 GB')
    expect(elapsedText(0)).toBe('0:00')
    expect(elapsedText(75_400)).toBe('1:15')
    expect(elapsedText(3_723_000)).toBe('1:02:03')
  })
})

describe('settings', () => {
  it('cleans what was stored', () => {
    expect(cleanRecordSettings(null)).toEqual(DEFAULT_RECORD)
    expect(cleanRecordSettings({ source: 'camera', quality: '1080p', service: 'facebook', soundId: '' })).toMatchObject({ source: 'camera', quality: '1080p', service: 'facebook', soundId: SOUND_DEFAULT })
    expect(cleanRecordSettings({ source: 'nope', quality: 4, service: 'twitch' })).toMatchObject({ source: 'slides', quality: '720p', service: 'youtube' })
  })
})

describe('the Sunday lock', () => {
  it('lets recording and going online start and stop while locked', () => {
    for (const ch of ['record:start', 'record:stop', 'record:goLive', 'record:endLive', 'record:status', 'record:config', 'record:openFolder']) expect(blockedWhenLocked(ch), ch).toBe(false)
  })
  it('keeps the set-up from changing while locked', () => {
    for (const ch of ['record:save', 'record:saveKey', 'record:removeKey', 'record:chooseFolder', 'record:setupTool']) expect(blockedWhenLocked(ch), ch).toBe(true)
  })
})

describe('words and help', () => {
  it('has a help page', () => {
    expect(RECORD_HELP.length).toBeGreaterThan(0)
    for (const h of RECORD_HELP) {
      expect(RECORD_WORDS).toHaveProperty(h.title)
      expect(RECORD_WORDS).toHaveProperty(h.body)
    }
  })
})
