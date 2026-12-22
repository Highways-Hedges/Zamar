// Piece B, "Editing and looks": undo and redo for the service list, find and
// replace in the song editor, an effect for one song or one slide, and the
// look's accent colour.
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../src/main/migrations'
import { deleteSong, saveSong } from '../src/main/songs'
import { addServiceItem, createService, moveServiceItem, removeServiceItem, serviceItems } from '../src/main/services'
import { buildItem, itemHooks } from '../src/main/items'
import { BibleStore } from '../src/main/bibles'
import { ListUndo, readList, writeList } from '../src/main/next/edit-list'
import { fxOf, libraryFx, setLibraryFx, setListFx } from '../src/main/next/edit-fx'
import { DEFAULT_THEME, type ItemRef } from '../src/shared/types'
import { DEFAULT_TRANSITIONS, type WordEffectSpec } from '../src/shared/transitions'
import { buildSteps } from '../src/shared/transitions/units'
import { describeChange, listSteps, seeList, startList, stepList, type ListState } from '../src/shared/next/edit-list'
import { findAll, markPieces, matchFrom, replaceAll, replaceOne, stepMatch } from '../src/shared/next/edit-find'
import { accentOf, attachFx, cleanItemFx, cleanOwnEffect, fxHome, ownEffect, slideKey, transitionsFor, withAccent } from '../src/shared/next/edit-fx'
import { EDIT_HELP, EDIT_WORDS } from '../src/shared/next/edit'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-edit-'))
const base = { author: '', copyright: '', ccli: '', tags: '', arrangement: '', linesPerSlide: 2 }

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:')
  migrate(d)
  return d
}
const noBibles = () => new BibleStore(tmp(), path.join(tmp(), 'none'))
const row = (id: number, title = `Item ${id}`, ref = `{"n":${id}}`) => ({ id, ref, title })
const text = (title: string, ...slides: string[]): ItemRef => ({ kind: 'text', title, slides })

// ---------------------------------------------------------------- undo and redo for the service list

describe('what a change to the list was', () => {
  const list: ListState = [row(1), row(2), row(3)]

  it('names an item that was added, removed or changed', () => {
    expect(describeChange(list, [...list, row(4, 'Psalm 23')])).toEqual({ kind: 'add', title: 'Psalm 23', removes: false })
    expect(describeChange(list, [row(1), row(3)])).toEqual({ kind: 'remove', title: 'Item 2', removes: true })
    expect(describeChange(list, [row(1), row(2, 'Notices', '{"new":1}'), row(3)])).toEqual({ kind: 'change', title: 'Notices', removes: false })
  })

  it('names the item that was moved', () => {
    expect(describeChange(list, [row(3), row(1), row(2)])).toMatchObject({ kind: 'move', title: 'Item 3' })
    expect(describeChange(list, [row(2), row(3), row(1)])).toMatchObject({ kind: 'move', title: 'Item 1' })
    // Two neighbours changing places: the one that went up.
    expect(describeChange(list, [row(2), row(1), row(3)])).toMatchObject({ kind: 'move', title: 'Item 2' })
  })

  it('says "several changes" when more than one thing happened', () => {
    expect(describeChange(list, [row(7), row(8)])).toEqual({ kind: 'many', title: '', removes: true })
    expect(describeChange(list, [row(3), row(2), row(1)])).toMatchObject({ kind: 'many' })
    // An item added and put in its place at once is still one added item.
    expect(describeChange(list, [row(1), row(9, 'Welcome'), row(2), row(3)])).toMatchObject({ kind: 'add', title: 'Welcome' })
  })
})

describe('the history of one list', () => {
  it('makes a step only when the list really changed', () => {
    let h = startList([row(1)])
    expect(seeList(h, [row(1)])).toBe(h)
    h = seeList(h, [row(1), row(2)])
    expect(listSteps(h)).toEqual({ undo: { kind: 'add', title: 'Item 2', removes: true }, redo: null })
  })

  it('undoes and redoes, and a new change after an undo forgets the redo', () => {
    let h = startList([row(1), row(2)])
    h = seeList(h, [row(2), row(1)])
    h = seeList(h, [row(2)])
    h = stepList(h, 'undo')
    expect(h.present).toEqual([row(2), row(1)])
    // Redo would take item 1 out again; undo would only move.
    expect(listSteps(h).redo).toEqual({ kind: 'remove', title: 'Item 1', removes: true })
    expect(listSteps(h).undo).toMatchObject({ kind: 'move', removes: false })
    h = stepList(h, 'redo')
    expect(h.present).toEqual([row(2)])
    h = stepList(stepList(h, 'undo'), 'undo')
    expect(h.present).toEqual([row(1), row(2)])
    expect(stepList(h, 'undo')).toBe(h)
    h = seeList(h, [row(1), row(2), row(3)])
    expect(listSteps(h).redo).toBeNull()
  })
})

