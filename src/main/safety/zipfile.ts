// Reading and writing zip files straight from disk, one piece at a time, so a
// service with large videos never has to fit in memory.

import fs from 'node:fs'
import zlib from 'node:zlib'
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate'

/** Zip files written here stay under this size (the plain zip format's limit is 4 GB). */
export const MAX_ZIP_BYTES = 3.5 * 1024 * 1024 * 1024

export interface ZipSource {
  /** Name inside the zip. */
  name: string
  /** Bytes to store, or a file on disk to copy in without compressing. */
  data?: Uint8Array
  path?: string
}

export function writeZip(dest: string, sources: ZipSource[]): void {
  const tmp = dest + '.part'
  const fd = fs.openSync(tmp, 'w')
  let failed: Error | null = null
  try {
    const zip = new Zip((err, chunk) => {
      if (err) failed = err
      else fs.writeSync(fd, chunk)
    })
    for (const s of sources) {
      if (s.data) {
        const f = new ZipDeflate(s.name, { level: 6 })
        zip.add(f)
        f.push(s.data, true)
      } else if (s.path) {
        const f = new ZipPassThrough(s.name)
        zip.add(f)
        const src = fs.openSync(s.path, 'r')
        try {
          const buf = Buffer.alloc(1024 * 1024)
          let n: number
          while ((n = fs.readSync(src, buf, 0, buf.length, null)) > 0) f.push(new Uint8Array(buf.subarray(0, n)), false)
          f.push(new Uint8Array(0), true)
        } finally {
          fs.closeSync(src)
        }
      }
      if (failed) throw failed
    }
    zip.end()
    if (failed) throw failed
  } catch (e) {
    fs.closeSync(fd)
    fs.rmSync(tmp, { force: true })
    throw e
  }
  fs.closeSync(fd)
  fs.renameSync(tmp, dest)
}

export interface ZipEntry {
  name: string
  /** 0 = stored, 8 = deflated. */
  method: number
  compressedSize: number
  size: number
  headerOffset: number
}

function readAt(fd: number, pos: number, len: number): Buffer {
  const buf = Buffer.alloc(len)
  let got = 0
  while (got < len) {
    const n = fs.readSync(fd, buf, got, len - got, pos + got)
    if (n <= 0) throw new Error('The file ends too soon')
    got += n
  }
  return buf
}

/** An open zip file: list what is inside, then read or copy out single entries. */
export class ZipReader {
  private fd: number
  entries: ZipEntry[] = []

  constructor(file: string) {
    this.fd = fs.openSync(file, 'r')
    try {
      this.readDirectory()
    } catch (e) {
      this.close()
      throw e
    }
  }

  private readDirectory(): void {
    const size = fs.fstatSync(this.fd).size
    const tailLen = Math.min(size, 65557)
    const tail = readAt(this.fd, size - tailLen, tailLen)
    let at = -1
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        at = i
        break
      }
    }
    if (at < 0) throw new Error('Not a zip file')
    const count = tail.readUInt16LE(at + 10)
    const dirSize = tail.readUInt32LE(at + 12)
    const dirOffset = tail.readUInt32LE(at + 16)
    if (dirOffset + dirSize > size) throw new Error('Not a zip file')
    const dir = readAt(this.fd, dirOffset, dirSize)
    let p = 0
    for (let i = 0; i < count; i++) {
      if (p + 46 > dir.length || dir.readUInt32LE(p) !== 0x02014b50) throw new Error('Not a zip file')
      const nameLen = dir.readUInt16LE(p + 28)
      const extraLen = dir.readUInt16LE(p + 30)
      const commentLen = dir.readUInt16LE(p + 32)
      this.entries.push({
        name: dir.subarray(p + 46, p + 46 + nameLen).toString('utf8'),
        method: dir.readUInt16LE(p + 10),
        compressedSize: dir.readUInt32LE(p + 20),
        size: dir.readUInt32LE(p + 24),
        headerOffset: dir.readUInt32LE(p + 42)
      })
      p += 46 + nameLen + extraLen + commentLen
    }
  }

  find(name: string): ZipEntry | undefined {
    return this.entries.find((e) => e.name === name)
  }

  private dataStart(e: ZipEntry): number {
    const head = readAt(this.fd, e.headerOffset, 30)
    if (head.readUInt32LE(0) !== 0x04034b50) throw new Error('Not a zip file')
    return e.headerOffset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
  }

  /** A small entry, whole. */
  read(e: ZipEntry, maxBytes = 64 * 1024 * 1024): Buffer {
    if (e.size > maxBytes || e.compressedSize > maxBytes) throw new Error('Too large')
    const raw = readAt(this.fd, this.dataStart(e), e.compressedSize)
    if (e.method === 0) return raw
    if (e.method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: maxBytes })
    throw new Error('This zip uses a kind of packing Zamar cannot open')
  }

  /** Copy an entry out piece by piece, handing each piece to `sink`. */
  copy(e: ZipEntry, sink: (chunk: Buffer) => void): void {
    if (e.method !== 0) {
      sink(this.read(e, 512 * 1024 * 1024))
      return
    }
    let pos = this.dataStart(e)
    let left = e.compressedSize
    const buf = Buffer.alloc(1024 * 1024)
    while (left > 0) {
      const n = fs.readSync(this.fd, buf, 0, Math.min(buf.length, left), pos)
      if (n <= 0) throw new Error('The file ends too soon')
      sink(buf.subarray(0, n))
      pos += n
      left -= n
    }
  }

  close(): void {
    try {
      fs.closeSync(this.fd)
    } catch {
      // already closed
    }
  }
}
