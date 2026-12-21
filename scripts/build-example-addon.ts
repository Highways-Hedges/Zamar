// Builds the small example add-on that ships in addons/: three slide looks and
// two background pictures drawn here (so there is no licence question), then
// writes its size and fingerprint (sha256) into addons/index.json.
//
//   npx tsx scripts/build-example-addon.ts
//
// Church volunteers and designers can copy this as a starting point: see
// addons/README.md.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'
import { zipSync, type Zippable } from 'fflate'

const outDir = path.resolve(__dirname, '..', 'addons')
const outFile = path.join(outDir, 'example-looks.zamaraddon')
// A fixed date inside the zip, so building twice gives the same bytes and the same fingerprint.
const mtime = new Date('2026-01-04T10:00:00Z')

// ---------------------------------------------------------------- a tiny PNG writer

const CRC = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
function crc32(buf: Uint8Array): number {
  let c = -1
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}
function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Uint8Array {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  let p = 0
  for (let y = 0; y < height; y++) {
    raw[p++] = 0
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y)
      raw[p++] = r
      raw[p++] = g
      raw[p++] = b
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return new Uint8Array(Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]))
}

const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * Math.max(0, Math.min(1, t)))
const W = 1280
const H = 720

/** A warm sunrise: deep blue at the top to gold near the horizon, with a soft glow. */
const sunrise = png(W, H, (x, y) => {
  const t = y / H
  const glow = Math.max(0, 1 - Math.hypot((x - W * 0.5) / (W * 0.6), (y - H * 0.95) / (H * 0.7)))
  return [mix(mix(18, 214, t), 255, glow * 0.5), mix(mix(32, 132, t), 214, glow * 0.4), mix(mix(74, 70, t), 140, glow * 0.2)]
})

/** Quiet green hills: layered bands, darker on the left where words sit. */
const hills = png(W, H, (x, y) => {
  const band = y > H * 0.6 + Math.sin(x / 180) * 40 ? 1 : y > H * 0.45 + Math.sin(x / 260 + 1) * 30 ? 0.6 : 0.2
  const side = x / W
  return [mix(10, 40, band * side), mix(36, 96, band * (0.4 + side * 0.6)), mix(30, 60, band * side)]
})

const manifest = {
  zamarAddon: 1,
  id: 'org.zamar.example-looks',
  name: 'Example looks',
  version: '1.0.0',
  author: 'Zamar contributors',
  description: 'Three simple slide looks and two background pictures, to show how add-ons work. Free to use and change.',
  homepage: 'https://github.com/Highways-Hedges/Zamar/tree/main/addons',
  minZamar: '1.0.0',
  licence: 'CC0 1.0 (public domain)',
  contents: {
    looks: [
      {
        name: 'Sunrise',
        look: { fontFamily: 'Georgia, "Times New Roman", serif', color: '#FFFFFF', shadow: true, background: '#12204A', backgroundImage: 'backgrounds/sunrise.png', backgroundDim: 20, align: 'center' }
      },
      { name: 'Deep night', look: { color: '#FFF4D6', shadow: false, background: '#000000', maxFontSize: 90, align: 'center' } },
      {
        name: 'Quiet hills',
        look: { fontFamily: '"Segoe UI", "Helvetica Neue", Helvetica, sans-serif', color: '#FFFFFF', shadow: true, background: '#0F2A22', backgroundImage: 'backgrounds/hills.png', backgroundDim: 25, align: 'left' }
      }
    ],
    backgrounds: [
      { file: 'backgrounds/sunrise.png', name: 'Sunrise', credit: 'Drawn by Zamar contributors' },
      { file: 'backgrounds/hills.png', name: 'Quiet hills', credit: 'Drawn by Zamar contributors' }
    ]
  }
}

const files: Zippable = {
  'addon.json': [new TextEncoder().encode(JSON.stringify(manifest, null, 2)), { level: 9, mtime }],
  'README.md': [new TextEncoder().encode('# Example looks\n\nAn example Zamar add-on. Open Zamar, go to Settings → Add-ons and press “Add from file…”.\n'), { level: 9, mtime }],
  // Pictures are already packed, so they are stored as they are.
  'backgrounds/sunrise.png': [sunrise, { level: 0, mtime }],
  'backgrounds/hills.png': [hills, { level: 0, mtime }]
}

fs.mkdirSync(outDir, { recursive: true })
const zip = zipSync(files)
fs.writeFileSync(outFile, zip)
const sha256 = createHash('sha256').update(zip).digest('hex')

const indexFile = path.join(outDir, 'index.json')
let index: { zamarAddons: number; addons: Record<string, unknown>[] } = { zamarAddons: 1, addons: [] }
try {
  index = JSON.parse(fs.readFileSync(indexFile, 'utf8'))
} catch {
  // first time: start a new list
}
const entry = {
  id: manifest.id,
  name: manifest.name,
  description: manifest.description,
  author: manifest.author,
  version: manifest.version,
  size: zip.length,
  url: 'example-looks.zamaraddon',
  sha256,
  minZamar: manifest.minZamar,
  counts: { looks: manifest.contents.looks.length, backgrounds: manifest.contents.backgrounds.length }
}
index.addons = [...index.addons.filter((a) => a.id !== manifest.id), entry]
fs.writeFileSync(indexFile, JSON.stringify(index, null, 2) + '\n')
console.log(`${path.relative(process.cwd(), outFile)}: ${zip.length} bytes, sha256 ${sha256}`)
