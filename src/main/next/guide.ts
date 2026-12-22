// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named guide-*.ts. Its channels start with "guide2:".
import { app, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { V1Parts } from '../v1'
import { checkGate } from '../later/gate'
import { LanguageStore } from '../languages'
import { getSetting, setSetting } from '../library'
import { blockedWhenLocked, LOCKED_ERROR } from '../../shared/safety'
import { decideAtStart, latestNotes, WHATS_NEW, type WhatsNewNote, type WhatsNewState } from '../../shared/next/guide-whatsnew'
import { changesFile, countChanges, progress, SEND_PAGE, TEXT_MODES, type TextMode } from '../../shared/next/guide-translate'
import type { TranslationOpen, TranslationSaved } from '../../shared/next/guide-types'

const SEEN_KEY = 'guide2.seenVersion'

export function setupGuide(p: V1Parts): { stop(): void } {
  const lib = p.lib

  /** The Sunday lock lives in sunday-lock.json; read it fresh so this never disagrees with the lock itself. */
  const locked = (): boolean => {
    try {
      return !!JSON.parse(fs.readFileSync(path.join(lib.root, 'sunday-lock.json'), 'utf8')).locked
    } catch {
      return false
    }
  }
  const channels: string[] = []
  const handle = (channel: string, fn: (e: IpcMainInvokeEvent, ...a: never[]) => unknown) => {
    channels.push(channel)
    ipcMain.handle(channel, (e, ...args) => {
      if (blockedWhenLocked(channel) && locked()) throw new Error(LOCKED_ERROR)
      const refused = checkGate(channel)
      if (refused) throw new Error(refused)
      return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(e, ...args)
    })
  }

  // ---------------------------------------------------------------- what's new

  // For automatic checks: pretend to be another version.
  const version = process.env.ZAMAR_TEST_VERSION || app.getVersion()
  // Decided once, when Zamar starts, before the first-start question can save anything.
  const start = decideAtStart(WHATS_NEW, {
    seen: getSetting<string | null>(lib, SEEN_KEY, null),
    current: version,
    firstStart: getSetting<string | null>(lib, 'ui.mode', null) === null
  })
  let pending: WhatsNewNote[] = start.show
  // Nothing to show: remember the version now. Otherwise it is remembered when the page is closed,
  // so a crash or a power cut before anyone read it shows it again.
  if (start.remember && !pending.length) setSetting(lib, SEEN_KEY, start.remember)

  handle('guide2:whatsNew:get', (): WhatsNewState => ({ version, pending, latest: latestNotes(WHATS_NEW, version) }))
  handle('guide2:whatsNew:seen', () => {
    pending = []
    if (start.remember) setSetting(lib, SEEN_KEY, start.remember)
  })

  // ---------------------------------------------------------------- editing a translation

  const languages = new LanguageStore(path.join(lib.root, 'languages'))
  const inUse = (code: string) => getSetting<string>(lib, 'ui.language', '').toLowerCase() === code.toLowerCase()

  handle('guide2:lang:get', (_e, code: string): TranslationOpen | null => {
    const pack = languages.load(String(code))
    if (!pack) return null
    return { code: pack.code, name: pack.name, words: pack.words, changes: languages.changes(pack.code), inUse: inUse(pack.code) }
  })

  handle('guide2:lang:saveText', (_e, code: string, key: string, mode: TextMode, text: string | null): TranslationSaved => {
    if (!TEXT_MODES.includes(mode) || (text !== null && typeof text !== 'string')) return { problem: 'unknown' }
    const r = languages.edit(String(code), String(key), mode, text)
    if (r.problem || !r.pack || !r.changes) return { problem: r.problem ?? 'missing' }
    return {
      problem: null,
      text: r.pack.words[key]?.[mode] ?? '',
      mine: r.changes.changes[key]?.[mode] !== undefined,
      changed: countChanges(r.changes),
      ...progress(r.pack.words)
    }
  })

  handle('guide2:lang:create', (_e, code: string, name: string) => languages.create(String(code ?? ''), String(name ?? '')))

  handle('guide2:lang:saveChangesFile', async (_e, code: string): Promise<'saved' | 'nothing' | null> => {
    const win = p.window()
    const ch = languages.changes(String(code))
    if (!countChanges(ch)) return 'nothing'
    if (!win) return null
    const res = await dialog.showSaveDialog(win, {
      title: p.t('guide.tr.saveFile'),
      defaultPath: `zamar-${ch.code.toLowerCase()}-fixes.json`,
      filters: [{ name: p.t('lang.fileKind'), extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null
    fs.writeFileSync(res.filePath, changesFile(ch, version))
    return 'saved'
  })

  handle('guide2:lang:openSendPage', () => void shell.openExternal(SEND_PAGE))

  return {
    stop() {
      for (const c of channels) ipcMain.removeHandler(c)
    }
  }
}
