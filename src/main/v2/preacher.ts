// Version 2 "preacher" feature: main-process side. Wired up from src/main/v2.ts.
// The preacher's own phone remote (a separate small server, own PIN and key)
// and the sermon verse list, kept per service in the library settings.

import { gatedHandle } from '../later/gate'
import { ipcMain } from 'electron'
import type { ParsedRef } from '../../shared/reference'
import type { PreacherSettingsSaved } from '../../shared/v2/preacher'
import { WORDS, type WordKey } from '../../shared/words'
import { getSetting, setSetting } from '../library'
import { listServices } from '../services'
import type { V2Feature, V2Parts } from '../v2'
import { makePreacherHost, PreacherManager, VerseLists } from './preacher-core'

const PHONE_KEYS = (Object.keys(WORDS) as WordKey[]).filter((k) => k.startsWith('preacher.phone.'))

export function setupPreacher(p: V2Parts): V2Feature {
  const db = p.lib.db
  // The list open in the main window. The window already tells the phone remote; we listen too.
  let openId: number | null = null
  const serviceId = (): number | null => {
    try {
      const all = listServices(db)
      return all.find((s) => s.id === openId)?.id ?? all[0]?.id ?? null
    } catch {
      return null
    }
  }
  const listName = () => {
    const id = serviceId()
    return listServices(db).find((s) => s.id === id)?.name ?? ''
  }

  const verses = new VerseLists(
    () => getSetting<unknown>(p.lib, 'v2.preacher.verses', {}),
    (v) => setSetting(p.lib, 'v2.preacher.verses', v)
  )
  try {
    verses.keepOnly(listServices(db).map((s) => s.id))
  } catch {
    // tidying only
  }

  const bible = () => p.bibles.list()[0]
  const verseText = (ref: ParsedRef): string => {
    const b = bible()
    if (!b) return ''
    try {
      return p.bibles
        .verses(b.id, ref)
        .slice(0, 3)
        .map((v) => v.text)
        .join(' ')
    } catch {
      return ''
    }
  }
  // A reference the Bible does not have (e.g. John 3:99) is shown back as not understood.
  const exists = (ref: ParsedRef): boolean => {
    const b = bible()
    if (!b) return true
    try {
      return p.bibles.verses(b.id, ref).length > 0
    } catch {
      return true
    }
  }

  const sendVerses = () => {
    p.broadcast('v2:preacher:verses', verses.state(serviceId()))
    manager.push()
  }

  const host = makePreacherHost({
    live: p.live,
    overlay: () => p.safety.overlay.state,
    verses,
    serviceId,
    listName,
    allowSlides: () => manager.settings.allowSlides,
    verseText,
    exists,
    words: () => Object.fromEntries(PHONE_KEYS.map((k) => [k, p.t(k)])),
    names: () => ({ picture: p.t('phone.picture'), video: p.t('phone.video'), sound: p.t('phone.sound') }),
    changed: () => p.broadcast('v2:preacher:verses', verses.state(serviceId())),
    event: (e) => p.broadcast('v2:preacher:event', e)
  })

  const manager = new PreacherManager({
    load: () => getSetting<Partial<PreacherSettingsSaved>>(p.lib, 'v2.preacher', {}),
    save: (s) => setSetting(p.lib, 'v2.preacher', s),
    host,
    onStatus: (s) => p.broadcast('v2:preacher:status', s),
    // For automatic checks on machines with no network: pretend to have this address (as the phone remote does).
    interfaces: process.env.ZAMAR_TEST_ADDRESS
      ? () => ({ test: [{ address: process.env.ZAMAR_TEST_ADDRESS!, family: 'IPv4', internal: false, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: null }] })
      : undefined
  })

  const safe = (fn: () => void) => () => {
    try {
      fn()
    } catch (e) {
      console.error("Zamar: preacher's remote", e)
    }
  }
  p.live.onChange(safe(() => manager.push()))
  p.safety.overlay.onChange(safe(() => manager.push()))
  void manager.resume()

  ipcMain.on('remote:service', (_e, id: unknown) => {
    const next = typeof id === 'number' ? id : null
    if (next === openId) return
    openId = next
    safe(sendVerses)()
  })

  gatedHandle('v2:preacher:status', () => manager.status())
  gatedHandle('v2:preacher:setOn', (_e, on: unknown) => manager.setOn(!!on))
  gatedHandle('v2:preacher:newCode', () => manager.newCode())
  gatedHandle('v2:preacher:setAllowSlides', (_e, on: unknown) => manager.setAllowSlides(!!on))
  gatedHandle('v2:preacher:verses', () => verses.state(serviceId()))
  gatedHandle('v2:preacher:addText', (_e, text: unknown) => {
    const r = verses.add(serviceId(), typeof text === 'string' ? text : '', 'operator', exists)
    sendVerses()
    return r
  })
  gatedHandle('v2:preacher:remove', (_e, id: unknown) => {
    verses.remove(serviceId(), String(id))
    sendVerses()
    return verses.state(serviceId())
  })
  gatedHandle('v2:preacher:clear', () => {
    verses.clear(serviceId())
    sendVerses()
    return verses.state(serviceId())
  })
  gatedHandle('v2:preacher:dismissAsk', () => {
    verses.dismissAsk()
    sendVerses()
    return verses.state(serviceId())
  })

  return {
    wordsChanged: safe(() => manager.pushWords()),
    stop: () => manager.stop()
  }
}
