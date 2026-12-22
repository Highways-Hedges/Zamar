// Piece D, "Safety and files": converting old videos, extra backups, bringing
// back one song, and the check that runs by itself.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  cleanSchedule,
  cleanTime,
  convertArgs,
  dueCheck,
  durationFrom,
  firstLinesOf,
  isOldVideo,
  manualToRemove,
  parseWindowsDrives,
  progressFrom,
  targetKey,
  timeStamp,
  USB_FOLDER,
  type CheckSchedule
} from '../src/shared/next/keep-logic'
import { DEFAULT_THEME, type Theme } from '../src/shared/types'
import { addMedia } from '../src/main/media'
import { migrate, SCHEMA_VERSION } from '../src/main/migrations'
import { deleteSong, getSong, saveSong, searchSongs, songHistory } from '../src/main/songs'
import { addServiceItem, createService } from '../src/main/services'
import { listBackups } from '../src/main/v1b/folder'
import { convertFile, oldVideos, resolveTarget } from '../src/main/next/keep-convert'
import { backupSongs, restoreSong } from '../src/main/next/keep-songs'
import { backupSizes, copyToDrive, manualBackup, mountedUnder, useBackupFrom } from '../src/main/next/keep-usb'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-keep-'))
const song = (title: string, lyrics: string) => ({ title, lyrics, author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 })

function library() {
  const root = tmp()
  const mediaDir = path.join(root, 'media')
  const backupsDir = path.join(root, 'backups')
  fs.mkdirSync(mediaDir)
  fs.mkdirSync(backupsDir)
  const db = new DatabaseSync(path.join(root, 'zamar.db'))
  migrate(db)
  return { root, mediaDir, backupsDir, db }
}

describe('the check that runs by itself', () => {
  const sunday10: CheckSchedule = { on: true, times: [{ day: 0, time: '10:00' }], lastRun: '' }
  // 27 December 2026 is a Sunday.
  const at = (h: number, m: number, day = 27) => new Date(2026, 11, day, h, m)

  it('runs in the half hour before the service and not otherwise', () => {
    expect(dueCheck(sunday10, at(9, 29))).toBeNull()
    expect(dueCheck(sunday10, at(9, 30))).toEqual({ key: '2026-12-27 10:00', serviceAt: at(10, 0).getTime() })
    expect(dueCheck(sunday10, at(9, 59))?.key).toBe('2026-12-27 10:00')
    expect(dueCheck(sunday10, at(10, 0))).toBeNull()
    expect(dueCheck(sunday10, at(9, 45, 26))).toBeNull()
  })

  it('runs once for each service, and again the next week', () => {
    const ran = { ...sunday10, lastRun: '2026-12-27 10:00' }
    expect(dueCheck(ran, at(9, 40))).toBeNull()
    expect(dueCheck(ran, new Date(2027, 0, 3, 9, 40))?.key).toBe('2027-01-03 10:00')
  })

  it('does nothing when turned off', () => {
    expect(dueCheck({ ...sunday10, on: false }, at(9, 40))).toBeNull()
  })

  it('handles two services in a morning and one just after midnight', () => {
    const two: CheckSchedule = { on: true, times: [{ day: 0, time: '09:00' }, { day: 0, time: '09:20' }, { day: 1, time: '00:10' }], lastRun: '' }
    expect(dueCheck(two, at(8, 55))?.key).toBe('2026-12-27 09:00')
    expect(dueCheck({ ...two, lastRun: '2026-12-27 09:00' }, at(8, 55))?.key).toBe('2026-12-27 09:20')
    expect(dueCheck(two, at(23, 50))?.key).toBe('2026-12-28 00:10')
  })

  it('tidies what was saved', () => {
    expect(cleanTime('9:5')).toBe('09:05')
    expect(cleanTime('24:00')).toBeNull()
    expect(cleanTime('soon')).toBeNull()
    const s = cleanSchedule({ on: 1, times: [{ day: 3, time: '19:30' }, { day: 0, time: '10:00' }, { day: 0, time: '10:00' }, { day: 9, time: '10:00' }, { day: 1, time: 'x' }], lastRun: 5 })
    expect(s).toEqual({ on: true, times: [{ day: 0, time: '10:00' }, { day: 3, time: '19:30' }], lastRun: '' })
    expect(cleanSchedule(null)).toEqual({ on: false, times: [{ day: 0, time: '10:00' }], lastRun: '' })
  })
})

