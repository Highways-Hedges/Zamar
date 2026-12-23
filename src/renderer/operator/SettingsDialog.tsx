import { SongExtrasSection } from './SongsV2'
import { useEffect, useState } from 'react'
import type { DisplayStatus, PictureKeys, Theme } from '../../shared/types'
import { DEFAULT_THEME, EMPTY_KEYS } from '../../shared/types'
import { KEY_PAGES } from './PictureFinder'
import { SlideView } from '../common/SlideView'
import { LogoSettingsSection } from './LogoSettings'
import { V1Settings } from './V1Settings'
import { LaterSettings } from './later'
import { NextSettings } from './next'
import { NASTALIQ_FONT } from '../../shared/next/stage-scripts'
import { AddonLooks } from './later/addons'
import { V2Settings } from './V2Settings'
import { TransitionSettingsSection } from './TransitionSettings'
import { LooksSection } from './v1a/LooksSection'
import { OutputsSettingsSection, ReadabilitySection } from './OutputsSettings'
import { useUi } from './ui'
import { SystemSettings, UpdateNote } from './system/SystemSettings'
import { Need, RolesSettingsNote } from './later/roles'
import { BackrowCheck } from './v2/BackrowCheck'
import { TestPatternsButton } from './v2/TestPatterns'

interface Props {
  theme: Theme
  display: DisplayStatus | null
  onTheme(t: Theme): void
  onClose(): void
}

const FONTS: [string, string][] = [
  ['Inter (built in)', DEFAULT_THEME.fontFamily],
  ['Arial', 'Arial, Helvetica, sans-serif'],
  ['Segoe UI / Helvetica', '"Segoe UI", "Helvetica Neue", Helvetica, sans-serif'],
  ['Verdana', 'Verdana, Geneva, sans-serif'],
  ['Georgia', 'Georgia, "Times New Roman", serif'],
  ['Times New Roman', '"Times New Roman", Times, serif'],
  ['Noto Sans', '"Noto Sans", "Inter Variable", sans-serif'],
  ['Noto Nastaliq Urdu (built in)', NASTALIQ_FONT]
]
const COLORS: [string, string][] = [
  ['White', '#FFFFFF'],
  ['Warm white', '#FFF4D6'],
  ['Yellow', '#FFE066'],
  ['Light blue', '#BFE0FF'],
  ['Black', '#000000']
]
const BACKGROUNDS: [string, string][] = [
  ['Navy', '#0B1A2E'],
  ['Black', '#000000'],
  ['Deep green', '#0F2A22'],
  ['Plum', '#2A1330'],
  ['White', '#FFFFFF']
]

