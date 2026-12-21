import { useEffect, useState } from 'react'
import type { AiPicture, AiProvider, AiStyle, FoundPicture, FreeProvider, MediaInfo, PictureKeys } from '../../shared/types'
import { EMPTY_KEYS } from '../../shared/types'
import type { WordKey } from '../../shared/words'
import { useUi } from './ui'

interface Props {
  /** Search words taken from the slide on screen or the selected item. */
  suggestions: string[]
  onClose(): void
  onSaved(m: MediaInfo): void
}

type Tab = 'free' | 'web' | 'ai'

const FREE: { id: FreeProvider; name: string; needsKey: boolean }[] = [
  { id: 'openverse', name: 'Openverse', needsKey: false },
  { id: 'wikimedia', name: 'Wikimedia Commons', needsKey: false },
  { id: 'pexels', name: 'Pexels', needsKey: true },
  { id: 'pixabay', name: 'Pixabay', needsKey: true },
  { id: 'unsplash', name: 'Unsplash', needsKey: true }
]

const AI: { id: AiProvider; name: string }[] = [
  { id: 'pollinations', name: 'Pollinations' },
  { id: 'cloudflare', name: 'Cloudflare' }
]

const STYLES: AiStyle[] = ['photo', 'painting', 'watercolour', 'simple', 'none']

type KeyedProvider = 'pexels' | 'pixabay' | 'unsplash' | AiProvider

export const KEY_PAGES: Record<KeyedProvider, string> = {
  pexels: 'https://www.pexels.com/api/',
  pixabay: 'https://pixabay.com/api/docs/',
  unsplash: 'https://unsplash.com/oauth/applications',
  pollinations: 'https://enter.pollinations.ai',
  cloudflare: 'https://dash.cloudflare.com/profile/api-tokens'
}

const SERVICE_NAME: Record<KeyedProvider, string> = {
  pexels: 'Pexels',
  pixabay: 'Pixabay',
  unsplash: 'Unsplash',
  pollinations: 'Pollinations',
  cloudflare: 'Cloudflare'
}

function hasKey(keys: PictureKeys, p: FreeProvider | AiProvider): boolean {
  if (p === 'pexels') return !!keys.pexels
  if (p === 'pixabay') return !!keys.pixabay
  if (p === 'unsplash') return !!keys.unsplash
  if (p === 'pollinations') return !!keys.pollinations
  if (p === 'cloudflare') return !!keys.cloudflareAccount && !!keys.cloudflareToken
  return true
}

function errorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  // Electron puts "Error invoking remote method …: Error: " in front of messages from the main process.
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

/** The one-time setup for a service that needs a free key: a link to get it and a box to paste it in. */
export function KeyStep({ provider, keys, onSaved }: { provider: KeyedProvider; keys: PictureKeys; onSaved(k: PictureKeys): void }) {
  const { t } = useUi()
  const [value, setValue] = useState(provider === 'cloudflare' ? keys.cloudflareToken : keys[provider])
  const [account, setAccount] = useState(keys.cloudflareAccount)
  const [saved, setSaved] = useState(false)
  const service = SERVICE_NAME[provider]
  async function save() {
    const patch: Partial<PictureKeys> = provider === 'cloudflare' ? { cloudflareAccount: account, cloudflareToken: value } : { [provider]: value }
    onSaved(await window.zamar.finder.setKeys(patch))
    setSaved(true)
  }
  return (
    <div className="keystep">
      <div style={{ fontWeight: 600 }}>{t('finder.needKey', { service })}</div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>{t('finder.keyStep1', { service })}</span>
        <button className="btn blue" onClick={() => void window.zamar.finder.openLink(KEY_PAGES[provider])}>
          {t('finder.getKey')} ↗
        </button>
      </div>
      {provider === 'unsplash' ? <div className="hint">{t('finder.unsplashSteps')}</div> : null}
      <div>{t('finder.keyStep2')}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {provider === 'cloudflare' ? (
          <input className="input" style={{ flex: '1 1 160px' }} aria-label={t('finder.cfAccount')} placeholder={t('finder.cfAccount')} value={account} onChange={(e) => setAccount(e.target.value)} />
        ) : null}
        <input
          className="input"
          style={{ flex: '2 1 240px' }}
          type="password"
          aria-label={provider === 'cloudflare' ? t('finder.cfToken') : provider === 'unsplash' ? t('finder.unsplashKey') : t('finder.keyPaste')}
          placeholder={provider === 'cloudflare' ? t('finder.cfToken') : provider === 'unsplash' ? t('finder.unsplashKey') : t('finder.keyPaste')}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setSaved(false)
          }}
        />
        <button className="btn primary" disabled={!value.trim() || (provider === 'cloudflare' && !account.trim())} onClick={() => void save()}>
          {t('finder.saveKey')}
        </button>
        {saved ? <span className="saved" style={{ alignSelf: 'center' }}>{t('finder.keySaved')}</span> : null}
      </div>
    </div>
  )
}