describe('undo and redo in the saved library', () => {
  function setup() {
    const d = db()
    const svc = createService(d, 'Sunday')
    const song = saveSong(d, { ...base, title: 'Amazing Grace', lyrics: '[Verse 1]\nAmazing grace' })
    const undo = new ListUndo(d)
    undo.see(svc.id)
    return { d, svc, song, undo }
  }
  const titles = (d: DatabaseSync, id: number) => serviceItems(d, id).map((x) => x.title)

  it('takes back adding, moving and removing, one step each', () => {
    const { d, svc, song, undo } = setup()
    addServiceItem(d, svc.id, { kind: 'song', songId: song.id }, 'Amazing Grace')
    expect(undo.see(svc.id)).toBe(true)
    addServiceItem(d, svc.id, text('Notices', 'Welcome'), 'Notices')
    undo.see(svc.id)
    const [first, second] = serviceItems(d, svc.id)
    moveServiceItem(d, second.id, -1)
    undo.see(svc.id)
    removeServiceItem(d, first.id)
    undo.see(svc.id)
    expect(titles(d, svc.id)).toEqual(['Notices'])

    expect(undo.steps(svc.id).undo).toEqual({ kind: 'remove', title: 'Amazing Grace', removes: false })
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual(['Notices', 'Amazing Grace'])
    // The item is back under its old number, so the screen and the list still agree about it.
    expect(serviceItems(d, svc.id)[1].id).toBe(first.id)
    expect(serviceItems(d, svc.id)[1].ref).toEqual({ kind: 'song', songId: song.id })

    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual(['Amazing Grace', 'Notices'])
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual(['Amazing Grace'])
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual([])
    expect(undo.step(svc.id, 'undo')).toBeNull()

    for (let i = 0; i < 4; i++) undo.step(svc.id, 'redo')
    expect(titles(d, svc.id)).toEqual(['Notices'])
    expect(undo.step(svc.id, 'redo')).toBeNull()
  })

  it('counts a change nobody announced as its own step before undoing', () => {
    const { d, svc, undo } = setup()
    addServiceItem(d, svc.id, text('One', '1'), 'One')
    undo.see(svc.id)
    // e.g. Planning Center or another computer changed the list.
    addServiceItem(d, svc.id, text('Two', '2'), 'Two')
    expect(undo.steps(svc.id).undo).toMatchObject({ kind: 'add', title: 'Two' })
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual(['One'])
  })

  it('keeps each list its own history and forgets a list that was deleted', () => {
    const { d, svc, undo } = setup()
    const other = createService(d, 'Evening')
    undo.see(other.id)
    addServiceItem(d, svc.id, text('Morning', 'x'), 'Morning')
    addServiceItem(d, other.id, text('Night', 'x'), 'Night')
    undo.see(svc.id)
    undo.see(other.id)
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual([])
    expect(titles(d, other.id)).toEqual(['Night'])
    d.prepare('DELETE FROM service_items WHERE service_id = ?').run(other.id)
    d.prepare('DELETE FROM services WHERE id = ?').run(other.id)
    expect(undo.steps(other.id)).toEqual({ undo: null, redo: null })
  })

  it('puts an item back under a new number when its old one was taken by another list', () => {
    const { d, svc, undo } = setup()
    const added = addServiceItem(d, svc.id, text('Notices', 'x'), 'Notices')[0]
    undo.see(svc.id)
    removeServiceItem(d, added.id)
    undo.see(svc.id)
    const other = createService(d, 'Evening')
    d.prepare('INSERT INTO service_items(id, service_id, position, ref_json, title) VALUES (?, ?, 0, ?, ?)').run(added.id, other.id, '{"kind":"text","title":"Theirs","slides":["x"]}', 'Theirs')
    const done = undo.step(svc.id, 'undo')!
    expect(done.after.map((r) => r.title)).toEqual(['Notices'])
    expect(done.after[0].id).not.toBe(added.id)
    expect(titles(d, other.id)).toEqual(['Theirs'])
    // And the history still works from there.
    undo.step(svc.id, 'undo')
    expect(titles(d, svc.id)).toEqual([])
    expect(titles(d, other.id)).toEqual(['Theirs'])
  })

  it('writes a list back exactly, with its order', () => {
    const { d, svc } = setup()
    addServiceItem(d, svc.id, text('A', 'a'), 'A')
    addServiceItem(d, svc.id, text('B', 'b'), 'B')
    const was = readList(d, svc.id)
    writeList(d, svc.id, [was[1], { ...was[0], title: 'A2' }])
    expect(readList(d, svc.id)).toEqual([was[1], { ...was[0], title: 'A2' }])
  })
})

