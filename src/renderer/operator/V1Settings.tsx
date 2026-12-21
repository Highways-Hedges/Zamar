import { useEffect, useState } from 'react'
import type { LanguageInfo, Look, OnlineLanguage } from '../../shared/languages'
import { RemoteSettingsSection } from './RemoteSettings'
import { useUi } from './ui'
import { Need } from './later/roles'

/** Put the chosen look on the page. styles in v1.css key off this. */
export function applyLook(look: Look): void {
  document.documentElement.dataset.look = look
}

/** The colours of the Zamar window: the usual dark look or high contrast. */
function LookSection() {
  const { t } = useUi()
  const [look, setLook] = useState<Look>((document.documentElement.dataset.look as Look) || 'dark')
  const choose = async (l: Look) => {
    const saved = await window.zamar.look.set(l)
    setLook(saved)
    applyLook(saved)
  }
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('look.title')}</h2>
      <div role="radiogroup" aria-label={t('look.label')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(['dark', 'contrast'] as const).map((l) => (
          <button key={l} role="radio" aria-checked={look === l} className={`btn ${look === l ? 'blue' : ''}`} onClick={() => void choose(l)}>
            {t(l === 'dark' ? 'look.dark' : 'look.contrast')}
          </button>
        ))}
      </div>
      <div className="hint">{t('look.hint')}</div>
    </>
  )
}

/** Choose the language; in Pro, also save the blank file for a translator and add a finished one. */
function LanguageSection() {
  const { t, pro } = useUi()
  const api = window.zamar.language
  const [list, setList] = useState<LanguageInfo[]>([])
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const current = api.current?.code ?? ''
  // undefined: not asked yet; null: looking.
  const [online, setOnline] = useState<OnlineLanguage[] | null | undefined>(undefined)
  const [getting, setGetting] = useState('')
  useEffect(() => {
    void api.list().then(setList)
  }, [api])

  async function add() {
    const res = await api.add()
    if (!res) return
    if (!res.ok) return setNote({ text: t('lang.bad'), bad: true })
    setList(await api.list())
    setNote({
      text: t('lang.added', { name: res.info.name, done: res.info.done, total: res.info.total }) + (res.problems ? ' ' + t('lang.addedProblems', { n: res.problems }) : '')
    })
  }

  async function look() {
    setNote(null)
    setOnline(null)
    try {
      setOnline(await api.online())
    } catch {
      setOnline(undefined)
      setNote({ text: t('lang.offline'), bad: true })
    }
  }

  async function download(l: OnlineLanguage) {
    setGetting(l.code)
    try {
      const res = await api.download(l.code)
      if (!res.ok) setNote({ text: t('lang.bad'), bad: true })
      else {
        setList(await api.list())
        setNote({ text: t('lang.pick', { name: res.info.name }) })
      }
    } catch {
      setNote({ text: t('lang.offline'), bad: true })
    } finally {
      setGetting('')
    }
  }

  return (
    <>
      <label className="field" style={{ maxWidth: 360 }}>
        {t('lang.label')}
        <select className="select" value={current} onChange={(e) => void api.choose(e.target.value)}>
          <option value="">{t('lang.english')}</option>
          {list.map((l) => (
            <option key={l.code} value={l.code}>
              {t('lang.progress', { name: l.name, done: l.done, total: l.total })}
            </option>
          ))}
        </select>
      </label>
      <div className="hint">{list.length ? t('lang.hint') : t('lang.none')}</div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn" disabled={online === null} onClick={() => void look()}>
          {online === null ? t('lang.looking') : t('lang.more')}
        </button>
        <span className="hint" style={{ flex: '1 1 200px' }}>
          {t('lang.moreHint')}
        </span>
      </div>
      {online && !online.length ? <div className="note">{t('lang.noneOnline')}</div> : null}
      {online?.length ? (
        <div className="list" role="list">
          {online.map((l) => {
            const have = list.some((x) => x.code.toLowerCase() === l.code.toLowerCase())
            return (
              <div key={l.code} role="listitem" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ flex: 1 }}>{l.total ? t('lang.progress', { name: l.name, done: l.done, total: l.total }) : l.name}</span>
                <button className="btn" disabled={!!getting} onClick={() => void download(l)}>
                  {getting === l.code ? t('lang.getting') : have ? t('lang.have') + ' ↻' : t('lang.get')}
                </button>
              </div>
            )
          })}
        </div>
      ) : null}
      {pro ? (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={async () => (await api.saveBlank()) && setNote({ text: t('lang.savedBlank') })}>
              {t('lang.saveBlank')}
            </button>
            <button className="btn" onClick={() => void add()}>
              {t('lang.add')}
            </button>
          </div>
          <div className="hint">{t('lang.saveBlankHint')}</div>
        </>
      ) : null}
      {note ? (
        <div className={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </div>
      ) : null}
    </>
  )
}

/** The parts of Settings added in version 1.0. */
export function V1Settings() {
  return (
    <>
      <Need action="remote:setOn">
        <RemoteSettingsSection />
      </Need>
      <LookSection />
      <Need action="language:choose">
        <LanguageSection />
      </Need>
    </>
  )
}
