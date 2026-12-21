// A small OSC 1.0 reader and writer: messages and bundles with whole numbers,
// decimals and words (plus the true/false/nil/impulse tags some desks send).
// Anything malformed throws an OscError, so the caller can just drop the packet.

export type OscArg = number | string | boolean | null | Uint8Array

export interface OscMessage {
  address: string
  args: OscArg[]
}

export class OscError extends Error {}

/** No packet this big is a real control message. */
export const MAX_PACKET = 8192
const MAX_DEPTH = 4
const MAX_MESSAGES = 64

const pad4 = (n: number) => (n + 3) & ~3

function readString(buf: Buffer, at: number): [string, number] {
  const end = buf.indexOf(0, at)
  if (end < 0) throw new OscError('string not ended')
  const next = pad4(end + 1)
  if (next > buf.length) throw new OscError('string padding')
  return [buf.toString('utf8', at, end), next]
}

function need(buf: Buffer, at: number, n: number): void {
  if (at + n > buf.length) throw new OscError('too short')
}

function decodeMessage(buf: Buffer): OscMessage {
  const [address, afterAddress] = readString(buf, 0)
  if (!address.startsWith('/')) throw new OscError('address')
  // OSC 1.0 allows a message with no type tags at all; it has no arguments.
  if (afterAddress >= buf.length) return { address, args: [] }
  const [tags, start] = readString(buf, afterAddress)
  if (!tags.startsWith(',')) throw new OscError('type tags')
  const args: OscArg[] = []
  let at = start
  for (const tag of tags.slice(1)) {
    switch (tag) {
      case 'i':
        need(buf, at, 4)
        args.push(buf.readInt32BE(at))
        at += 4
        break
      case 'f':
        need(buf, at, 4)
        args.push(buf.readFloatBE(at))
        at += 4
        break
      case 'd':
        need(buf, at, 8)
        args.push(buf.readDoubleBE(at))
        at += 8
        break
      case 'h':
        need(buf, at, 8)
        args.push(Number(buf.readBigInt64BE(at)))
        at += 8
        break
      case 't':
        need(buf, at, 8)
        at += 8
        args.push(null)
        break
      case 's':
      case 'S': {
        const [s, next] = readString(buf, at)
        args.push(s)
        at = next
        break
      }
      case 'b': {
        need(buf, at, 4)
        const n = buf.readInt32BE(at)
        if (n < 0) throw new OscError('blob size')
        need(buf, at + 4, pad4(n))
        args.push(new Uint8Array(buf.subarray(at + 4, at + 4 + n)))
        at += 4 + pad4(n)
        break
      }
      case 'c':
        need(buf, at, 4)
        args.push(String.fromCodePoint(buf.readUInt32BE(at) & 0x10ffff))
        at += 4
        break
      case 'r':
      case 'm':
        need(buf, at, 4)
        args.push(buf.readUInt32BE(at))
        at += 4
        break
      case 'T':
        args.push(true)
        break
      case 'F':
        args.push(false)
        break
      case 'N':
      case 'I':
        args.push(null)
        break
      case '[':
      case ']':
        // Arrays: their items are read as if they were not grouped.
        break
      default:
        throw new OscError('unknown type ' + tag)
    }
  }
  return { address, args }
}

function decodeInto(buf: Buffer, out: OscMessage[], depth: number): void {
  if (buf.length < 4 || buf.length % 4 !== 0) throw new OscError('size')
  if (buf[0] === 0x23 /* # */) {
    if (depth >= MAX_DEPTH) throw new OscError('too deep')
    const [head, afterHead] = readString(buf, 0)
    if (head !== '#bundle') throw new OscError('bundle')
    // The time tag is read past: Zamar acts on everything at once, as soon as it arrives.
    let at = afterHead + 8
    if (at > buf.length) throw new OscError('bundle time')
    while (at < buf.length) {
      need(buf, at, 4)
      const n = buf.readInt32BE(at)
      if (n <= 0 || n % 4 !== 0) throw new OscError('element size')
      need(buf, at + 4, n)
      decodeInto(buf.subarray(at + 4, at + 4 + n), out, depth + 1)
      if (out.length > MAX_MESSAGES) throw new OscError('too many')
      at += 4 + n
    }
    return
  }
  out.push(decodeMessage(buf))
}

/** Every message in a packet, bundles opened up, in order. Throws OscError when the packet is not valid OSC. */
export function decodeOsc(packet: Buffer | Uint8Array): OscMessage[] {
  const buf = Buffer.isBuffer(packet) ? packet : Buffer.from(packet.buffer, packet.byteOffset, packet.byteLength)
  if (buf.length > MAX_PACKET) throw new OscError('too big')
  const out: OscMessage[] = []
  decodeInto(buf, out, 0)
  return out
}

function stringBytes(s: string): Buffer {
  const b = Buffer.from(s, 'utf8')
  const out = Buffer.alloc(pad4(b.length + 1))
  b.copy(out)
  return out
}

/** One message. Whole numbers go as int32, other numbers as float32, true/false/null as T/F/N. */
export function encodeOsc(address: string, args: OscArg[] = []): Buffer {
  let tags = ','
  const parts: Buffer[] = []
  for (const a of args) {
    if (typeof a === 'number') {
      if (Number.isInteger(a) && a >= -0x80000000 && a <= 0x7fffffff) {
        tags += 'i'
        const b = Buffer.alloc(4)
        b.writeInt32BE(a)
        parts.push(b)
      } else {
        tags += 'f'
        const b = Buffer.alloc(4)
        b.writeFloatBE(a)
        parts.push(b)
      }
    } else if (typeof a === 'string') {
      tags += 's'
      parts.push(stringBytes(a))
    } else if (a === true) tags += 'T'
    else if (a === false) tags += 'F'
    else if (a === null) tags += 'N'
    else {
      tags += 'b'
      const size = Buffer.alloc(4)
      size.writeInt32BE(a.length)
      const body = Buffer.alloc(pad4(a.length))
      Buffer.from(a).copy(body)
      parts.push(size, body)
    }
  }
  return Buffer.concat([stringBytes(address), stringBytes(tags), ...parts])
}

/** A bundle of ready-made packets (messages or bundles), to be acted on at once. */
export function encodeBundle(elements: Buffer[]): Buffer {
  const time = Buffer.alloc(8)
  time.writeUInt32BE(0, 0)
  time.writeUInt32BE(1, 4) // "immediately"
  const parts: Buffer[] = [stringBytes('#bundle'), time]
  for (const e of elements) {
    const size = Buffer.alloc(4)
    size.writeInt32BE(e.length)
    parts.push(size, e)
  }
  return Buffer.concat(parts)
}
