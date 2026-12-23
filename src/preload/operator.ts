import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import type { ZamarApi } from '../shared/types'
import { mediaUrl } from '../shared/media'
import { v2Api } from './v2'
import { NEXT_CHANNEL } from '../shared/next'

/** The later features talk to the main process only on their own channels. */
const LATER_CHANNEL = /^(listen|record|roles|addons|span):[\w:.-]+$/

const call = (ch: string, ...args: unknown[]) => ipcRenderer.invoke(ch, ...args)
function listen<T>(ch: string, cb: (v: T) => void): () => void {
  const fn = (_e: IpcRendererEvent, v: T) => cb(v)
  ipcRenderer.on(ch, fn)
  return () => ipcRenderer.removeListener(ch, fn)
}

const api: ZamarApi = {
  songs: {
    search: (q) => call('songs:search', q),
    get: (id) => call('songs:get', id),
    save: (s) => call('songs:save', s),
    remove: (id) => call('songs:remove', id),
    history: (id) => call('songs:history', id),
    restore: (v) => call('songs:restore', v),
    moveKey: (id, steps) => call('songs:moveKey', id, steps)
  },
  songUse: {
    report: (from, to) => call('songUse:report', from, to),
    forSong: (id) => call('songUse:forSong', id),
    remove: (id) => call('songUse:remove', id),
    add: (id, date) => call('songUse:add', id, date),
    saveCsv: (from, to) => call('songUse:exportCsv', from, to),
    copy: (from, to) => call('songUse:copy', from, to),
    openCcli: () => call('songUse:openCcli'),
    settings: () => call('songUse:settings'),
    setSettings: (p) => call('songUse:setSettings', p),
    onChanged: (cb) => listen('songUse:changed', () => cb())
  },
  bibles: {
    list: () => call('bibles:list'),
    query: (id, q) => call('bibles:query', id, q),
    remove: (id) => call('bibles:remove', id)
  },
  items: { build: (ref) => call('items:build', ref) },
  presentations: {
    search: (q) => call('presentations:search', q),
    rename: (id, title) => call('presentations:rename', id, title),
    remove: (id) => call('presentations:remove', id)
  },
  services: {
    list: () => call('services:list'),
    create: (n) => call('services:create', n),
    rename: (id, n) => call('services:rename', id, n),
    remove: (id) => call('services:remove', id),
    items: (id) => call('services:items', id),
    add: (id, ref, title) => call('services:add', id, ref, title),
    move: (itemId, d) => call('services:move', itemId, d),
    removeItem: (itemId) => call('services:removeItem', itemId)
  },
  live: {
    get: () => call('live:get'),
    show: (item, index, sid) => call('live:show', item, index, sid),
    go: (i) => call('live:go', i),
    step: (d) => call('live:step', d),
    setBlack: (on) => call('live:black', on),
    setClear: (on) => call('live:clear', on),
    setLogo: (on) => call('live:logo', on),
    setPaused: (p) => call('live:paused', p),
    restartMedia: () => call('live:restart'),
    onChange: (cb) => listen('live:state', cb)
  },
  displays: {
    status: () => call('displays:status'),
    choose: (id) => call('displays:choose', id),
    setProjector: (on) => call('displays:projector', on),
    onChange: (cb) => listen('displays:status', cb)
  },
  transitions: {
    get: () => call('transitions:get'),
    set: (t) => call('transitions:set', t),
    onChange: (cb) => listen('transitions:changed', cb),
    slow: () => call('transitions:slow'),
    onSlow: (cb) => listen('transitions:slow', cb),
    retry: () => call('transitions:retry')
  },
  outputs: {
    stage: () => call('outputs:stage'),
    setStage: (patch) => call('outputs:setStage', patch),
    stream: () => call('outputs:stream'),
    setStream: (patch) => call('outputs:setStream', patch),
    onStream: (cb) => listen('outputs:stream', cb),
    copyStreamLink: (lan) => call('outputs:copyStreamLink', lan),
    contrast: () => call('outputs:contrast'),
    onContrast: (cb) => listen('outputs:contrast', cb)
  },
  settings: {
    theme: () => call('settings:theme'),
    setTheme: (t) => call('settings:setTheme', t),
    pickBackground: () => call('settings:pickBackground'),
    clearBackground: () => call('settings:clearBackground'),
    onTheme: (cb) => listen('settings:theme', cb),
    mediaUrl: (file) => mediaUrl(file),
    logo: () => call('settings:logo'),
    setLogo: (patch) => call('settings:setLogo', patch),
    pickLogo: () => call('settings:pickLogo'),
    removeLogo: () => call('settings:removeLogo'),
    onLogo: (cb) => listen('settings:logo', cb),
    mode: () => call('settings:mode'),
    setMode: (m) => call('settings:setMode', m)
  },
  media: {
    list: (q) => call('media:list', q),
    get: (id) => call('media:get', id),
    pick: () => call('media:pick'),
    update: (id, patch) => call('media:update', id, patch),
    remove: (id) => call('media:remove', id),
    crop: (id, rect) => call('media:crop', id, rect),
    useAsBackground: (id) => call('media:background', id),
    onAdded: (cb) => listen('media:added', cb)
  },
  finder: {
    keys: () => call('finder:keys'),
    setKeys: (patch) => call('finder:setKeys', patch),
    search: (p, q, page) => call('finder:search', p, q, page),
    save: (p) => call('finder:save', p),
    openBrowser: (q) => call('finder:browser', q),
    ai: (p, d, n, style) => call('finder:ai', p, d, n, style),
    saveAi: (id, name) => call('finder:saveAi', id, name),
    openLink: (url) => call('finder:link', url)
  },
  importer: {
    pick: (k) => call('import:pick', k),
    openPaths: (paths) => call('import:openPaths', paths),
    pathForFile: (file) => webUtils.getPathForFile(file),
    pasteText: (t) => call('import:paste', t),
    commit: (id, keys, options) => call('import:commit', id, keys, options),
    onProgress: (cb) => listen('import:progress', cb),
    batches: () => call('import:batches'),
    undo: (id) => call('import:undo', id)
  },
  remote: {
    status: () => call('remote:status'),
    setOn: (on) => call('remote:setOn', on),
    newCode: () => call('remote:newCode'),
    setService: (id) => ipcRenderer.send('remote:service', id),
    onStatus: (cb) => listen('remote:status', cb)
  },
  look: {
    get: () => call('look:get'),
    set: (l) => call('look:set', l),
    shown: () => ipcRenderer.sendSync('look:shown'),
    onShown: (cb) => listen('look:shown', cb)
  },
  language: {
    current: ipcRenderer.sendSync('language:current') ?? null,
    list: () => call('language:list'),
    choose: (code) => call('language:choose', code),
    add: () => call('language:add'),
    saveBlank: () => call('language:saveBlank'),
    online: () => call('language:online'),
    download: (code) => call('language:download', code),
    remove: (code) => call('language:remove', code)
  },
  safety: {
    lock: {
      get: () => call('safety:lock:get'),
      lock: (pin) => call('safety:lock:lock', pin),
      unlock: (pin) => call('safety:lock:unlock', pin),
      setAutoSunday: (on) => call('safety:lock:auto', on),
      clearPin: (pin) => call('safety:lock:clearPin', pin),
      onChange: (cb) => listen('safety:lock', cb)
    },
    check: (serviceId) => call('safety:check', serviceId),
    overlay: {
      get: () => call('safety:overlay:get'),
      setCountdown: (c) => call('safety:overlay:countdown', c),
      setBanner: (b) => call('safety:overlay:banner', b),
      setTimer: (t) => call('safety:overlay:timer', t),
      onChange: (cb) => listen('safety:overlay', cb)
    },
    fixWords: (text) => call('safety:fixWords', text),
    serviceFile: {
      save: (serviceId) => call('safety:file:save', serviceId),
      open: () => call('safety:file:open'),
      useLook: (token) => call('safety:file:useLook', token),
      onOpened: (cb) => listen('safety:opened', cb),
      pending: () => call('safety:file:pending')
    },
    lost: {
      list: () => call('safety:lost:list'),
      searchFolder: () => call('safety:lost:search'),
      replace: (lost) => call('safety:lost:replace', lost)
    },
    /** A song's words were corrected from the big-screen panel, or lost files came back. */
    onLibraryChanged: (cb) => {
      const offs = [listen('safety:wordsFixed', () => cb()), listen('safety:relinked', () => cb())]
      return () => offs.forEach((o) => o())
    }
  },
  later: {
    call: (ch, ...args) => {
      if (!LATER_CHANNEL.test(ch)) return Promise.reject(new Error('Unknown action: ' + ch))
      return call(ch, ...args)
    },
    on: (ch, cb) => (LATER_CHANNEL.test(ch) ? listen(ch, cb) : () => {})
  },
  next: {
    call: (ch, ...args) => {
      if (!NEXT_CHANNEL.test(ch)) return Promise.reject(new Error('Unknown action: ' + ch))
      return call(ch, ...args)
    },
    on: (ch, cb) => (NEXT_CHANNEL.test(ch) ? listen(ch, cb) : () => {})
  },
  v1a: {
    songTags: () => call('v1a:songTags'),
    looks: {
      list: () => call('looks:list'),
      saveCurrent: (name) => call('looks:saveCurrent', name),
      overwrite: (id) => call('looks:saveOver', id),
      apply: (id) => call('looks:apply', id),
      rename: (id, name) => call('looks:rename', id, name),
      remove: (id) => call('looks:remove', id),
      onChange: (cb) => listen('looks:changed', cb)
    },
    setRehearse: (on) => call('live:rehearse', on),
    setNoBackground: (on) => call('live:noBackground', on),
    fixToday: (text) => call('live:fixToday', text),
    unfixToday: () => call('live:unfixToday'),
    services: {
      addText: (serviceId, ref, after) => call('services:addText', serviceId, ref, after),
      editText: (itemId, ref) => call('services:editText', itemId, ref),
      useLook: (itemId, lookId) => call('services:useLook', itemId, lookId)
    }
  },
  app: {
    version: () => call('app:version'),
    libraryPath: () => call('app:libraryPath'),
    openLibrary: () => call('app:openLibrary'),
    recovered: () => call('app:recovered')
  },
  system: {
    shortcuts: {
      get: () => call('system:shortcuts:get'),
      set: (c) => call('system:shortcuts:set', c),
      onChange: (cb) => listen('system:shortcuts', cb)
    },
    library: {
      info: () => call('system:library:info'),
      move: () => call('system:library:setFolder'),
      onProgress: (cb) => listen('system:library:progress', cb),
      removeOld: () => call('system:library:removeOld'),
      forgetNote: () => call('system:library:forgetNote')
    },
    backups: {
      list: () => call('system:backups:list'),
      restore: (file) => call('system:backups:restore', file)
    },
    updates: {
      get: () => call('system:updates:get'),
      setOn: (on) => call('system:updates:setOn', on),
      dismiss: () => call('system:updates:dismiss'),
      open: () => call('system:updates:open'),
      onChange: (cb) => listen('system:updates', cb)
    }
  },
  v2: v2Api
}

contextBridge.exposeInMainWorld('zamar', api)
