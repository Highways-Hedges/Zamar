// Big-church checks: a library of 5,000 songs stays quick to search, and a
// three-hour service of slide changes never slows down or loses its place.

import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { saveSong, searchSongs } from '../src/main/songs'
import { addServiceItem, createService, serviceItems } from '../src/main/services'
import { BibleStore } from '../src/main/bibles'
import { buildItem } from '../src/main/items'
import { LiveController } from '../src/main/live'
import { makeRemoteHost } from '../src/main/remote/host'
import { DEFAULT_LOGO, DEFAULT_THEME, type LiveState } from '../src/shared/types'
import { word } from '../src/shared/words'

const WORDS_A = ['grace', 'mercy', 'glory', 'river', 'mountain', 'saviour', 'kingdom', 'morning', 'shepherd', 'anchor', 'harvest', 'promise', 'refuge', 'fountain', 'victory', 'covenant']
const WORDS_B = ['forever', 'faithful', 'mighty', 'gentle', 'holy', 'risen', 'eternal', 'wonderful', 'precious', 'gracious', 'blessed', 'glorious']

function lyrics(n: number): string {
  const line = (k: number) => `${WORDS_B[(n + k) % WORDS_B.length]} ${WORDS_A[(n * 7 + k * 3) % WORDS_A.length]} song${n} line${k} we sing to you`
  const part = (name: string, base: number) => `[${name}]\n${[0, 1, 2, 3].map((k) => line(base + k)).join('\n')}`
  return [part('Verse 1', 0), part('Chorus', 4), part('Verse 2', 8), part('Verse 3', 12), part('Bridge', 16)].join('\n\n')
}

function bigLibrary(count: number): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  migrate(db)
  db.exec('BEGIN')
  for (let n = 0; n < count; n++) {
    saveSong(db, { title: `${WORDS_B[n % WORDS_B.length]} ${WORDS_A[n % WORDS_A.length]} ${n}`, author: `Writer ${n % 200}`, copyright: '', ccli: String(100000 + n), tags: '', arrangement: '', linesPerSlide: 2, lyrics: lyrics(n) })
  }
  db.exec('COMMIT')
  return db
}

const ms = (fn: () => void): number => {
  const start = performance.now()
  fn()
  return performance.now() - start
}

describe('a library of 5,000 songs', () => {
  const db = bigLibrary(5000)

  it('holds them all', () => {
    expect((db.prepare('SELECT COUNT(*) AS n FROM songs').get() as { n: number }).n).toBe(5000)
  })

  it('answers every kind of search fast enough to search as you type', () => {
    const searches = ['', 'g', 'grace', 'faithful shep', 'song4321', 'line17 sing', 'holy mountain 250', 'zzzz', 'we sing to you']
    for (const q of searches) {
      let hits = 0
      // Generous limit for slow shared test machines; a church laptop takes a few milliseconds.
      const took = ms(() => (hits = searchSongs(db, q).length))
      expect(took, `"${q}" took ${took.toFixed(1)} ms`).toBeLessThan(250)
      expect(hits).toBeLessThanOrEqual(300)
    }
    expect(searchSongs(db, 'song4321')[0].title).toContain('4321')
    expect(searchSongs(db, 'zzzz')).toEqual([])
  })

  it('builds any song into slides at once', () => {
    const bibles = new BibleStore(path.join(os.tmpdir(), 'zamar-none-a'), path.join(os.tmpdir(), 'zamar-none-b'))
    const took = ms(() => {
      for (let id = 1; id <= 5000; id += 50) expect(buildItem(db, bibles, { kind: 'song', songId: id }, DEFAULT_THEME)!.slides.length).toBe(10)
    })
    expect(took / 100).toBeLessThan(10)
  })
})

describe('a three-hour service', () => {
  it('runs 40 items and 6,000 slide changes without drifting, saving its place every time', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-long-'))
    const db = bigLibrary(40)
    const bibles = new BibleStore(path.join(dir, 'a'), path.join(dir, 'b'))
    const service = createService(db, 'Long service')
    for (let id = 1; id <= 40; id++) addServiceItem(db, service.id, { kind: 'song', songId: id }, `Song ${id}`)
    const items = serviceItems(db, service.id)
    expect(items).toHaveLength(40)

    const file = path.join(dir, 'live-state.json')
    const live = new LiveController(file)
    const host = makeRemoteHost({ db, bibles, live, theme: () => DEFAULT_THEME, logo: () => DEFAULT_LOGO, t: (k, v) => word('simple', k, v), serviceId: () => service.id })
    let changes = 0
    live.onChange(() => changes++)

    const times: number[] = []
    let steps = 0
    // One slide change every 1.8 seconds for three hours is 6,000 changes: far busier than any real service.
    while (steps < 6000) {
      for (const it of items) {
        times.push(ms(() => host.run({ do: 'showItem', id: it.id })))
        steps++
        for (let s = 0; s < 9; s++) {
          times.push(ms(() => (s % 4 === 3 ? host.run({ do: 'clear', on: !live.state.clear }) : host.run({ do: 'next' }))))
          steps++
        }
        // What a phone would be sent after each change stays small and correct.
        const view = host.view()
        expect(view.serviceItemId).toBe(it.id)
        expect(view.list).toHaveLength(40)
      }
    }
    expect(changes).toBe(steps)
    const early = times.slice(0, 500).reduce((a, b) => a + b, 0) / 500
    const late = times.slice(-500).reduce((a, b) => a + b, 0) / 500
    // No slowdown as the service goes on (allowing for noise on a busy test machine).
    expect(late).toBeLessThan(early * 4 + 2)
    expect(Math.max(...times)).toBeLessThan(500)

    // The saved state is what a restart after a crash would restore.
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as LiveState
    expect(saved.item?.title).toBe(live.state.item?.title)
    expect(saved.index).toBe(live.state.index)
    expect(fs.statSync(file).size).toBeLessThan(20_000)
    const again = new LiveController(file)
    expect(again.restore()).toBe(true)
    expect(again.state.serviceItemId).toBe(items[39].id)
  })
})