// ---------------------------------------------------------------- find and replace

describe('find and replace in a song', () => {
  const song = '[Verse 1]\nThee we praise, to Thee we sing\nthee and THEE\n\n[Chorus]\nBreathe on me'

  it('finds every place, whatever the capitals', () => {
    expect(findAll(song, 'thee').map((m) => song.slice(m.start, m.end))).toEqual(['Thee', 'Thee', 'thee', 'THEE'])
    expect(findAll(song, 'Thee', { matchCase: true })).toHaveLength(2)
    expect(findAll(song, '')).toEqual([])
    expect(findAll(song, 'zzz')).toEqual([])
  })

  it('can keep to whole words', () => {
    // "the" is inside Thee, thee and Breathe.
    expect(findAll(song, 'the').length).toBe(5)
    expect(findAll(song, 'the', { wholeWord: true })).toEqual([])
    expect(findAll('He is here. HE reigns; he’s good', 'he', { wholeWord: true })).toHaveLength(2)
    expect(findAll('Dios es amor, adiós', 'dios', { wholeWord: true })).toHaveLength(1)
  })

  it('never finds overlapping places', () => {
    expect(findAll('aaaa', 'aa')).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 }
    ])
  })

  it('replaces one place and says where to look next', () => {
    const [first] = findAll(song, 'Thee', { matchCase: true })
    const r = replaceOne(song, first, 'You')
    expect(r.text.startsWith('[Verse 1]\nYou we praise, to Thee')).toBe(true)
    expect(matchFrom(findAll(r.text, 'Thee', { matchCase: true }), r.cursor)).toBe(0)
  })

  it('replaces everywhere and counts', () => {
    expect(replaceAll(song, 'thee', 'You')).toEqual({ text: '[Verse 1]\nYou we praise, to You we sing\nYou and You\n\n[Chorus]\nBreathe on me', count: 4 })
    expect(replaceAll(song, 'nothing', 'x')).toEqual({ text: song, count: 0 })
    // Replacing with words that contain the search does not loop.
    expect(replaceAll('holy', 'holy', 'holy holy')).toEqual({ text: 'holy holy', count: 1 })
    expect(replaceAll('a.b', '.', '$&')).toEqual({ text: 'a$&b', count: 1 })
  })

  it('goes round from the last place to the first', () => {
    const m = findAll(song, 'thee')
    expect(matchFrom(m, 0)).toBe(0)
    expect(matchFrom(m, m[1].start)).toBe(1)
    expect(matchFrom(m, song.length)).toBe(0)
    expect(matchFrom([], 3)).toBe(-1)
    expect(stepMatch(4, 3, 1)).toBe(0)
    expect(stepMatch(4, 0, -1)).toBe(3)
    expect(stepMatch(4, -1, 1)).toBe(0)
    expect(stepMatch(0, 0, 1)).toBe(-1)
  })

  it('cuts the words into plain and found pieces that add up to the whole', () => {
    const m = findAll('one two one', 'one')
    const pieces = markPieces('one two one', m)
    expect(pieces).toEqual([
      { text: 'one', match: 0 },
      { text: ' two ', match: -1 },
      { text: 'one', match: 1 }
    ])
    expect(markPieces('abc', [])).toEqual([{ text: 'abc', match: -1 }])
  })
})

// ---------------------------------------------------------------- an effect for one song or one slide

