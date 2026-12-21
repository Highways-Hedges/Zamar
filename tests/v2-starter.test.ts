import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { listMedia } from '../src/main/media'
import { addPack, packStatus, storePack } from '../src/main/v2/starter-pack'
import { countdownEnd, STARTER_COUNTDOWNS, STARTER_CREDIT, STARTER_LICENCE, STARTER_PACK } from '../src/shared/v2/starter'
import { cleanOverlay } from '../src/shared/safety'

const PACK = path.join(__dirname, '../resources/starter')

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-starter-'))

describe('starter pack files', () => {
  it('has every listed file, at a sensible size, and the pack stays small', () => {
    let total = 0
    for (const a of STARTER_PACK) {
      const f = path.join(PACK, a.file)
      expect(fs.existsSync(f), a.file).toBe(true)
      const size = fs.statSync(f).size
      total += size
      if (a.kind === 'image') expect(size, a.file).toBeLessThan(400 * 1024)
      else expect(size, a.file).toBeLessThan(3.2 * 1024 * 1024)
    }
    expect(total).toBeLessThan(25 * 1024 * 1024)
    expect(STARTER_PACK.filter((a) => a.kind === 'image').length).toBeGreaterThanOrEqual(16)
    expect(STARTER_PACK.filter((a) => a.kind === 'video').length).toBeGreaterThanOrEqual(5)
  })

  it('names files uniquely and every countdown look uses a pack file', () => {
    expect(new Set(STARTER_PACK.map((a) => a.file)).size).toBe(STARTER_PACK.length)
    expect(new Set(STARTER_PACK.map((a) => a.name)).size).toBe(STARTER_PACK.length)
    for (const l of STARTER_COUNTDOWNS) if (l.asset) expect(STARTER_PACK.map((a) => a.file)).toContain(l.asset)
  })

  it('pictures are real 1920x1080 JPEGs and loops are MP4s', () => {
    for (const a of STARTER_PACK) {
      const b = fs.readFileSync(path.join(PACK, a.file))
      if (a.kind === 'image') {
        expect(b[0]).toBe(0xff)
        expect(b[1]).toBe(0xd8)
        // Find the frame header (SOF0 or SOF2) and read the size.
        let i = 2
        let found = false
        while (i < b.length) {
          if (b[i] !== 0xff) break
          const marker = b[i + 1]
          const len = b.readUInt16BE(i + 2)
          if (marker === 0xc0 || marker === 0xc2) {
            expect(b.readUInt16BE(i + 5), a.file).toBe(1080)
            expect(b.readUInt16BE(i + 7), a.file).toBe(1920)
            found = true
            break
          }
          i += 2 + len
        }
        expect(found, a.file).toBe(true)
      } else {
        expect(b.subarray(4, 8).toString('latin1')).toBe('ftyp')
      }
    }
  })
})

describe('adding the starter pack', () => {
  it('adds every item once, with credit and licence, and a second click adds nothing', () => {
    const d = db()
    const media = tmp()
    const first = addPack(d, PACK, media)
    expect(first.added).toBe(STARTER_PACK.length)
    expect(first.items).toHaveLength(STARTER_PACK.length)
    for (const m of first.items) {
      expect(m.credit).toBe(STARTER_CREDIT)
      expect(m.licence).toBe(STARTER_LICENCE)
      expect(m.freeToUse).toBe(true)
      expect(m.showCredit).toBe(false)
      if (m.kind === 'video') {
        expect(m.loop).toBe(true)
        expect(m.sound).toBe(false)
      }
    }
    expect(first.items.map((m) => m.name)).toEqual(STARTER_PACK.map((a) => a.name))
    expect(listMedia(d).map((m) => m.name)).toEqual(STARTER_PACK.map((a) => a.name))
    const second = addPack(d, PACK, media)
    expect(second.added).toBe(0)
    expect(second.items.map((m) => m.id)).toEqual(first.items.map((m) => m.id))
    expect(listMedia(d)).toHaveLength(STARTER_PACK.length)
    expect(fs.readdirSync(media)).toHaveLength(STARTER_PACK.length)
  })

  it('reports how much of the pack is in the list, and adds back only what was removed', () => {
    const d = db()
    const media = tmp()
    expect(packStatus(d, PACK, media)).toEqual({ available: true, total: STARTER_PACK.length, added: 0 })
    const { items } = addPack(d, PACK, media)
    d.prepare('DELETE FROM media WHERE id = ?').run(items[0].id)
    expect(packStatus(d, PACK, media).added).toBe(STARTER_PACK.length - 1)
    expect(addPack(d, PACK, media).added).toBe(1)
  })

  it('can add a single item, and copes with a missing pack folder', () => {
    const d = db()
    const media = tmp()
    const one = addPack(d, PACK, media, ['sunrise.jpg'])
    expect(one.items.map((m) => m.name)).toEqual(['Sunrise'])
    expect(storePack(path.join(tmp(), 'nothing'), media)).toEqual({})
    expect(packStatus(d, path.join(tmp(), 'nothing'), media).available).toBe(false)
  })
})

describe('starter countdowns', () => {
  it('ends after the chosen minutes, kept within limits', () => {
    expect(countdownEnd(1000, 5)).toBe(1000 + 5 * 60_000)
    expect(countdownEnd(0, 0)).toBe(5 * 60_000)
    expect(countdownEnd(0, -3)).toBe(60_000)
    expect(countdownEnd(0, 9999)).toBe(600 * 60_000)
  })

  it('keeps the background through a restart, and drops a strange one', () => {
    const kept = cleanOverlay({ countdown: { endsAt: 5, label: 'x', place: 'full', background: 'abc123.mp4' } })
    expect(kept.countdown?.background).toBe('abc123.mp4')
    const dropped = cleanOverlay({ countdown: { endsAt: 5, label: 'x', place: 'full', background: '../../etc/passwd' } })
    expect(dropped.countdown).toEqual({ endsAt: 5, label: 'x', place: 'full' })
  })
})
