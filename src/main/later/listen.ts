// Bible verses found by listening to the preacher: the main-process side.
// The operator window does the hearing and the speech-to-text (in a Web Worker); this
// side keeps the settings, downloads the listening pack once, hands it to the window,
// and turns the words heard into suggestion cards using the Bible's index.
// Nothing here touches the big screen: a card is only shown when the operator picks it.

import { app, net, systemPreferences } from 'electron'
import path from 'node:path'
import { getSetting, setSetting } from '../library'
import type { LaterParts, LaterFeature } from './parts'
import { ListenPacks } from './listen-pack'
import { heardSuggestions } from './listen-heard'
import { DEFAULT_LISTEN, MODELS, type HeardInput, type ListenDownload, type ListenModelId, type ListenSettings, type ListenStatus } from '../../shared/later/listen'

const KEY = 'listen'

export function setupListen(p: LaterParts): LaterFeature {
  // The runtime is in the built app's assets (or node_modules while developing).
  const packs = new ListenPacks(path.join(p.lib.root, 'models'), [
    path.join(__dirname, '../renderer/assets'),
    path.join(app.getAppPath(), 'node_modules/onnxruntime-web/dist')
  ])
  let download: ListenDownload | null = null
  let abort: AbortController | null = null
  let lastSent = 0

  const settings = (): ListenSettings => {
    const s = { ...DEFAULT_LISTEN, ...getSetting<Partial<ListenSettings>>(p.lib, KEY, {}) }
    if (!MODELS[s.model]) s.model = DEFAULT_LISTEN.model
    return s
  }

  const status = (): ListenStatus => ({
    settings: settings(),
    installed: packs.installed(),
    download,
    test: process.env.ZAMAR_LISTEN_TEST === '1'
  })

  const send = (force = false) => {
    // Progress comes many times a second; the window only needs a few.
    const now = Date.now()
    if (!force && now - lastSent < 250) return
    lastSent = now
    p.broadcast('listen:status', status())
  }

  const isModel = (id: unknown): id is ListenModelId => typeof id === 'string' && id in MODELS

  p.handle('listen:status', () => status())

  // Changing set-up: refused while the Sunday lock is on (the name ends in :save...).
  p.handle('listen:saveSettings', (_e, patch: Partial<ListenSettings>) => {
    const next = { ...settings(), ...(patch ?? {}) }
    if (!isModel(next.model)) next.model = DEFAULT_LISTEN.model
    if (!['careful', 'normal', 'eager'].includes(next.sensitivity)) next.sensitivity = 'normal'
    setSetting(p.lib, KEY, next)
    send(true)
    return status()
  })

  // Downloading does not change the service, so it is allowed when locked.
  p.handle('listen:download', (_e, id: unknown) => {
    const model = isModel(id) ? id : settings().model
    if (download && !download.finished && !download.error) return status()
    abort = new AbortController()
    download = { model, done: 0, total: 0 }
    const fetchFn = (url: string, init?: { signal?: AbortSignal }) => net.fetch(url, { signal: init?.signal })
    void packs
      .download(
        model,
        fetchFn,
        (done, total) => {
          download = { model, done, total }
          send()
        },
        abort.signal
      )
      .then(() => {
        download = { model, done: download?.total ?? 0, total: download?.total ?? 0, finished: true }
      })
      .catch((e: unknown) => {
        const aborted = abort?.signal.aborted
        download = aborted ? null : { model, done: download?.done ?? 0, total: download?.total ?? 0, error: e instanceof Error ? e.message : String(e) }
      })
      .finally(() => {
        abort = null
        send(true)
      })
    send(true)
    return status()
  })

  p.handle('listen:cancelDownload', () => {
    abort?.abort()
    return status()
  })

  p.handle('listen:removePack', (_e, id: unknown) => {
    if (isModel(id)) packs.remove(id)
    send(true)
    return status()
  })

  // The model and runtime, read from the library folder, for the speech worker.
  p.handle('listen:loadPack', (_e, id: unknown) => packs.load(isModel(id) ? id : settings().model))

  // macOS asks the person once before an app may hear the microphone.
  p.handle('listen:askMic', async () => {
    if (process.platform !== 'darwin') return true
    if (systemPreferences.getMediaAccessStatus('microphone') === 'granted') return true
    return systemPreferences.askForMediaAccess('microphone')
  })

  // Words heard: running the service, so allowed when locked.
  // The Bible chosen in the Bible tab; if none was chosen yet, the first one.
  p.handle('listen:heard', (_e, input: HeardInput) => {
    const bibleId = p.bibles.get(input?.bibleId) ? input.bibleId : (p.bibles.list()[0]?.id ?? '')
    return heardSuggestions(p.bibles, { ...input, bibleId })
  })

  return {
    stop() {
      abort?.abort()
    }
  }
}