describe('old videos', () => {
  it('knows an old video by its ending', () => {
    for (const f of ['a.wmv', 'B.AVI', 'x.y.mpg', 'clip.mkv']) expect(isOldVideo(f)).toBe(true)
    for (const f of ['a.mp4', 'b.webm', 'c.mov', 'wmv', 'd.jpg']) expect(isOldVideo(f)).toBe(false)
  })

  it('asks ffmpeg for an MP4 any computer plays', () => {
    const args = convertArgs('/in/a.wmv', '/out/b.part')
    expect(args[args.indexOf('-i') + 1]).toBe('/in/a.wmv')
    expect(args[args.indexOf('-c:v') + 1]).toBe('libx264')
    expect(args[args.indexOf('-pix_fmt') + 1]).toBe('yuv420p')
    expect(args[args.indexOf('-c:a') + 1]).toBe('aac')
    // The output does not end in .mp4 while it is written, so the kind is named.
    expect(args[args.indexOf('-f') + 1]).toBe('mp4')
    expect(args[args.length - 1]).toBe('/out/b.part')
    // A video with no sound must still convert.
    expect(args).toContain('0:a:0?')
  })

  it('reads the length and how far along from ffmpeg', () => {
    expect(durationFrom('  Duration: 00:03:25.40, start: 0.000000, bitrate: 512 kb/s')).toBeCloseTo(205.4)
    expect(durationFrom('  Duration: N/A, start')).toBeNull()
    expect(progressFrom('frame=10\nout_time_us=102700000\nprogress=continue\n', 205.4)).toBeCloseTo(0.5)
    expect(progressFrom('out_time_ms=999999999999\n', 10)).toBe(1)
    expect(progressFrom('frame=10\n', 10)).toBeNull()
    expect(progressFrom('out_time_us=5\n', null)).toBeNull()
  })

  it('lists the old videos Zamar knows and finds what a button points at', () => {
    const lib = library()
    const theme: Theme = { ...DEFAULT_THEME, backgroundVideo: 'bg.avi' }
    for (const f of ['old.wmv', 'new.mp4', 'bg.avi']) fs.writeFileSync(path.join(lib.mediaDir, f), 'x'.repeat(10))
    const old = addMedia(lib.db, { file: 'old.wmv', kind: 'video', name: 'Welcome' })
    addMedia(lib.db, { file: 'new.mp4', kind: 'video', name: 'Fine' })
    addMedia(lib.db, { file: 'lost.wmv', kind: 'video', name: 'Lost' })
    const ctx = { db: lib.db, mediaDir: lib.mediaDir, theme: () => theme }
    const list = oldVideos(ctx, 'Moving background')
    expect(list.map((v) => [v.name, v.ext, targetKey(v.target)])).toEqual([
      ['Moving background', '.AVI', 'bg'],
      ['Welcome', '.WMV', `m${old.id}`]
    ])
    const svc = createService(lib.db, 'Sunday')
    const items = addServiceItem(lib.db, svc.id, { kind: 'media', mediaId: old.id }, 'Welcome')
    expect(resolveTarget(ctx, { kind: 'serviceItem', serviceItemId: items[0].id })).toEqual({ file: 'old.wmv', mediaId: old.id, name: 'Welcome' })
    expect(resolveTarget(ctx, { kind: 'background' })?.file).toBe('bg.avi')
    expect(resolveTarget(ctx, { kind: 'media', mediaId: 999 })).toBeNull()
  })

  const ffmpeg = ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg'].find((p) => fs.existsSync(p))
  it.skipIf(!ffmpeg)('really converts a small .avi to an MP4 and keeps the old file', async () => {
    const lib = library()
    const avi = path.join(lib.mediaDir, 'clip.avi')
    execFileSync(ffmpeg!, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=321x241:rate=10:duration=2', '-c:v', 'mpeg4', avi])
    const seen: (number | null)[] = []
    const r = await convertFile(ffmpeg!, lib.mediaDir, avi, (p) => seen.push(p)).done
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.file).toMatch(/^[0-9a-f]{32}\.mp4$/)
    const out = fs.readFileSync(path.join(lib.mediaDir, r.file))
    expect(out.subarray(4, 8).toString()).toBe('ftyp')
    expect(fs.existsSync(avi)).toBe(true)
    // Nothing half-made is left behind.
    expect(fs.readdirSync(lib.mediaDir).sort()).toEqual(['clip.avi', r.file].sort())
    expect(seen.some((p) => p !== null && p > 0)).toBe(true)
  }, 30_000)

  it.skipIf(!ffmpeg)('says so when a file is not a video, and leaves nothing behind', async () => {
    const lib = library()
    fs.writeFileSync(path.join(lib.mediaDir, 'bad.wmv'), 'this is not a video')
    const r = await convertFile(ffmpeg!, lib.mediaDir, path.join(lib.mediaDir, 'bad.wmv')).done
    expect(r).toMatchObject({ ok: false, reason: 'failed' })
    expect(fs.readdirSync(lib.mediaDir)).toEqual(['bad.wmv'])
    expect(await convertFile(ffmpeg!, lib.mediaDir, path.join(lib.mediaDir, 'none.wmv')).done).toEqual({ ok: false, reason: 'missing' })
  })
})

