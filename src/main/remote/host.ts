// What the phone remote may see and do, built from the same pieces the main window uses.

import type { DatabaseSync } from 'node:sqlite'
import type { ItemRef, LogoSettings, PresentItem, Theme } from '../../shared/types'
import { buildView, type RemoteCommand, type RemoteFound, type RemoteListItem, type RemoteView } from '../../shared/remote'
import { WORDS, type Translate, type WordKey } from '../../shared/words'
import type { BibleStore } from '../bibles'
import type { LiveController } from '../live'
import { buildItem } from '../items'
import { searchSongs } from '../songs'
import { listServices, serviceItems } from '../services'
import type { RemoteHost } from './server'

export interface HostParts {
  db: DatabaseSync
  bibles: BibleStore
  live: LiveController
  theme(): Theme
  logo(): LogoSettings
  t: Translate
  /** The list open in the main window, if it said so. */
  serviceId(): number | null
}

const PHONE_KEYS = (Object.keys(WORDS) as WordKey[]).filter((k) => k.startsWith('phone.'))

export function makeRemoteHost(p: HostParts): Omit<RemoteHost, 'onPhones'> {
  const service = () => {
    const all = listServices(p.db)
    return all.find((s) => s.id === p.serviceId()) ?? all[0] ?? null
  }
  const show = (ref: ItemRef, serviceItemId: number | null) => {
    const item: PresentItem | null = buildItem(p.db, p.bibles, ref, p.theme())
    if (item?.slides.length) p.live.show(item, 0, serviceItemId)
  }
  return {
    view(): RemoteView {
      const s = service()
      const list: RemoteListItem[] = s
        ? serviceItems(p.db, s.id).map((i) => ({
            id: i.id,
            title: i.title,
            kind: i.ref.kind === 'song' || i.ref.kind === 'bible' || i.ref.kind === 'media' ? i.ref.kind : 'other'
          }))
        : []
      return buildView(p.live.state, {
        hasLogo: !!p.logo().file,
        listName: s?.name ?? '',
        list,
        names: { picture: p.t('phone.picture'), video: p.t('phone.video'), sound: p.t('phone.sound') }
      })
    },
    words(): Record<string, string> {
      return Object.fromEntries(PHONE_KEYS.map((k) => [k, p.t(k)]))
    },
    run(cmd: RemoteCommand): void {
      const live = p.live
      switch (cmd.do) {
        case 'next':
          return live.step(1)
        case 'prev':
          return live.step(-1)
        case 'go':
          return live.go(cmd.index)
        case 'black':
          return live.setBlack(cmd.on)
        case 'clear':
          return live.setClear(cmd.on)
        case 'logo':
          return live.setLogo(cmd.on && !!p.logo().file)
        case 'pause':
          return live.setPaused(cmd.on)
        case 'restart':
          return live.restartMedia()
        case 'showSong':
          return show({ kind: 'song', songId: cmd.id }, null)
        case 'showItem': {
          const s = service()
          const it = s ? serviceItems(p.db, s.id).find((i) => i.id === cmd.id) : undefined
          if (it) show(it.ref, it.id)
          return
        }
        case 'showVerse': {
          try {
            const pick = JSON.parse(cmd.pick) as { b?: unknown; r?: { book?: unknown; chapter?: unknown } }
            if (typeof pick.b === 'string' && pick.r && typeof pick.r.book === 'string' && typeof pick.r.chapter === 'number') {
              show({ kind: 'bible', bibleId: pick.b, ref: pick.r as Extract<ItemRef, { kind: 'bible' }>['ref'] }, null)
            }
          } catch {
            // not a verse Zamar offered
          }
          return
        }
      }
    },
    find(q: string): RemoteFound {
      const out: RemoteFound = { songs: [], verses: [] }
      if (!q.trim()) return out
      out.songs = searchSongs(p.db, q, 20).map((s) => ({ id: s.id, title: s.title, line: s.match ?? s.firstLine }))
      const bible = p.bibles.list()[0]
      if (bible) {
        const r = p.bibles.query(bible.id, q)
        if (r.kind === 'passage') {
          const text = r.verses.map((v) => v.text).join(' ')
          out.verses = [{ pick: JSON.stringify({ b: bible.id, r: r.ref }), label: `${r.label} (${bible.abbreviation})`, text: text.length > 160 ? text.slice(0, 160) + '…' : text }]
        } else if (r.kind === 'search') {
          out.verses = r.hits.slice(0, 20).map((h) => ({ pick: JSON.stringify({ b: bible.id, r: h.ref }), label: h.label, text: h.text }))
        }
      }
      return out
    }
  }
}