export function PictureFinder({ suggestions, onClose, onSaved }: Props) {
  const { t } = useUi()
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('zamar.findertab') as Tab) || 'free')
  const [keys, setKeys] = useState<PictureKeys>(EMPTY_KEYS)
  const [q, setQ] = useState(() => sessionStorage.getItem('zamar.finderq') ?? suggestions[0] ?? '')
  // free pictures
  const [provider, setProvider] = useState<FreeProvider>(() => (sessionStorage.getItem('zamar.finderp') as FreeProvider) || 'openverse')
  const [results, setResults] = useState<FoundPicture[]>([])
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<'' | 'search' | 'save' | 'ai'>('')
  const [error, setError] = useState('')
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  // web
  const [opened, setOpened] = useState(false)
  // ai
  const [aiProvider, setAiProvider] = useState<AiProvider>(() => (sessionStorage.getItem('zamar.findera') as AiProvider) || 'pollinations')
  const [description, setDescription] = useState('')
  const [style, setStyle] = useState<AiStyle>('photo')
  const [made, setMade] = useState<AiPicture[]>([])

  useEffect(() => {
    void window.zamar.finder.keys().then(setKeys)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    sessionStorage.setItem('zamar.findertab', tab)
    sessionStorage.setItem('zamar.finderq', q)
    sessionStorage.setItem('zamar.finderp', provider)
    sessionStorage.setItem('zamar.findera', aiProvider)
  }, [tab, q, provider, aiProvider])

  async function search(more = false) {
    if (!q.trim() || !hasKey(keys, provider)) return
    const nextPage = more ? page + 1 : 1
    setBusy('search')
    setError('')
    try {
      const found = await window.zamar.finder.search(provider, q, nextPage)
      setSearched(true)
      setResults(more ? [...results, ...found.filter((f) => !results.some((r) => r.id === f.id))] : found)
      setPage(nextPage)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  async function useFound(p: FoundPicture) {
    setBusy('save')
    setSavedKey(p.provider + p.id)
    setError('')
    try {
      onSaved(await window.zamar.finder.save(p))
    } catch (e) {
      setError(errorText(e))
      setSavedKey(null)
    } finally {
      setBusy('')
    }
  }

  async function makeAi() {
    if (!description.trim() || !hasKey(keys, aiProvider)) return
    setBusy('ai')
    setError('')
    setMade([])
    try {
      setMade(await window.zamar.finder.ai(aiProvider, description, 4, style))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  async function useAi(p: AiPicture) {
    setBusy('save')
    setSavedKey(p.id)
    try {
      onSaved(await window.zamar.finder.saveAi(p.id, description))
    } catch (e) {
      setError(errorText(e))
      setSavedKey(null)
    } finally {
      setBusy('')
    }
  }

  const freeInfo = FREE.find((f) => f.id === provider)!
  const suggestionChips = suggestions.length ? (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <span className="hint">{t('finder.suggest')}</span>
      {suggestions.map((w) => (
        <button
          key={w}
          className="chipbtn"
          onClick={() => {
            if (tab === 'ai') setDescription(description ? `${description}, ${w}` : w)
            else setQ(w)
          }}
        >
          {w}
        </button>
      ))}
    </div>
  ) : null

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('finder.title')}>
      <div className="modal">
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('finder.title')}</h1>
          <button className="btn" onClick={onClose}>
            {t('done')}
          </button>
        </div>
        <div className="finderTabs" role="tablist">
          {(
            [
              ['free', 'finder.tabFree'],
              ['web', 'finder.tabWeb'],
              ['ai', 'finder.tabAi']
            ] as [Tab, WordKey][]
          ).map(([id, key]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id)
                setError('')
              }}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {tab === 'free' ? (
          <>
            <form
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
              onSubmit={(e) => {
                e.preventDefault()
                void search()
              }}
            >
              <label className="field" style={{ flex: '3 1 260px' }}>
                {t('finder.search')}
                <input className="input" autoFocus value={q} placeholder={t('finder.searchExample')} onChange={(e) => setQ(e.target.value)} />
              </label>
              <label className="field" style={{ flex: '1 1 180px' }}>
                {t('finder.source')}
                <select
                  className="select"
                  value={provider}
                  onChange={(e) => {
                    setProvider(e.target.value as FreeProvider)
                    setResults([])
                    setSearched(false)
                    setError('')
                  }}
                >
                  {FREE.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.needsKey ? '' : ` (${t('finder.noKeyNeeded')})`}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn primary" type="submit" disabled={!q.trim() || busy === 'search' || !hasKey(keys, provider)}>
                {busy === 'search' ? t('finder.searching') : t('finder.go')}
              </button>
            </form>
            {suggestionChips}
            {freeInfo.needsKey && !hasKey(keys, provider) ? <KeyStep provider={provider as 'pexels' | 'pixabay' | 'unsplash'} keys={keys} onSaved={setKeys} /> : null}
            {error ? <div className="error">{error}</div> : null}
            <div className="results">
              {results.map((r) => {
                const key = r.provider + r.id
                return (
                  <button key={key} className={`result ${savedKey === key ? 'chosen' : ''}`} disabled={busy === 'save'} onClick={() => void useFound(r)} title={t('finder.use')}>
                    <img src={r.thumbUrl} alt={r.title} loading="lazy" referrerPolicy="no-referrer" />
                    <span className="ellipsis" style={{ fontSize: 12, fontWeight: 600, maxWidth: '100%' }}>
                      {r.title}
                    </span>
                    <span className="freebadge">{t('media.free', { licence: r.licence || '?' })}</span>
                    {r.provider === 'unsplash' ? (
                      // The credit wording Unsplash asks for.
                      <span className="sub ellipsis">{t('finder.unsplashCredit', { name: r.creator || '?' })}</span>
                    ) : r.creator ? (
                      <span className="sub ellipsis">{t('finder.by', { name: r.creator })}</span>
                    ) : null}
                    <span className="sub">{savedKey === key && busy === 'save' ? t('finder.saving') : t('finder.use')}</span>
                  </button>
                )
              })}
            </div>
            {results.length && results.length % 20 === 0 ? (
              <div>
                <button className="btn" disabled={busy === 'search'} onClick={() => void search(true)}>
                  {t('finder.more')}
                </button>
              </div>
            ) : null}
            {searched && !results.length && busy !== 'search' && !error ? <div className="hint">{t('finder.noResults')}</div> : null}
          </>
        ) : null}

        {tab === 'web' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 720 }}>
            <div>{t('finder.webIntro')}</div>
            <form
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
              onSubmit={(e) => {
                e.preventDefault()
                void window.zamar.finder.openBrowser(q)
                setOpened(true)
              }}
            >
              <label className="field" style={{ flex: '1 1 300px' }}>
                {t('finder.webSearch')}
                <input className="input" autoFocus value={q} placeholder={t('finder.searchExample')} onChange={(e) => setQ(e.target.value)} />
              </label>
              <button className="btn primary" type="submit">
                {t('finder.webOpen')} ↗
              </button>
            </form>
            {suggestionChips}
            <div className="notice">{t('finder.webWarn')}</div>
            {opened ? <div className="saved">{t('finder.webOpened')}</div> : null}
          </div>
        ) : null}

        {tab === 'ai' ? (
          <>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="field" style={{ flex: '3 1 320px' }}>
                {t('finder.aiDescribe')}
                <input
                  className="input"
                  autoFocus
                  value={description}
                  placeholder={t('finder.aiExample')}
                  onChange={(e) => setDescription(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void makeAi()
                  }}
                />
              </label>
              <label className="field" style={{ flex: '1 1 140px' }}>
                {t('finder.aiStyle')}
                <select className="select" value={style} onChange={(e) => setStyle(e.target.value as AiStyle)}>
                  {STYLES.map((s) => (
                    <option key={s} value={s}>
                      {t(`finder.style.${s}` as WordKey)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" style={{ flex: '1 1 140px' }}>
                {t('finder.aiService')}
                <select
                  className="select"
                  value={aiProvider}
                  onChange={(e) => {
                    setAiProvider(e.target.value as AiProvider)
                    setError('')
                  }}
                >
                  {AI.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn primary" disabled={!description.trim() || busy === 'ai' || !hasKey(keys, aiProvider)} onClick={() => void makeAi()}>
                {t('finder.aiMake')}
              </button>
            </div>
            {suggestionChips}
            <div className="hint">{t('finder.aiNote')}</div>
            {!hasKey(keys, aiProvider) ? <KeyStep provider={aiProvider} keys={keys} onSaved={setKeys} /> : null}
            {busy === 'ai' ? <div className="notice">{t('finder.aiMaking')}</div> : null}
            {error ? <div className="error">{error}</div> : null}
            <div className="results">
              {made.map((p) => (
                <button key={p.id} className={`result ${savedKey === p.id ? 'chosen' : ''}`} disabled={busy === 'save'} onClick={() => void useAi(p)}>
                  <img src={p.dataUrl} alt={p.prompt} />
                  <span className="sub">{savedKey === p.id && busy === 'save' ? t('finder.saving') : t('finder.use')}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
