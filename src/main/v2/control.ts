// Version 2 "control" feature: main-process side. Wired up from src/main/v2.ts.
// Stream Deck / Companion over the web, OSC, and MIDI presses from the main window.

import { clipboard, ipcMain, session, type WebContents } from 'electron'
import { getSetting, setSetting } from '../library'
import { isControlButton, type ControlPatch, type MidiTrigger } from '../../shared/v2/control'
import type { V2Feature, V2Parts } from '../v2'
import { makeControlHost } from './control-host'
import { ControlManager } from './control-manager'

const SETTINGS_KEY = 'v2.control'

export function setupControl(p: V2Parts): V2Feature {
  // Today's list: the main window already tells the phone remote which list is open; listen in too.
  let serviceId: number | null = null
  ipcMain.on('remote:service', (_e, id: unknown) => {
    serviceId = typeof id === 'number' ? id : null
  })

  const host = makeControlHost({
    db: p.lib.db,
    bibles: p.bibles,
    live: p.live,
    theme: p.theme,
    logo: p.logo,
    overlay: p.safety.overlay,
    countdownLabel: () => p.t('over.labelDefault'),
    serviceId: () => serviceId
  })
  const manager = new ControlManager({
    load: () => getSetting<unknown>(p.lib, SETTINGS_KEY, null),
    save: (s) => setSetting(p.lib, SETTINGS_KEY, s),
    host,
    onStatus: (s) => p.broadcast('v2:control:status', s)
  })
  p.live.onChange(() => manager.push())
  p.safety.overlay.onChange(() => manager.push())
  void manager.resume().then(() => p.broadcast('v2:control:status', manager.status()))

  // Settings. Changing them goes through the Sunday lock ("set…" is refused while locked) so a
  // Stream Deck that works at 9:55 cannot be broken by a stray click; running actions never is.
  const isMain = (wc: WebContents) => wc === p.window()?.webContents
  ipcMain.handle('v2:control:status', () => manager.status())
  p.safety.handle('v2:control:set', (e, patch: ControlPatch) => (isMain(e.sender) ? manager.set(patch) : manager.status()))
  p.safety.handle('v2:control:setNewKey', (e) => (isMain(e.sender) ? manager.newKey() : manager.status()))
  p.safety.handle('v2:control:setLearn', (e, button: unknown, trigger: MidiTrigger | null) => {
    if (!isMain(e.sender) || !isControlButton(button)) return manager.status()
    return manager.learn(button, trigger)
  })
  ipcMain.handle('v2:control:midi', (e, button: unknown) => {
    if (isMain(e.sender) && isControlButton(button)) manager.midi(button)
  })

  ipcMain.handle('v2:control:copy', (e, text: unknown) => {
    if (isMain(e.sender) && typeof text === 'string' && text.length <= 2000) clipboard.writeText(text)
  })

  // Web MIDI: only the main window may use it. Electron asks for 'midiSysex' even when the page
  // asks for plain MIDI (sysex: false), so both are allowed for the main window only; Zamar never
  // sends anything to a device, it only listens. Every other permission keeps Electron's usual answer.
  try {
    const ses = session.defaultSession
    const operatorPage = (wc: WebContents | null | undefined) => !!wc && (isMain(wc) || /\/operator\/index\.html/.test(wc.getURL()))
    const isMidi = (permission: string) => permission === 'midi' || permission === 'midiSysex'
    ses.setPermissionRequestHandler((wc, permission, cb) => cb(isMidi(permission) ? operatorPage(wc) : true))
    ses.setPermissionCheckHandler((wc, permission) => (isMidi(permission) ? operatorPage(wc) : true))
  } catch (e) {
    console.error('Zamar: MIDI permission could not be set', e)
  }

  return {
    stop: () => manager.stop()
  }
}
