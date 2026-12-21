// Bible verses found by listening to the preacher: the operator window's parts.
// A Listen button in the top bar (with a sound meter, so the volunteer can see the
// microphone works), the suggestion cards in the left column, and its part of Settings.

import { useEffect, useState } from 'react'
import type { ItemRef } from '../../../../shared/types'
import type { WordKey } from '../../../../shared/words'
import { MODELS, LANGUAGES, packMb, type ListenModelId, type ListenStatus } from '../../../../shared/later/listen'
import type { Sensitivity } from '../../../../shared/later/listen-spot'
import type { Suggestion } from '../../../../shared/later/listen-list'
import { useUi } from '../../ui'
import { listenApi } from './client'
import { clearCards, dismiss, markUsed, toggle, useListen, watchStatus, type ListenState } from './engine'
import './listen.css'

function MicIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  )
}

/** A small bar that moves with the sound, so the volunteer can see the microphone works. */
function Meter({ level }: { level: number }) {
  const { t } = useUi()
  return (
    <div className="listen-meter" role="meter" aria-label={t('listen.level')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
      <div style={{ width: `${Math.round(level * 100)}%` }} />
    </div>
  )
}

const isOn = (s: ListenState) => s.phase === 'listening' || s.phase === 'loading' || s.phase === 'needPack'

/** Its button(s) in the top bar. */
export function ListenToolbar() {
  const { t, pro } = useUi()
  const s = useListen()
  useEffect(watchStatus, [])
  // Waiting for the pack is not listening yet: the button says so, and pressing it closes the cards.
  const on = s.phase === 'listening' || s.phase === 'loading'
  return (
    <div className="topbtn listen-top">
      <button
        className={`btn listen-btn ${on ? 'listening' : ''}`}
        aria-pressed={on}
        title={on ? t('listen.stop') : t('listen.buttonHint')}
        onClick={() => void toggle()}
      >
        <MicIcon />
        {on ? t('listen.buttonOn') : t('listen.button')}
      </button>
      {s.phase === 'listening' ? <Meter level={s.level} /> : pro ? null : <span className="hint">{t('listen.buttonHint')}</span>}
    </div>
  )
}

/** The download button, or how far it has got. */
function PackDownload({ status }: { status: ListenStatus }) {
  const { t, pro } = useUi()
  const d = status.download
  const model = status.settings.model
  if (d && !d.finished && !d.error) {
    const pct = d.total ? Math.floor((d.done / d.total) * 100) : 0
    return (
      <div className="listen-download">
        <div>{t('listen.downloading', { pct })}</div>
        <div className="listen-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div style={{ width: `${pct}%` }} />
        </div>
        <div>
          <button className="btn" onClick={() => void listenApi.cancelDownload()}>
            {t('listen.cancel')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="listen-download">
      {d?.error ? (
        <div className="note bad" role="alert">
          {t('listen.packFailed', { error: d.error })}
        </div>
      ) : null}
      <div>
        <button className="btn primary" onClick={() => void listenApi.download(model)}>
          {t('listen.getPack', { size: packMb(model) })}
        </button>
      </div>
      {pro ? <div className="hint">{t(`listen.pro.model.${model}` as WordKey, { size: packMb(model) })}</div> : null}
    </div>
  )
}

function Card({ c, onShow, onAdd }: { c: Suggestion; onShow(): void; onAdd(): void }) {
  const { t, pro } = useUi()
  const [added, setAdded] = useState(false)
  const label = c.how === 'quote' ? t('listen.soundsLike', { ref: c.label }) : c.how === 'relative' ? t('listen.follows', { ref: c.label }) : c.label
  return (
    <div className={`listen-card ${c.how} ${c.used ? 'used' : ''}`}>
      <div className="listen-card-top">
        <span className="listen-ref">{label}</span>
        <button className="listen-x" title={t('listen.dismiss')} aria-label={t('listen.dismiss')} onClick={() => dismiss(c.id)}>
          ×
        </button>
      </div>
      <div className="listen-preview">{c.preview}</div>
      {pro && c.heard ? <div className="listen-heard">{t('listen.heard', { words: c.heard })}</div> : null}
      <div className="listen-actions">
        <button
          className="btn blue"
          onClick={() => {
            markUsed(c.id)
            onShow()
          }}
        >
          {t('listen.show')}
        </button>
        <button
          className="btn"
          disabled={added}
          onClick={() => {
            markUsed(c.id)
            setAdded(true)
            onAdd()
          }}
        >
          {added ? t('listen.added') : t('listen.add')}
        </button>
      </div>
    </div>
  )
}

/** The cards: verses heard, newest first. Shown while listening, or while cards remain. */
export function ListenCards({ onShow, onAdd }: { onShow(ref: ItemRef): void; onAdd(ref: ItemRef): void }) {
  const { t, pro } = useUi()
  const s = useListen()
  if (!isOn(s) && s.phase !== 'error' && !s.cards.length) return null
  const itemRef = (c: Suggestion): ItemRef => {
    // The second Bible chosen in the Bible tab (Pro) comes along, as when picked there.
    const second = pro ? (localStorage.getItem('zamar.bible2') ?? '') : ''
    return { kind: 'bible', bibleId: c.bibleId, ref: c.ref, ...(second && second !== c.bibleId ? { parallelBibleId: second } : {}) }
  }
  return (
    <section className="listen-cards" aria-label={t('listen.title')}>
      <div className="listen-head">
        <span className="label">{t('listen.title')}</span>
        {s.cards.length ? (
          <button className="linkbtn" onClick={clearCards}>
            {t('listen.clearAll')}
          </button>
        ) : null}
      </div>
      {s.phase === 'needPack' && s.status ? (
        <>
          <div className="hint">{t('listen.needPack')}</div>
          <PackDownload status={s.status} />
        </>
      ) : null}
      {s.phase === 'loading' ? <div className="hint">{t('listen.loading')}</div> : null}
      {s.phase === 'error' ? (
        <div className="note bad" role="alert">
          {s.problem === 'micDenied' ? t('listen.micDenied') : s.problem === 'noMic' ? t('listen.noMic') : t('listen.failed', { error: s.detail })}
        </div>
      ) : null}
      {s.phase === 'listening' && s.behind ? <div className="note">{t('listen.behind')}</div> : null}
      {s.phase === 'listening' && s.quiet ? <div className="note">{t('listen.quiet')}</div> : null}
      {s.phase === 'listening' && !s.cards.length ? <div className="hint">{t('listen.empty')}</div> : null}
      <div className="listen-list">
        {s.cards.map((c) => (
          <Card key={c.id} c={c} onShow={() => onShow(itemRef(c))} onAdd={() => onAdd(itemRef(c))} />
        ))}
      </div>
      {pro && s.phase === 'listening' && s.status?.settings.showTranscript ? (
        <div className="listen-transcript">
          <span className="label">{t('listen.pro.transcript')}</span> {s.transcript || '…'}
        </div>
      ) : null}
    </section>
  )
}

/** Its part of the Settings window. */
export function ListenSettings() {
  const { t, pro } = useUi()
  const s = useListen()
  useEffect(watchStatus, [])
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const findMics = () =>
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((all) => setMics(all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications')))
      .catch(() => setMics([]))
  useEffect(() => {
    if (pro) findMics()
  }, [pro])

  const st = s.status
  if (!st) return null
  const set = st.settings
  const ready = st.installed.includes(set.model)
  const save = (patch: Partial<typeof set>) => void listenApi.saveSettings(patch).catch(() => {})
  const downloading = !!st.download && !st.download.finished && !st.download.error

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('listen.settings.title')}</h2>
      <div className="hint">{t('listen.settings.intro')}</div>
      <div className="hint">{t('listen.privacy')}</div>
      {ready && !downloading ? <div className="note">{t('listen.packReady')}</div> : <PackDownload status={st} />}
      {pro ? (
        <div className="listen-settings">
          <label className="field">
            {t('listen.pro.mic')}
            <span style={{ display: 'flex', gap: 8 }}>
              <select className="select" style={{ flex: 1, minWidth: 0 }} value={set.deviceId} onChange={(e) => save({ deviceId: e.target.value })}>
                <option value="">{t('listen.pro.micDefault')}</option>
                {mics.map((m, i) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || `${t('listen.pro.mic')} ${i + 1}`}
                  </option>
                ))}
                {set.deviceId && !mics.some((m) => m.deviceId === set.deviceId) ? <option value={set.deviceId}>…</option> : null}
              </select>
              <button className="btn" onClick={findMics}>
                {t('listen.pro.micRefresh')}
              </button>
            </span>
          </label>
          <label className="field">
            {t('listen.pro.model')}
            <select className="select" value={set.model} disabled={downloading} onChange={(e) => save({ model: e.target.value as ListenModelId })}>
              {(Object.keys(MODELS) as ListenModelId[]).map((id) => (
                <option key={id} value={id}>
                  {t(`listen.pro.model.${id}` as WordKey, { size: packMb(id) })}
                  {st.installed.includes(id) ? ` · ${t('listen.pro.installed')}` : ''}
                </option>
              ))}
            </select>
          </label>
          {st.installed.includes(set.model) && !downloading ? (
            <div>
              <button className="btn danger" onClick={() => void listenApi.removePack(set.model)}>
                {t('listen.pro.remove')}
              </button>
            </div>
          ) : null}
          {!MODELS[set.model].english ? (
            <label className="field">
              {t('listen.pro.language')}
              <select className="select" value={set.language} onChange={(e) => save({ language: e.target.value })}>
                {LANGUAGES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
              <span className="hint">{t('listen.pro.languageHint')}</span>
            </label>
          ) : null}
          <label className="field">
            {t('listen.pro.sensitivity')}
            <select className="select" value={set.sensitivity} onChange={(e) => save({ sensitivity: e.target.value as Sensitivity })}>
              {(['careful', 'normal', 'eager'] as Sensitivity[]).map((k) => (
                <option key={k} value={k}>
                  {t(`listen.pro.sensitivity.${k}` as WordKey)}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="checkbox" checked={set.showTranscript} onChange={(e) => save({ showTranscript: e.target.checked })} /> {t('listen.pro.showTranscript')}
          </label>
        </div>
      ) : null}
    </>
  )
}