describe('back up now and the USB stick', () => {
  it('makes a backup at once and keeps only the newest few made by hand', () => {
    const lib = library()
    saveSong(lib.db, song('Amazing Grace', 'Amazing grace'))
    const names: string[] = []
    for (let i = 0; i < 12; i++) names.push(manualBackup(lib.db, lib.backupsDir, new Date(2026, 11, 22, 9, i)))
    fs.writeFileSync(path.join(lib.backupsDir, 'zamar-2026-12-01.db'), fs.readFileSync(path.join(lib.backupsDir, names[11])))
    const left = fs.readdirSync(lib.backupsDir).sort()
    expect(left).toEqual(['zamar-2026-12-01.db', ...names.slice(2)].sort())
    // They show in the list of backups with the rest.
    const listed = listBackups(lib.backupsDir)
    expect(listed).toHaveLength(11)
    expect(listed.every((b) => b.songs === 1)).toBe(true)
    expect(manualToRemove(['zamar-manual-1.db', 'zamar-2026-01-01.db'], 0)).toEqual(['zamar-manual-1.db'])
    expect(timeStamp(new Date(2026, 0, 5, 7, 8, 9))).toBe('2026-01-05-0708')
  })

  it('copies a checked backup to the stick, with pictures when asked, and never over an earlier one', async () => {
    const lib = library()
    saveSong(lib.db, song('Amazing Grace', 'Amazing grace'))
    fs.writeFileSync(path.join(lib.mediaDir, 'pic.jpg'), 'picture')
    fs.writeFileSync(path.join(lib.mediaDir, 'half.mp4.part'), 'half')
    const stick = tmp()
    fs.writeFileSync(path.join(stick, 'sermon.docx'), 'mine')
    const now = new Date(2026, 11, 22, 9, 31)
    expect(backupSizes(lib.root, lib.mediaDir)).toMatchObject({ mediaBytes: 7, mediaFiles: 1 })

    const steps: number[] = []
    const a = await copyToDrive(lib.db, lib.mediaDir, stick, true, (p) => steps.push(p.done / p.total), now)
    expect(a.ok).toBe(true)
    if (!a.ok) return
    expect(a.folder).toBe(path.join(stick, USB_FOLDER, '2026-12-22-0931'))
    expect(fs.readdirSync(a.folder).sort()).toEqual(['READ ME.txt', 'media', 'zamar.db'])
    expect(fs.readdirSync(path.join(a.folder, 'media'))).toEqual(['pic.jpg'])
    expect(a.files).toBe(2)
    expect(steps[steps.length - 1]).toBe(1)
    const copy = new DatabaseSync(path.join(a.folder, 'zamar.db'), { readOnly: true })
    expect((copy.prepare('SELECT title FROM songs').get() as { title: string }).title).toBe('Amazing Grace')
    copy.close()

    const b = await copyToDrive(lib.db, lib.mediaDir, stick, false, undefined, now)
    expect(b.ok && b.folder).toBe(path.join(stick, USB_FOLDER, '2026-12-22-0931 (2)'))
    expect(b.ok && fs.readdirSync(b.folder).sort()).toEqual(['READ ME.txt', 'zamar.db'])
    expect(fs.readFileSync(path.join(stick, 'sermon.docx'), 'utf8')).toBe('mine')
  })

  it('says when the stick cannot be written to', async () => {
    const lib = library()
    const file = path.join(tmp(), 'not-a-folder')
    fs.writeFileSync(file, '')
    expect(await copyToDrive(lib.db, lib.mediaDir, file, false)).toMatchObject({ ok: false, reason: 'notWritable' })
  })

  it('takes a backup from a stick into the list, with the pictures Zamar lacks', async () => {
    const old = library()
    saveSong(old.db, song('Be Thou My Vision', 'Be thou my vision'))
    fs.writeFileSync(path.join(old.mediaDir, 'cross.jpg'), 'from the stick')
    fs.writeFileSync(path.join(old.mediaDir, 'both.jpg'), 'stick version')
    const stick = tmp()
    const made = await copyToDrive(old.db, old.mediaDir, stick, true)
    if (!made.ok) throw new Error('copy failed')

    const lib = library()
    fs.writeFileSync(path.join(lib.mediaDir, 'both.jpg'), 'mine')
    const r = useBackupFrom(path.join(made.folder, 'zamar.db'), lib.backupsDir, lib.mediaDir, SCHEMA_VERSION, new Date(2026, 11, 22, 9, 31, 5))
    expect(r).toEqual({ ok: true, file: 'zamar-from-usb-2026-12-22-093105.db', mediaAdded: 1 })
    expect(fs.readFileSync(path.join(lib.mediaDir, 'cross.jpg'), 'utf8')).toBe('from the stick')
    expect(fs.readFileSync(path.join(lib.mediaDir, 'both.jpg'), 'utf8')).toBe('mine')
    expect(listBackups(lib.backupsDir).map((b) => [b.file, b.songs])).toEqual([['zamar-from-usb-2026-12-22-093105.db', 1]])

    const junk = path.join(stick, 'junk.db')
    fs.writeFileSync(junk, 'not a database')
    expect(useBackupFrom(junk, lib.backupsDir, lib.mediaDir, SCHEMA_VERSION)).toEqual({ ok: false, reason: 'broken' })
    expect(useBackupFrom(path.join(made.folder, 'zamar.db'), lib.backupsDir, lib.mediaDir, SCHEMA_VERSION - 1)).toEqual({ ok: false, reason: 'newer' })
  })

  it('finds sticks from what the computer says', () => {
    expect(parseWindowsDrives('{"DeviceID":"E:","VolumeName":"CHURCH","FreeSpace":1000}')).toEqual([{ path: 'E:\\', name: 'CHURCH (E:)', freeBytes: 1000 }])
    expect(parseWindowsDrives('[{"DeviceID":"E:","VolumeName":"","FreeSpace":"5"},{"DeviceID":"F:","VolumeName":null,"FreeSpace":null},{"DeviceID":"..\\\\x"}]').map((d) => d.name)).toEqual(['E:', 'F:'])
    expect(parseWindowsDrives('')).toEqual([])
    expect(parseWindowsDrives('Get-CimInstance : not found')).toEqual([])
    const volumes = tmp()
    fs.mkdirSync(path.join(volumes, 'CHURCH'))
    fs.mkdirSync(path.join(volumes, '.hidden'))
    fs.writeFileSync(path.join(volumes, 'a-file'), '')
    if (process.platform !== 'win32') fs.symlinkSync('/', path.join(volumes, 'Macintosh HD'))
    expect(mountedUnder(volumes).map((d) => d.name)).toEqual(['CHURCH'])
    expect(mountedUnder(path.join(volumes, 'nothing-here'))).toEqual([])
  })
})