describe('an own word effect', () => {
  const usual: WordEffectSpec = { id: 'fade', by: 'line', duration: 800, stagger: 150, onClick: true, repeat: 1, color: '#00FF00' }

  it('keeps only choices Zamar knows', () => {
    expect(cleanOwnEffect({ id: 'typewriter', by: 'letter', color: 'red' })).toEqual({ id: 'typewriter', by: 'letter' })
    expect(cleanOwnEffect({ id: 'fontColor', color: '#abc' })).toEqual({ id: 'fontColor', color: '#ABC' })
    expect(cleanOwnEffect({ id: 'none', by: 'word' })).toEqual({ id: 'none' })
    expect(cleanOwnEffect({ id: 'no-such-effect' })).toBeNull()
    expect(cleanOwnEffect('fade')).toBeNull()
    expect(cleanItemFx({ all: { id: 'bogus' }, slides: { C: { id: 'fade' }, V1: { id: 'bogus' } } })).toEqual({ slides: { C: { id: 'fade' } } })
    expect(cleanItemFx({ all: null, slides: {} })).toBeNull()
  })

  it('borrows its pace from Settings', () => {
    expect(ownEffect(usual, null)).toBe(usual)
    expect(ownEffect(usual, { id: 'flyIn' })).toEqual({ id: 'flyIn', by: 'line', duration: 800, stagger: 150, onClick: true, repeat: 1 })
    // Typewriter goes letter by letter, quickly, and lines no longer wait for a press.
    expect(ownEffect(usual, { id: 'typewriter' })).toMatchObject({ id: 'typewriter', by: 'letter', stagger: 40, onClick: false })
    expect(ownEffect(usual, { id: 'fontColor', color: '#112233' })).toMatchObject({ id: 'fontColor', color: '#112233' })
    // The usual effect's own colour does not leak into another effect.
    expect(ownEffect(usual, { id: 'fontColor' }).color).toBeUndefined()
  })

  it('can switch the effect off for one slide', () => {
    const off = ownEffect(usual, { id: 'none' })
    expect(off.id).toBe('none')
    expect(buildSteps({ kind: 'song', text: 'a\nb' }, off)).toBe(0)
    expect(buildSteps({ kind: 'song', text: 'a\nb' }, usual)).toBe(2)
  })

  it('works when Settings has no effect at all', () => {
    const fx = transitionsFor(DEFAULT_TRANSITIONS, { kind: 'song', text: 'x', fx: { id: 'typewriter' } }).effect
    expect(fx).toMatchObject({ id: 'typewriter', by: 'letter' })
    expect(fx.duration).toBeGreaterThanOrEqual(100)
    expect(transitionsFor(DEFAULT_TRANSITIONS, { kind: 'song', text: 'x' })).toBe(DEFAULT_TRANSITIONS)
    expect(transitionsFor(DEFAULT_TRANSITIONS, { kind: 'image', file: 'a.jpg' })).toBe(DEFAULT_TRANSITIONS)
  })

  it('knows where each kind of item keeps its choices', () => {
    expect(fxHome({ kind: 'song', songId: 4 }, false)).toEqual({ where: 'library', kind: 'song', id: 4 })
    expect(fxHome({ kind: 'presentation', presentationId: 2 }, true)).toEqual({ where: 'library', kind: 'presentation', id: 2 })
    expect(fxHome(text('Points', 'a'), true)).toEqual({ where: 'list' })
    expect(fxHome(text('Points', 'a'), false)).toBeNull()
    expect(fxHome({ kind: 'media', mediaId: 1 }, true)).toBeNull()
  })

  it('remembers a song slide by its part and other slides by their place', () => {
    expect(slideKey('song', { label: 'C' }, 3)).toBe('C')
    expect(slideKey('text', { label: '2' }, 1)).toBe('2')
  })
})

