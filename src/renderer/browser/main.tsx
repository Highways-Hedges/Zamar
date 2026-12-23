import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { BrowserState } from '../../shared/types'
import { setTranslation, word, type UiMode, type Word, type WordKey } from '../../shared/words'
import '@fontsource-variable/inter'
import '../operator/styles.css'
import '../operator/look.css'

// Words of the chosen language (English when none), handed over by the preload.
setTranslation((window as unknown as { zamarBrowserWords?: Record<string, Partial<Word>> | null }).zamarBrowserWords ?? null)
document.documentElement.dataset.look = (window as unknown as { zamarBrowserLook?: string }).zamarBrowserLook || 'dark'
const mode: UiMode = new URLSearchParams(location.search).get('mode') === 'pro' ? 'pro' : 'simple'
const t = (key: WordKey, vars?: Record<string, string | number>) => word(mode, key, vars)
const api = window.zamarBrowser

function Toolbar() {
  const [state, setState] = useState<BrowserState>({ url: '', title: '', canBack: false, canForward: false, loading: true, message: '', messageKind: '' })
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  useEffect(() => api.onState(setState), [])
  useEffect(() => {
    if (!editing) setText(state.url)
  }, [state.url, editing])
  return (
    <div className="webbar">
      <div className="webrow">
        <button className="iconbtn big" aria-label={t('web.back')} title={t('web.back')} disabled={!state.canBack} onClick={() => api.back()}>
          ←
        </button>
        <button className="iconbtn big" aria-label={t('web.forward')} title={t('web.forward')} disabled={!state.canForward} onClick={() => api.forward()}>
          →
        </button>
        <button className="iconbtn big" aria-label={t('web.reload')} title={t('web.reload')} onClick={() => api.reload()}>
          ⟳
        </button>
        <form
          style={{ flex: 1, display: 'flex' }}
          onSubmit={(e) => {
            e.preventDefault()
            setEditing(false)
            api.go(text)
          }}
        >
          <input
            className="input"
            style={{ flex: 1, padding: '7px 10px' }}
            aria-label={t('web.address')}
            placeholder={t('web.address')}
            value={text}
            onFocus={(e) => {
              setEditing(true)
              e.target.select()
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setText(e.target.value)}
          />
        </form>
        <button className="btn primary" onClick={() => api.usePicture()} title={t('web.useHint')}>
          {t('web.useButton')}
        </button>
      </div>
      <div className="webrow hint">
        <span style={{ flex: 1 }}>{t('web.how')}</span>
        {state.message ? <span className={state.messageKind === 'ok' ? 'okmsg' : state.messageKind === 'error' ? 'error' : ''}>{state.message}</span> : null}
      </div>
      <div className="webrow hint" style={{ color: 'var(--notice-ink)' }}>
        {t('web.owned')}
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Toolbar />)
