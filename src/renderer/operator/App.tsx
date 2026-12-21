import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DisplayStatus, ImportPreview, ItemRef, LiveState, LogoSettings, MediaInfo, MediaPatch, PresentItem, Service, ServiceItem, Theme } from '../../shared/types'
import { suggestWords } from '../../shared/media'
import { DEFAULT_LOGO, DEFAULT_THEME } from '../../shared/types'
import type { UiMode } from '../../shared/words'
import { makeUi, UiProvider } from './ui'
import { SongsPanel } from './SongsPanel'
import { BiblePanel } from './BiblePanel'
import { SlidesPanel } from './SlidesPanel'
import { ItemView } from './ItemView'
import { ServicePanel } from './ServicePanel'
import { LivePanel } from './LivePanel'
import { SongEditor, type EditorTarget } from './SongEditor'
import { ImportDialog } from './ImportDialog'
import { SettingsDialog } from './SettingsDialog'
import { MediaPanel } from './MediaPanel'
import { PictureFinder } from './PictureFinder'
import { CropDialog } from './CropDialog'
import { HelpDialog } from './HelpDialog'
import { SafetyPanel } from './safety/SafetyPanel'
import { refuseIfLocked, useLock } from './safety/store'
import { LaterToolbar } from './later'
import { can, onRolesChanged, refuseByRole, useRoles } from './later/roles'
import { offerAddonFile } from './later/addons'
import { SpanScreenNote } from './later/span'
import { ListenCards } from './later/listen'

const api = window.zamar

export interface Selected {
  item: PresentItem
  serviceItemId: number | null
}