export function SettingsDialog({ theme, display, onTheme, onClose }: Props) {
  const { t, pro, logoFrame } = useUi()
  const [library, setLibrary] = useState('')
  const [version, setVersion] = useState('')
  useEffect(() => {
    void window.zamar.app.libraryPath().then(setLibrary)
    void window.zamar.app.version().then(setVersion)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function set(patch: Partial<Theme>) {
    onTheme(await window.zamar.settings.setTheme({ ...theme, ...patch }))
  }

  const stage = display?.stage ?? { width: 1920, height: 1080 }
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const chosen = display?.chosenId ?? display?.activeId ?? null

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
      <div className="modal">
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('settings.title')}</h1>
          <button className="btn primary" onClick={onClose}>
            {t('done')}
          </button>
        </div>
        <UpdateNote />
        <div className="split">
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <RolesSettingsNote />
            <h2 style={{ margin: 0, fontSize: 15 }}>{t('settings.which')}</h2>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {display?.displays.map((d, i) => {
                const isProjector = display.projectorOn ? d.id === display.activeId : d.id === chosen
                return (
                  <button key={d.id} className={`screen ${isProjector ? 'on' : ''}`} onClick={() => void window.zamar.displays.choose(d.id)}>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{t('settings.screenN', { n: i + 1 })}</div>
                    <div className="hint">
                      {d.label} · {d.width} × {d.height}
                    </div>
                    <div style={{ fontSize: 12, marginTop: 6, color: isProjector ? 'var(--live-text)' : 'var(--muted)', fontWeight: isProjector ? 700 : 400 }}>
                      {isProjector ? t('settings.isProjector') : d.primary ? t('settings.isOperator') : t('settings.notUsed')}
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="hint" style={{ lineHeight: 1.5 }}>
              {display && display.displays.length < 2 ? t('settings.oneScreen') : t('settings.remembers')}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="checkbox" checked={display?.projectorOn ?? false} onChange={(e) => void window.zamar.displays.setProjector(e.target.checked)} />
              {t('settings.showWindow')}
            </label>
            {/* Version 2: test patterns for setting up the big screen. */}
            <TestPatternsButton display={display} />

            <Need action="settings:setLogo">
              <LogoSettingsSection />
            </Need>
            <LooksSection theme={theme} onSet={(p) => void set(p)} onTheme={onTheme} />

            <Need action="settings:setTheme">
            <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('settings.text')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              <label className="field">
                {t('settings.font')}
                <select className="select" value={theme.fontFamily} onChange={(e) => void set({ fontFamily: e.target.value })}>
                  {FONTS.map(([n, v]) => (
                    <option key={n} value={v}>
                      {n}
                    </option>
                  ))}
                  {!FONTS.some(([, v]) => v === theme.fontFamily) ? <option value={theme.fontFamily}>{theme.fontFamily}</option> : null}
                </select>
              </label>
              <label className="field">
                {t('settings.size', { n: theme.maxFontSize })}
                <input
                  type="range"
                  min={40}
                  max={140}
                  value={theme.maxFontSize}
                  onChange={(e) => void set({ maxFontSize: Number(e.target.value) })}
                  style={{ accentColor: 'var(--live)' }}
                />
              </label>
            </div>
            <div className="hint">{t('settings.shrinks')}</div>
            {/* Version 2: is the text big enough for the back row? */}
            <BackrowCheck theme={theme} stage={stage} />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="hint" style={{ width: 90 }}>
                {t('settings.color')}
              </span>
              {COLORS.map(([n, c]) => (
                <button
                  key={c}
                  aria-label={n}
                  title={n}
                  className={`swatch ${theme.color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => void set({ color: c })}
                />
              ))}
              {pro ? (
                <input
                  type="color"
                  aria-label={t('settings.otherColor')}
                  value={theme.color}
                  onChange={(e) => void set({ color: e.target.value.toUpperCase() })}
                />
              ) : null}
              {pro ? (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 12 }}>
                  <input type="checkbox" checked={theme.shadow} onChange={(e) => void set({ shadow: e.target.checked })} /> {t('settings.shadow')}
                </label>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="hint" style={{ width: 90 }}>
                {t('settings.background')}
              </span>
              {BACKGROUNDS.map(([n, c]) => (
                <button
                  key={c}
                  aria-label={n}
                  title={n}
                  className={`swatch ${theme.background === c && !theme.backgroundImage ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => void set({ background: c, backgroundImage: null })}
                />
              ))}
              {pro ? (
                <input
                  type="color"
                  aria-label={t('settings.otherColor')}
                  value={theme.background}
                  onChange={(e) => void set({ background: e.target.value.toUpperCase(), backgroundImage: null })}
                />
              ) : null}
              <button className="btn" onClick={async () => onTheme(await window.zamar.settings.pickBackground())}>
                {t('settings.pickPicture')}
              </button>
              {theme.backgroundImage && !theme.backgroundVideo ? (
                <button className="btn" onClick={async () => onTheme(await window.zamar.settings.clearBackground())}>
                  {t('settings.removePicture')}
                </button>
              ) : null}
            </div>
            {theme.backgroundVideo ? (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="hint" style={{ width: 90 }}>
                  {t('settings.videoBackground')}
                </span>
                <button className="btn" onClick={async () => onTheme(await window.zamar.settings.clearBackground())}>
                  {t('settings.removeVideo')}
                </button>
              </div>
            ) : null}
            {theme.backgroundImage || theme.backgroundVideo ? (
              <label className="field" style={{ maxWidth: 360 }}>
                {t('settings.darken', { n: theme.backgroundDim ?? 0 })}
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={theme.backgroundDim ?? 0}
                  onChange={(e) => void set({ backgroundDim: Number(e.target.value) })}
                  style={{ accentColor: 'var(--live)' }}
                />
              </label>
            ) : null}
            <div className="hint">{t('settings.backgroundTip')}</div>
            <AddonLooks theme={theme} onTheme={onTheme} />
            <ReadabilitySection theme={theme} set={(patch) => void set(patch)} />
            <TransitionSettingsSection theme={theme} stage={stage} backgroundUrl={bg} />
            </Need>
            <SongExtrasSection />
            {pro ? (
              <>
                <Need action="settings:setTheme">
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="hint" style={{ width: 90 }}>
                    {t('settings.songs')}
                  </span>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="radio" name="align" checked={theme.align === 'center'} onChange={() => void set({ align: 'center' })} />{' '}
                    {t('settings.centred')}
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="radio" name="align" checked={theme.align === 'left'} onChange={() => void set({ align: 'left' })} /> {t('settings.left')}
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="hint" style={{ width: 90 }}>
                    {t('settings.rtl')}
                  </span>
                  <select className="select" style={{ width: 'auto' }} value={theme.rtl ?? 'auto'} onChange={(e) => void set({ rtl: e.target.value as Theme['rtl'] })}>
                    <option value="auto">{t('settings.rtlAuto')}</option>
                    <option value="on">{t('settings.rtlOn')}</option>
                    <option value="off">{t('settings.rtlOff')}</option>
                  </select>
                </div>
                <div className="hint">{t('settings.rtlHint')}</div>
                <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('settings.bibleVerses')}</h2>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input type="checkbox" checked={theme.showVerseNumbers} onChange={(e) => void set({ showVerseNumbers: e.target.checked })} />{' '}
                  {t('settings.verseNumbers')}
                </label>
                <label className="field">
                  {t('settings.perSlide', { n: Math.round(theme.bibleMaxChars / 6) })}
                  <input
                    type="range"
                    min={120}
                    max={600}
                    step={20}
                    value={theme.bibleMaxChars}
                    onChange={(e) => void set({ bibleMaxChars: Number(e.target.value) })}
                    style={{ accentColor: 'var(--live)' }}
                  />
                </label>
                </Need>
                <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('settings.library')}</h2>
                <div className="hint">
                  {t('settings.libraryHint')} <span style={{ color: 'var(--text)' }}>{library}</span>
                </div>
                <div>
                  <Need action="app:openLibrary">
                    <button className="btn" onClick={() => void window.zamar.app.openLibrary()}>
                      {t('settings.openLibrary')}
                    </button>
                  </Need>
                </div>
              </>
            ) : (
              <div className="hint">{t('settings.moreInPro')}</div>
            )}
            {pro ? (
              <Need action="outputs:setStage">
                <OutputsSettingsSection display={display} />
              </Need>
            ) : null}
            <Need action="finder:setKeys">
              <PictureKeysSection />
            </Need>
            <SystemSettings />
            <div className="hint">Zamar {version}</div>
          </section>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 15 }}>{t('settings.preview')}</h2>
            <div style={{ borderRadius: 8, overflow: 'hidden', lineHeight: 0, border: '1px solid var(--line2)' }}>
              <SlideView
                slide={{
                  kind: 'song',
                  text: 'Amazing grace! How sweet the sound\nThat saved a wretch like me!',
                  footer: 'Amazing Grace · John Newton · Public domain'
                }}
                theme={theme}
                backgroundUrl={bg}
                logo={logoFrame}
                stage={stage}
                fit
              />
            </div>
            <div style={{ borderRadius: 8, overflow: 'hidden', lineHeight: 0, border: '1px solid var(--line2)' }}>
              <SlideView
                slide={{
                  kind: 'bible',
                  reference: 'John 3:16–17',
                  footer: 'KJV · Public domain',
                  chunks: [
                    {
                      chapter: 3,
                      verse: 16,
                      text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'
                    },
                    {
                      chapter: 3,
                      verse: 17,
                      text: 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.'
                    }
                  ]
                }}
                theme={theme}
                backgroundUrl={bg}
                logo={logoFrame}
                stage={stage}
                fit
              />
            </div>
            <div className="hint">{t('settings.previewHint')}</div>
            <V1Settings />
            <LaterSettings />
            <V2Settings />
            <NextSettings />
          </section>
        </div>
      </div>
    </div>
  )
}

/** Free keys for picture services, pasted once. */
function PictureKeysSection() {
  const { t } = useUi()
  const [keys, setKeys] = useState<PictureKeys>(EMPTY_KEYS)
  const [saved, setSaved] = useState('')
  useEffect(() => {
    void window.zamar.finder.keys().then(setKeys)
  }, [])
  const rows: { key: keyof PictureKeys; name: string; page: string; label: string }[] = [
    { key: 'pexels', name: 'Pexels', page: KEY_PAGES.pexels, label: t('finder.keyPaste') },
    { key: 'pixabay', name: 'Pixabay', page: KEY_PAGES.pixabay, label: t('finder.keyPaste') },
    { key: 'unsplash', name: 'Unsplash', page: KEY_PAGES.unsplash, label: t('finder.unsplashKey') },
    { key: 'pollinations', name: 'Pollinations (AI)', page: KEY_PAGES.pollinations, label: t('finder.keyPaste') },
    { key: 'cloudflareAccount', name: 'Cloudflare (AI)', page: KEY_PAGES.cloudflare, label: t('finder.cfAccount') },
    { key: 'cloudflareToken', name: '', page: '', label: t('finder.cfToken') }
  ]
  async function save(key: keyof PictureKeys, value: string) {
    setKeys(await window.zamar.finder.setKeys({ [key]: value }))
    setSaved(key)
  }
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('finder.keysTitle')}</h2>
      <div className="hint">{t('finder.keysHint')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, auto) 1fr auto', gap: 8, alignItems: 'center' }}>
        {rows.map((r) => (
          <KeyRow key={r.key} row={r} value={keys[r.key]} saved={saved === r.key} onSave={(v) => void save(r.key, v)} />
        ))}
      </div>
    </>
  )
}

function KeyRow({ row, value, saved, onSave }: { row: { name: string; page: string; label: string }; value: string; saved: boolean; onSave(v: string): void }) {
  const { t } = useUi()
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <>
      <span style={{ fontSize: 13 }}>{row.name}</span>
      <input
        className="input"
        type={row.label === t('finder.cfAccount') ? 'text' : 'password'}
        aria-label={`${row.name} ${row.label}`}
        placeholder={row.label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onSave(text)}
      />
      {saved ? (
        <span className="saved">{t('finder.keySaved')}</span>
      ) : row.page ? (
        <button className="linkbtn" onClick={() => void window.zamar.finder.openLink(row.page)}>
          {t('finder.getKey')} ↗
        </button>
      ) : (
        <span />
      )}
    </>
  )
}
