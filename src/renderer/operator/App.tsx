import { useCallback, useEffect, useRef, useState } from 'react'
import type { DisplayStatus, ItemRef, LiveState, PresentItem, Service, ServiceItem, Theme } from '../../shared/types'
import { DEFAULT_THEME } from '../../shared/types'
import { SongsPanel } from './SongsPanel'
import { BiblePanel } from './BiblePanel'
import { ItemView } from './ItemView'
import { ServicePanel } from './ServicePanel'
import { LivePanel } from './LivePanel'
import { SongEditor, type EditorTarget } from './SongEditor'
import { ImportDialog } from './ImportDialog'
import { SettingsDialog } from './SettingsDialog'

const api = window.zamar

export interface Selected {
  item: PresentItem
  serviceItemId: number | null
}

export function App() {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)
  const [display, setDisplay] = useState<DisplayStatus | null>(null)
  const [live, setLive] = useState<LiveState>({ item: null, index: 0, black: false, clear: false, serviceItemId: null })
  const [tab, setTab] = useState<'songs' | 'bible'>('songs')
  const [selected, setSelected] = useState<Selected | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [items, setItems] = useState<ServiceItem[]>([])
  const [editor, setEditor] = useState<EditorTarget | null>(null)
  const [dialog, setDialog] = useState<'import' | 'settings' | null>(null)
  const [libraryVersion, setLibraryVersion] = useState(0)
  const [recovered, setRecovered] = useState(false)
  const songSearch = useRef<HTMLInputElement>(null)
  const bibleInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void api.settings.theme().then(setTheme)
    void api.displays.status().then(setDisplay)
    void api.live.get().then(setLive)
    void api.app.recovered().then(setRecovered)
    void loadServices()
    const offs = [api.live.onChange(setLive), api.displays.onChange(setDisplay), api.settings.onTheme(setTheme)]
    return () => offs.forEach((o) => o())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadServices(preferId?: number) {
    let list = await api.services.list()
    if (!list.length) {
      await api.services.create('Sunday service')
      list = await api.services.list()
    }
    setServices(list)
    const remembered = preferId ?? Number(localStorage.getItem('zamar.service'))
    const id = list.find((s) => s.id === remembered)?.id ?? list[0].id
    setServiceId(id)
  }

  useEffect(() => {
    if (serviceId == null) return
    localStorage.setItem('zamar.service', String(serviceId))
    void api.services.items(serviceId).then(setItems)
  }, [serviceId])

  const select = useCallback(async (ref: ItemRef, serviceItemId: number | null = null) => {
    const item = await api.items.build(ref)
    if (item) setSelected({ item, serviceItemId })
    else setSelected(null)
    return item
  }, [])

  // Rebuild the selected item when the theme or library changes (e.g. after a song edit).
  useEffect(() => {
    if (selected) void select(selected.item.ref, selected.serviceItemId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, libraryVersion])

  const goLive = useCallback(
    (index: number) => {
      if (!selected) return
      void api.live.show(selected.item, index, selected.serviceItemId)
    },
    [selected]
  )

  // Keyboard control. Ignored while typing or while a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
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
      if (editor || dialog || mod || e.altKey) return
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
  }, [editor, dialog, live.black, live.clear, live.item])

  const projectorScreens = display ? display.displays.length : 0
  const activeScreen = display?.displays.find((d) => d.id === display.activeId)
  const liveSlide = live.item?.slides[live.index]
  const liveSummary = live.black
    ? 'Screen is black'
    : live.item && liveSlide
      ? `${live.item.title} · ${liveSlide.label} (slide ${live.index + 1} of ${live.item.slides.length})${live.clear ? ' · text cleared' : ''}`
      : 'Nothing on the projector yet'

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <rect x="1" y="1" width="24" height="24" rx="6" fill="#F2A33A" />
            <path d="M8 8h10L8 18h10" stroke="#101217" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Zamar
        </div>
        <label className="field" style={{ flexDirection: 'row', alignItems: 'center', fontSize: 13 }}>
          Service
          <select
            className="select"
            style={{ padding: '6px 8px', fontSize: 13 }}
            value={serviceId ?? ''}
            onChange={async (e) => {
              if (e.target.value === 'new') {
                const name = `Service ${new Date().toLocaleDateString()}`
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
            <option value="new">+ New service…</option>
          </select>
        </label>
        <div className={`livebar ${live.item && !live.black ? '' : 'idle'}`} role="status" aria-live="polite">
          <span className="livetag">LIVE</span>
          <span className="ellipsis">{liveSummary}</span>
        </div>
        <div className={`screenstatus ${display?.projectorOn ? '' : 'warn'}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={display?.projectorOn ? '#7FD49B' : '#F7C77A'} strokeWidth="2" aria-hidden="true">
            <rect x="2" y="4" width="20" height="13" rx="2" />
            <path d="M8 21h8M12 17v4" />
          </svg>
          {display?.projectorOn
            ? `Projector on ${activeScreen?.label ?? 'second screen'}`
            : projectorScreens < 2
              ? 'Only one screen found'
              : 'Projector is off'}
          <button className="linkbtn" onClick={() => setDialog('settings')}>
            Settings
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn ${live.black ? 'on' : ''}`} aria-pressed={live.black} onClick={() => void api.live.setBlack(!live.black)}>
            Black<span className="key">B</span>
          </button>
          <button className={`btn ${live.clear ? 'on' : ''}`} aria-pressed={live.clear} onClick={() => void api.live.setClear(!live.clear)}>
            Clear text<span className="key">C</span>
          </button>
        </div>
      </header>

      {recovered ? (
        <div className="banner" role="alert">
          <span style={{ flex: 1 }}>Zamar closed unexpectedly last time. The projector is back on the slide that was showing.</span>
          <button className="btn" onClick={() => setRecovered(false)}>
            OK
          </button>
        </div>
      ) : null}

      <div className="body">
        <aside className="left">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'songs'} className={`tab ${tab === 'songs' ? 'active' : ''}`} onClick={() => setTab('songs')}>
              Songs
            </button>
            <button role="tab" aria-selected={tab === 'bible'} className={`tab ${tab === 'bible' ? 'active' : ''}`} onClick={() => setTab('bible')}>
              Bible
            </button>
            <button className="tab" onClick={() => setDialog('import')}>
              Import
            </button>
          </div>
          {tab === 'songs' ? (
            <SongsPanel
              inputRef={songSearch}
              version={libraryVersion}
              selectedSongId={selected?.item.ref.kind === 'song' ? selected.item.ref.songId : null}
              onPick={(id) => void select({ kind: 'song', songId: id })}
              onNew={() => setEditor({ songId: null })}
            />
          ) : (
            <BiblePanel inputRef={bibleInput} version={libraryVersion} onPick={(ref) => void select(ref)} />
          )}
        </aside>

        <main className="center">
          <ItemView
            selected={selected}
            theme={theme}
            stage={display?.stage ?? { width: 1920, height: 1080 }}
            live={live}
            onGoLive={goLive}
            onEdit={(songId) => setEditor({ songId })}
            onAddToService={async () => {
              if (!selected || serviceId == null) return
              setItems(await api.services.add(serviceId, selected.item.ref, selected.item.title))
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
              if (item) setTab(it.ref.kind === 'bible' ? 'bible' : 'songs')
            }}
            onMove={async (id, d) => setItems(await api.services.move(id, d))}
            onRemove={async (id) => setItems(await api.services.removeItem(id))}
          />
          <LivePanel live={live} theme={theme} stage={display?.stage ?? { width: 1920, height: 1080 }} />
        </aside>
      </div>

      <footer className="footer">
        <span>Saved automatically</span>
        <span>Space or → next slide</span>
        <span>← previous</span>
        <span>B black screen</span>
        <span>C clear text</span>
        <span>Ctrl+F find song</span>
        <span>Ctrl+B Bible</span>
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
            setSelected(null)
            setLibraryVersion((v) => v + 1)
          }}
        />
      ) : null}
      {dialog === 'import' ? (
        <ImportDialog
          onClose={() => setDialog(null)}
          onChanged={() => setLibraryVersion((v) => v + 1)}
          onPasteLyrics={() => {
            setDialog(null)
            setEditor({ songId: null })
          }}
        />
      ) : null}
      {dialog === 'settings' ? <SettingsDialog theme={theme} display={display} onTheme={setTheme} onClose={() => setDialog(null)} /> : null}
    </div>
  )
}