export function App() {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)
  const [display, setDisplay] = useState<DisplayStatus | null>(null)
  const [live, setLive] = useState<LiveState>({ item: null, index: 0, black: false, clear: false, logo: false, serviceItemId: null })
  const [tab, setTab] = useState<'songs' | 'bible' | 'slides' | 'media'>('songs')
  const [dropped, setDropped] = useState<ImportPreview | null>(null)
  const [dragging, setDragging] = useState(false)
  const [selected, setSelected] = useState<Selected | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [items, setItems] = useState<ServiceItem[]>([])
  const [editor, setEditor] = useState<EditorTarget | null>(null)
  const [dialog, setDialog] = useState<'import' | 'settings' | 'finder' | 'crop' | 'help' | null>(null)
  const [media, setMedia] = useState<MediaInfo | null>(null)
  const [mediaNote, setMediaNote] = useState('')
  const [libraryVersion, setLibraryVersion] = useState(0)
  const [recovered, setRecovered] = useState(false)
  const [logo, setLogo] = useState<LogoSettings>(DEFAULT_LOGO)
  // undefined while loading; null when the first-launch question has not been answered yet.
  const [mode, setMode] = useState<UiMode | null | undefined>(undefined)
  const ui = useMemo(() => makeUi(mode ?? 'simple', logo), [mode, logo])
  const { t, pro } = ui
  const lock = useLock()
  const roles = useRoles()
  const songSearch = useRef<HTMLInputElement>(null)
  const bibleInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void api.settings.theme().then(setTheme)
    void api.displays.status().then(setDisplay)
    void api.live.get().then(setLive)
    void api.app.recovered().then(setRecovered)
    void api.settings.logo().then(setLogo)
    void api.settings.mode().then(setMode)
    void loadServices()
    const offs = [
      api.live.onChange(setLive),
      api.displays.onChange(setDisplay),
      api.settings.onTheme(setTheme),
      api.settings.onLogo(setLogo),
      // A picture saved from the web browser or the picture finder: show it.
      api.media.onAdded((m) => {
        setLibraryVersion((v) => v + 1)
        setTab('media')
        void select({ kind: 'media', mediaId: m.id })
      }),
      // An add-on was added, turned on or off, or removed: lists show or hide its things.
      api.later.on('addons:changed', () => setLibraryVersion((v) => v + 1))
    ]
    return () => offs.forEach((o) => o())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadServices(preferId?: number) {
    let list = await api.services.list()
    if (!list.length) {
      // Someone who may not make lists (or nobody signed in yet) just sees none until a list exists.
      if (!can('services:create')) {
        setServices([])
        setServiceId(null)
        setItems([])
        return
      }
      await api.services.create(t('header.firstServiceName'))
      list = await api.services.list()
    }
    setServices(list)
    const remembered = preferId ?? Number(localStorage.getItem('zamar.service'))
    const id = list.find((s) => s.id === remembered)?.id ?? list[0].id
    setServiceId(id)
  }

  // Someone signed in, or this computer moved to another campus: its lists, and what may be changed.
  useEffect(
    () =>
      onRolesChanged(() => {
        void loadServices()
        setLibraryVersion((v) => v + 1)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  useEffect(() => {
    if (serviceId == null) return
    localStorage.setItem('zamar.service', String(serviceId))
    void api.services.items(serviceId).then(setItems)
  }, [serviceId])

  // The phone remote shows the same list, and hears about every change to it.
  useEffect(() => api.remote.setService(serviceId), [serviceId, items, services])

  // The last item asked for; a slower, older request never replaces a newer pick.
  const wanted = useRef<{ ref: ItemRef; serviceItemId: number | null; seq: number } | null>(null)
  const select = useCallback(async (ref: ItemRef, serviceItemId: number | null = null) => {
    const seq = (wanted.current?.seq ?? 0) + 1
    wanted.current = { ref, serviceItemId, seq }
    const item = await api.items.build(ref)
    if (wanted.current?.seq !== seq) return item
    if (item) setSelected({ item, serviceItemId })
    else setSelected(null)
    return item
  }, [])

  // The selected picture's details, for its settings (darken, loop, crop…).
  const selectedMediaId = selected?.item.ref.kind === 'media' ? selected.item.ref.mediaId : null
  useEffect(() => {
    setMediaNote('')
    if (selectedMediaId == null) setMedia(null)
    else void api.media.get(selectedMediaId).then(setMedia)
  }, [selectedMediaId, libraryVersion])

  const changeMedia = useCallback(
    async (patch: MediaPatch) => {
      if (selectedMediaId == null) return
      setMedia(await api.media.update(selectedMediaId, patch))
      if (selected) void select(selected.item.ref, selected.serviceItemId)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedMediaId, selected]
  )

  // Search words for the picture finder, from the slide on screen or the one picked.
  const suggestions = useMemo(
    () => suggestWords(live.item?.slides[live.index]?.content ?? selected?.item.slides[0]?.content),
    [live.item, live.index, selected]
  )

  // Rebuild the selected item when the theme or library changes (e.g. after a song edit).
  useEffect(() => {
    const w = wanted.current
    if (w && selected) void select(w.ref, w.serviceItemId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, libraryVersion])

  const goLive = useCallback(
    (index: number) => {
      if (!selected) return
      void api.live.show(selected.item, index, selected.serviceItemId)
    },
    [selected]
  )

  const chooseMode = useCallback((m: UiMode) => {
    setMode(m)
    void api.settings.setMode(m)
  }, [])

  // The logo screen needs a logo: without one, open Settings where it can be added.
  const toggleLogoScreen = useCallback(() => {
    if (!logo.file) setDialog('settings')
    else void api.live.setLogo(!live.logo)
  }, [logo.file, live.logo])

  // Keyboard control. Ignored while typing or while a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (e.key === 'F1') {
        e.preventDefault()
        if (!editor && !dialog && mode !== null) setDialog('help')
        return
      }
      if (mod && e.key.toLowerCase() === 'f' && !editor && !dialog) {
        e.preventDefault()
        setTab('songs')
        setTimeout(() => songSearch.current?.focus(), 0)
        return
      }
      if (mod && e.key.toLowerCase() === 'b' && !editor && !dialog) {
        e.preventDefault()
        setTab('bible')
        setTimeout(() => bibleInput.current?.focus(), 0)
        return
      }
      // Also ignored while any other pop-up (e.g. a Sunday safety one) is open.
      if (editor || dialog || mode === null || mod || e.altKey || document.querySelector('[aria-modal="true"]')) return
      const el = e.target as HTMLElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        if (e.key === 'Escape') el.blur()
        return
      }
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
          e.preventDefault()
          void api.live.step(1)
          break
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          e.preventDefault()
          void api.live.step(-1)
          break
        case 'b':
        case 'B':
        case '.':
          void api.live.setBlack(!live.black)
          break
        case 'l':
        case 'L':
          toggleLogoScreen()
          break
        case 'c':
        case 'C':
          void api.live.setClear(!live.clear)
          break
        case 'Escape':
          void api.live.setClear(true)
          break
        default:
          if (/^[1-9]$/.test(e.key) && live.item) void api.live.go(Number(e.key) - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, dialog, mode, live.black, live.clear, live.item, toggleLogoScreen])

  // Drop a PowerPoint (or song) file anywhere on the window to bring it in.
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const paths = [...(e.dataTransfer?.files ?? [])].map((f) => api.importer.pathForFile(f)).filter(Boolean)
      if (!paths.length) return
      // An add-on asks "Add this?" itself instead of going through bringing in files.
      const addon = paths.find((p) => /\.zamaraddon$/i.test(p))
      if (addon) return offerAddonFile(addon)
      if (refuseByRole('import:openPaths')) return
      setDialog('import')
      try {
        const p = await api.importer.openPaths(paths)
        if (p) setDropped(p)
      } catch (err) {
        console.error(err)
      }
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  const projectorScreens = display ? display.displays.length : 0
  const activeScreen = display?.displays.find((d) => d.id === display.activeId)
  const liveSlide = live.item?.slides[live.index]
  const liveSummary = live.black
    ? t('live.black')
    : live.logo
      ? t('live.logo')
      : live.item && liveSlide
        ? t('live.summary', { title: live.item.title, label: liveSlide.label, n: live.index + 1, total: live.item.slides.length }) +
          (live.clear ? t('live.cleared') : '')
        : t('live.nothing')
  const topButton = (label: string, hint: string, key: string, on: boolean, onClick: () => void) => (
    <div className="topbtn">
      <button className={`btn ${on ? 'on' : ''}`} aria-pressed={on} title={hint} onClick={onClick}>
        {label}
        <span className="key">{key}</span>
      </button>
      {pro ? null : <span className="hint">{hint}</span>}
    </div>
  )

  return (
    <UiProvider value={ui}>
      <div className="app">
        <header className="header">
          <div className="brand">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
              <rect x="1" y="1" width="24" height="24" rx="6" fill="#F2A33A" />
              <path d="M8 8h10L8 18h10" stroke="#101217" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Zamar
          </div>
          <div className="modeswitch" role="radiogroup" aria-label={t('mode.label')}>
            <button role="radio" aria-checked={!pro} title={t('mode.simpleHint')} onClick={() => chooseMode('simple')}>
              {t('mode.simple')}
            </button>
            <button role="radio" aria-checked={pro} title={t('mode.proHint')} onClick={() => chooseMode('pro')}>
              {t('mode.pro')}
            </button>
          </div>
          <label className="field" style={{ flexDirection: 'row', alignItems: 'center', fontSize: 13 }}>
            {t('header.service')}
            <select
              className="select"
              style={{ padding: '6px 8px', fontSize: 13 }}
              value={serviceId ?? ''}
              onChange={async (e) => {
                if (e.target.value === 'new') {
                  const name = t('header.newServiceName', { date: new Date().toLocaleDateString() })
                  const s = await api.services.create(name)
                  await loadServices(s.id)
                } else setServiceId(Number(e.target.value))
              }}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              {can('services:create', roles) ? <option value="new">{t('header.newService')}</option> : null}
            </select>
          </label>
          <div className={`livebar ${(live.item || live.logo) && !live.black ? '' : 'idle'}`} role="status" aria-live="polite">
            <span className="livetag">{t('header.liveTag')}</span>
            <span className="ellipsis">{liveSummary}</span>
          </div>
          <div className={`screenstatus ${display?.projectorOn ? '' : 'warn'}`}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke={display?.projectorOn ? '#7FD49B' : '#F7C77A'}
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="2" y="4" width="20" height="13" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            {display?.span ? (
              <SpanScreenNote status={display} />
            ) : display?.projectorOn
              ? t('screen.on', { screen: activeScreen?.label ?? t('screen.second') })
              : projectorScreens < 2
                ? t('screen.one')
                : t('screen.off')}
            <button className="linkbtn" onClick={() => setDialog('settings')}>
              {t('header.settings')}
            </button>
            <button className="helpbtn" title={t('help.key')} onClick={() => setDialog('help')}>
              {t('help.button')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <LaterToolbar />
            {topButton(t('header.black'), t('header.blackHint'), 'B', live.black, () => void api.live.setBlack(!live.black))}
            {topButton(t('header.clear'), t('header.clearHint'), 'C', live.clear, () => void api.live.setClear(!live.clear))}
            {topButton(t('header.logo'), logo.file ? t('header.logoHint') : t('logo.needFirst'), 'L', live.logo, toggleLogoScreen)}
          </div>
        </header>

        {recovered ? (
          <div className="banner" role="alert">
            <span style={{ flex: 1 }}>{t('recovered')}</span>
            <button className="btn" onClick={() => setRecovered(false)}>
              {t('ok')}
            </button>
          </div>
        ) : null}

        <div className="body">
          <aside className="left">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === 'songs'} className={`tab ${tab === 'songs' ? 'active' : ''}`} onClick={() => setTab('songs')}>
                {t('tab.songs')}
              </button>
              <button role="tab" aria-selected={tab === 'bible'} className={`tab ${tab === 'bible' ? 'active' : ''}`} onClick={() => setTab('bible')}>
                {t('tab.bible')}
              </button>
              <button role="tab" aria-selected={tab === 'media'} className={`tab ${tab === 'media' ? 'active' : ''}`} onClick={() => setTab('media')}>
                {t('tab.media')}
              </button>
              <button role="tab" aria-selected={tab === 'slides'} className={`tab ${tab === 'slides' ? 'active' : ''}`} onClick={() => setTab('slides')}>
                {t('tab.slides')}
              </button>
              <button className="tab" onClick={() => refuseIfLocked(lock) || refuseByRole('import:pick') || setDialog('import')}>
                {t('tab.import')}
              </button>
            </div>
            {tab === 'songs' ? (
              <SongsPanel
                inputRef={songSearch}
                version={libraryVersion}
                selectedSongId={selected?.item.ref.kind === 'song' ? selected.item.ref.songId : null}
                onPick={(id) => void select({ kind: 'song', songId: id })}
                onNew={() => refuseIfLocked(lock) || refuseByRole('songs:save') || setEditor({ songId: null })}
              />
            ) : tab === 'slides' ? (
              <SlidesPanel
                version={libraryVersion}
                selectedId={selected?.item.ref.kind === 'presentation' ? selected.item.ref.presentationId : null}
                onPick={(id) => void select({ kind: 'presentation', presentationId: id })}
                onImport={() => refuseIfLocked(lock) || refuseByRole('import:pick') || setDialog('import')}
              />
            ) : tab === 'bible' ? (
              <BiblePanel inputRef={bibleInput} version={libraryVersion} onPick={(ref) => void select(ref)} />
            ) : (
              <MediaPanel
                version={libraryVersion}
                selectedId={selectedMediaId}
                onPick={(id) => void select({ kind: 'media', mediaId: id })}
                onFind={() => setDialog('finder')}
                onAdded={(added) => {
                  setLibraryVersion((v) => v + 1)
                  void select({ kind: 'media', mediaId: added[0].id })
                }}
              />
            )}
            <ListenCards
              onShow={async (ref) => {
                const item = await select(ref)
                if (item) void api.live.show(item, 0, null)
              }}
              onAdd={async (ref) => {
                const item = await api.items.build(ref)
                if (item && serviceId != null) setItems(await api.services.add(serviceId, ref, item.title))
              }}
            />
          </aside>

          <main className="center">
            <ItemView
              selected={selected}
              theme={theme}
              stage={display?.stage ?? { width: 1920, height: 1080 }}
              live={live}
              onGoLive={goLive}
              onEdit={(songId) => refuseIfLocked(lock) || refuseByRole('songs:save') || setEditor({ songId })}
              onChanged={() => setLibraryVersion((v) => v + 1)}
              onDeleted={() => {
                setSelected(null)
                setLibraryVersion((v) => v + 1)
              }}
              onAddToService={async () => {
                if (!selected || serviceId == null) return
                setItems(await api.services.add(serviceId, selected.item.ref, selected.item.title))
              }}
              media={media}
              note={mediaNote}
              onMediaChange={(patch) => void changeMedia(patch)}
              onCrop={() => setDialog('crop')}
              onUseBackground={async () => {
                if (selectedMediaId == null) return
                setTheme(await api.media.useAsBackground(selectedMediaId))
                setMediaNote(t('media.backgroundSet'))
              }}
              onRemoveMedia={async () => {
                if (selectedMediaId == null) return
                await api.media.remove(selectedMediaId)
                wanted.current = null
                setSelected(null)
                setLibraryVersion((v) => v + 1)
              }}
            />
          </main>

          <aside className="right">
            <ServicePanel
              items={items}
              selectedId={selected?.serviceItemId ?? null}
              liveId={live.serviceItemId}
              onPick={async (it) => {
                const item = await select(it.ref, it.id)
                if (item) setTab(it.ref.kind === 'bible' ? 'bible' : it.ref.kind === 'media' ? 'media' : it.ref.kind === 'presentation' ? 'slides' : 'songs')
              }}
              onMove={async (id, d) => setItems(await api.services.move(id, d))}
              onRemove={async (id) => setItems(await api.services.removeItem(id))}
            />
            <LivePanel live={live} theme={theme} stage={display?.stage ?? { width: 1920, height: 1080 }} span={display?.span} />
            <SafetyPanel
              serviceId={serviceId}
              onSettings={() => setDialog('settings')}
              onPickItem={(id) => {
                const it = items.find((x) => x.id === id)
                if (it) void select(it.ref, it.id)
              }}
              onRemoveItem={async (id) => setItems(await api.services.removeItem(id))}
              onServiceOpened={(id) => void loadServices(id)}
              onLibraryChanged={() => setLibraryVersion((v) => v + 1)}
            />
          </aside>
        </div>

        <footer className="footer">
          <span>{t('foot.saved')}</span>
          <span>{t('foot.next')}</span>
          <span>{t('foot.prev')}</span>
          {pro ? (
            <>
              <span>{t('foot.black')}</span>
              <span>{t('foot.clear')}</span>
              <span>{t('foot.logo')}</span>
              <span>{t('foot.find')}</span>
              <span>{t('foot.bible')}</span>
            </>
          ) : null}
        </footer>

        {editor ? (
          <SongEditor
            target={editor}
            theme={theme}
            stage={display?.stage ?? { width: 1920, height: 1080 }}
            onClose={(savedId) => {
              setEditor(null)
              setLibraryVersion((v) => v + 1)
              if (savedId) void select({ kind: 'song', songId: savedId })
            }}
            onDeleted={() => {
              setEditor(null)
              wanted.current = null
              setSelected(null)
              setLibraryVersion((v) => v + 1)
            }}
          />
        ) : null}
        {dialog === 'import' ? (
          <ImportDialog
            initial={dropped}
            onClose={() => {
              setDialog(null)
              setDropped(null)
            }}
            onChanged={() => setLibraryVersion((v) => v + 1)}
            onPasteLyrics={() => {
              setDialog(null)
              setEditor({ songId: null })
            }}
          />
        ) : null}
        {dialog === 'finder' ? (
          <PictureFinder
            suggestions={suggestions}
            onClose={() => setDialog(null)}
            onSaved={(m) => {
              setDialog(null)
              setLibraryVersion((v) => v + 1)
              setTab('media')
              void select({ kind: 'media', mediaId: m.id })
            }}
          />
        ) : null}
        {dialog === 'crop' && media ? (
          <CropDialog
            media={media}
            stage={display?.stage ?? { width: 1920, height: 1080 }}
            onClose={() => setDialog(null)}
            onSaved={(m) => {
              setDialog(null)
              setMedia(m)
              setLibraryVersion((v) => v + 1)
            }}
          />
        ) : null}
        {dialog === 'settings' ? <SettingsDialog theme={theme} display={display} onTheme={setTheme} onClose={() => setDialog(null)} /> : null}
        {dialog === 'help' ? <HelpDialog onClose={() => setDialog(null)} /> : null}
        {dragging ? (
          <div className="overlay centered" style={{ pointerEvents: 'none', border: '3px dashed #F2A33A' }}>
            <div className="welcome" style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
              {t('import.dropHere')}
            </div>
          </div>
        ) : null}
        {mode === null ? (
          <div className="overlay centered" role="dialog" aria-modal="true" aria-label={t('welcome.title')}>
            <div className="welcome">
              <h1>{t('welcome.title')}</h1>
              <p>{t('welcome.body')}</p>
              <button className="card active" onClick={() => chooseMode('simple')}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{t('welcome.new')}</div>
                <div className="sub">{t('welcome.newHint')}</div>
              </button>
              <button className="card" onClick={() => chooseMode('pro')}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{t('welcome.used')}</div>
                <div className="sub">{t('welcome.usedHint')}</div>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </UiProvider>
  )
}