describe('own effects in the library', () => {
  it('adds the table when an older library is opened', () => {
    const d = db()
    const tables = (d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)
    expect(tables).toContain('own_effects')
  })

  it('plays a song’s own effect, and one slide’s own on top', () => {
    const d = db()
    itemHooks.fx = fxOf
    try {
      const song = saveSong(d, { ...base, title: 'Grace', lyrics: '[Verse 1]\nOne\n\n[Chorus]\nTwo\n\n[Verse 2]\nThree' })
      const ref: ItemRef = { kind: 'song', songId: song.id }
      const fxs = () => buildItem(d, noBibles(), ref, DEFAULT_THEME)!.slides.map((s) => (s.content.kind === 'song' ? (s.content.fx?.id ?? null) : null))
      expect(fxs()).toEqual([null, null, null])
      setLibraryFx(d, 'song', song.id, { all: { id: 'fade' }, slides: { C: { id: 'typewriter' } } })
      expect(fxs()).toEqual(['fade', 'typewriter', 'fade'])
      setLibraryFx(d, 'song', song.id, { slides: { C: { id: 'none' }, gone: { id: 'fade' } } })
      expect(fxs()).toEqual([null, 'none', null])
      // Clearing every choice removes the row.
      expect(setLibraryFx(d, 'song', song.id, { slides: {} })).toBeNull()
      expect(d.prepare('SELECT COUNT(*) AS n FROM own_effects').get()).toEqual({ n: 0 })
    } finally {
      itemHooks.fx = () => null
    }
  })

  it('forgets the choices of a song that is deleted', () => {
    const d = db()
    const song = saveSong(d, { ...base, title: 'Grace', lyrics: 'One' })
    setLibraryFx(d, 'song', song.id, { all: { id: 'fade' } })
    expect(libraryFx(d, 'song', song.id)).toEqual({ all: { id: 'fade' } })
    deleteSong(d, song.id)
    expect(libraryFx(d, 'song', song.id)).toBeNull()
  })

  it('keeps typed words’ choices with their place in the list, where undo can reach them', () => {
    const d = db()
    itemHooks.fx = fxOf
    try {
      const svc = createService(d, 'Sunday')
      const item = addServiceItem(d, svc.id, text('Sermon', 'Point one', 'Point two'), 'Sermon')[0]
      const undo = new ListUndo(d)
      undo.see(svc.id)
      const saved = setListFx(d, item.id, { slides: { '2': { id: 'typewriter' } } })!
      const built = buildItem(d, noBibles(), saved, DEFAULT_THEME)!
      expect(built.slides.map((s) => (s.content.kind === 'song' ? s.content.fx : null))).toEqual([undefined, { id: 'typewriter' }])
      expect(undo.steps(svc.id).undo).toMatchObject({ kind: 'change', title: 'Sermon' })
      undo.step(svc.id, 'undo')
      expect(serviceItems(d, svc.id)[0].ref.fx).toBeUndefined()
      expect(setListFx(d, 9999, { all: { id: 'fade' } })).toBeNull()
    } finally {
      itemHooks.fx = () => null
    }
  })

  it('leaves pictures and sound alone', () => {
    const item = attachFx(
      {
        ref: { kind: 'presentation', presentationId: 1 },
        title: 'Deck',
        subtitle: '',
        slides: [
          { label: '1', content: { kind: 'image', file: 'a.png' } },
          { label: '2', content: { kind: 'song', text: 'Words' } }
        ]
      },
      { all: { id: 'fade' } }
    )
    expect(item.slides[0].content).toEqual({ kind: 'image', file: 'a.png' })
    expect(item.slides[1].content).toMatchObject({ fx: { id: 'fade' } })
  })
})

// ---------------------------------------------------------------- accent colour

describe('the look’s accent colour', () => {
  const fx: WordEffectSpec = { id: 'fontColor', by: 'all', duration: 500, stagger: 0, onClick: false }

  it('is used by colour effects unless the effect has its own colour', () => {
    expect(withAccent(fx, { accent: '#3366ff' })).toEqual({ ...fx, color: '#3366FF' })
    expect(withAccent({ ...fx, color: '#FF0000' }, { accent: '#3366FF' }).color).toBe('#FF0000')
    expect(withAccent(fx, {})).toBe(fx)
    expect(withAccent(null, { accent: '#3366FF' })).toBeNull()
  })

  it('never lets anything but a colour through', () => {
    expect(accentOf({ accent: 'red; background: url(x)' })).toBeUndefined()
    expect(accentOf({ accent: '#FFF' })).toBe('#FFF')
    expect(accentOf(null)).toBeUndefined()
  })
})

describe('this piece’s words and help', () => {
  it('has help pages whose words exist', () => {
    expect(EDIT_HELP.length).toBeGreaterThan(0)
    for (const topic of EDIT_HELP) {
      expect(EDIT_WORDS).toHaveProperty(topic.title)
      expect(EDIT_WORDS).toHaveProperty(topic.body)
    }
  })
})