describe('bring back one song', () => {
  function withBackup() {
    const lib = library()
    const grace = saveSong(lib.db, song('Amazing Grace', 'Verse 1\nAmazing gr[D]ace, how sweet the sound\nThat saved a wretch like me'))
    const vision = saveSong(lib.db, song('Be Thou My Vision', 'Be thou my vision'))
    const rock = saveSong(lib.db, song('Rock of Ages', 'Rock of ages, cleft for me'))
    const svc = createService(lib.db, 'Sunday')
    addServiceItem(lib.db, svc.id, { kind: 'song', songId: rock.id }, 'Rock of Ages')
    const backup = path.join(lib.backupsDir, manualBackup(lib.db, lib.backupsDir))
    return { ...lib, grace, vision, rock, svc, backup }
  }

  it('lists only the songs that are gone or different now', () => {
    const l = withBackup()
    expect(backupSongs(l.db, l.backup)).toEqual({ songs: [], same: 3 })
    saveSong(l.db, { ...l.grace, lyrics: 'Someone pasted the wrong words' })
    deleteSong(l.db, l.rock.id)
    saveSong(l.db, song('A New Song', 'Written after the backup'))
    expect(backupSongs(l.db, l.backup)).toEqual({
      songs: [
        { id: l.grace.id, title: 'Amazing Grace', author: '', state: 'changed', firstLines: 'Amazing grace, how sweet the sound / That saved a wretch like me' },
        { id: l.rock.id, title: 'Rock of Ages', author: '', state: 'gone', firstLines: 'Rock of ages, cleft for me' }
      ],
      same: 1
    })
    expect(backupSongs(l.db, path.join(l.backupsDir, 'nothing.db'))).toBeNull()
  })

  it('gives a changed song its old words back and keeps the newer ones in its history', () => {
    const l = withBackup()
    saveSong(l.db, { ...l.grace, lyrics: 'Someone pasted the wrong words' })
    const later = saveSong(l.db, song('A New Song', 'Written after the backup'))
    const r = restoreSong(l.db, l.backup, l.grace.id)
    expect(r).toEqual({ ok: true, how: 'replaced', id: l.grace.id, title: 'Amazing Grace' })
    expect(getSong(l.db, l.grace.id)!.lyrics).toContain('how sweet the sound')
    expect(songHistory(l.db, l.grace.id).some((v) => v.lyrics === 'Someone pasted the wrong words')).toBe(true)
    // Nothing else moved.
    expect(getSong(l.db, later.id)!.title).toBe('A New Song')
    expect(getSong(l.db, l.vision.id)!.lyrics).toBe('Be thou my vision')
    // Search finds the restored words, not the wrong ones.
    expect(searchSongs(l.db, 'wretch').map((s) => s.id)).toEqual([l.grace.id])
    expect(searchSongs(l.db, 'pasted')).toEqual([])
    expect(backupSongs(l.db, l.backup)).toEqual({ songs: [], same: 3 })
  })

  it('adds a deleted song again under its old number, so lists that used it work again', () => {
    const l = withBackup()
    const uuid = (l.db.prepare('SELECT uuid FROM songs WHERE id = ?').get(l.rock.id) as { uuid: string }).uuid
    deleteSong(l.db, l.rock.id)
    expect(l.db.prepare("SELECT COUNT(*) AS n FROM deleted_records WHERE kind = 'song'").get()).toEqual({ n: 1 })
    const r = restoreSong(l.db, l.backup, l.rock.id)
    expect(r).toEqual({ ok: true, how: 'added', id: l.rock.id, title: 'Rock of Ages' })
    expect(getSong(l.db, l.rock.id)!.lyrics).toBe('Rock of ages, cleft for me')
    expect((l.db.prepare('SELECT uuid FROM songs WHERE id = ?').get(l.rock.id) as { uuid: string }).uuid).toBe(uuid)
    // Sharing between computers must not delete it again.
    expect(l.db.prepare("SELECT COUNT(*) AS n FROM deleted_records WHERE kind = 'song'").get()).toEqual({ n: 0 })
    expect(searchSongs(l.db, 'cleft').map((s) => s.id)).toEqual([l.rock.id])
    // Doing it twice changes nothing more.
    expect(backupSongs(l.db, l.backup)).toEqual({ songs: [], same: 3 })
  })

  it('gives the song a new number when another song has taken the old one', () => {
    const l = withBackup()
    deleteSong(l.db, l.rock.id)
    l.db.prepare("INSERT INTO songs(id, title, lyrics) VALUES (?, 'Squatter', 'x')").run(l.rock.id)
    const r = restoreSong(l.db, l.backup, l.rock.id)
    expect(r.ok && r.how).toBe('added')
    expect(r.ok && r.id).not.toBe(l.rock.id)
    expect(getSong(l.db, l.rock.id)!.title).toBe('Squatter')
    expect(r.ok && getSong(l.db, r.id)!.title).toBe('Rock of Ages')
  })

  it('reads a backup from an older Zamar', () => {
    const l = library()
    const oldFile = path.join(l.backupsDir, 'zamar-2026-01-01.db')
    const old = new DatabaseSync(oldFile)
    migrate(old, undefined, 1)
    old.prepare("INSERT INTO songs(id, title, lyrics) VALUES (7, 'Old Hundredth', 'All people that on earth do dwell')").run()
    old.close()
    expect(backupSongs(l.db, oldFile)?.songs.map((s) => [s.title, s.state])).toEqual([['Old Hundredth', 'gone']])
    expect(restoreSong(l.db, oldFile, 7)).toMatchObject({ ok: true, how: 'added', id: 7 })
    expect(getSong(l.db, 7)).toMatchObject({ title: 'Old Hundredth', lyrics2: '' })
    expect(restoreSong(l.db, oldFile, 99)).toEqual({ ok: false, reason: 'gone' })
    fs.writeFileSync(path.join(l.backupsDir, 'zamar-junk.db'), 'junk')
    expect(restoreSong(l.db, path.join(l.backupsDir, 'zamar-junk.db'), 1)).toEqual({ ok: false, reason: 'broken' })
  })

  it('shows the first lines without chords or headings', () => {
    expect(firstLinesOf('Chorus\n[G]How great [C]thou art\n\nHow great thou art\nThird')).toBe('How great thou art / How great thou art')
    expect(firstLinesOf('')).toBe('')
  })
})
