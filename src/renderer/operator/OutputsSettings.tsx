import { useEffect, useState } from 'react'
import type { DisplayStatus, StageSettings, StreamBackground, StreamSettings, StreamStatus, Theme } from '../../shared/types'
import { DEFAULT_STAGE } from '../../shared/types'
import type { WordKey } from '../../shared/words'
import { useUi } from './ui'
import { useContrast } from './useExtras'

const accent = { accentColor: 'var(--live)' }
const check = { display: 'flex', alignItems: 'center', gap: 10 } as const

/** Keeping words readable: the safe bottom margin and the contrast guard. */
export function ReadabilitySection({ theme, set }: { theme: Theme; set(patch: Partial<Theme>): void }) {
  const { t, pro } = useUi()
  const c = useContrast()
  const safe = theme.safeBottom ?? 0
  const ratio = c.ratio == null ? '' : c.ratio.toFixed(1)
  const note =
    c.state === 'ok' ? t('read.ok', { n: ratio }) : c.state === 'fixed' ? t('read.fixed', { n: ratio, dim: c.guardDim }) : c.state === 'poor' ? t('read.poor', { n: ratio }) : t('read.unknown')
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('read.title')}</h2>
      <div className="hint" role="status" style={{ color: c.state === 'poor' ? 'var(--bad)' : c.state === 'fixed' ? 'var(--chorus)' : c.state === 'ok' ? 'var(--ok)' : undefined }}>
        {note}
      </div>
      {pro ? (
        <>
          <label style={check}>
            <input type="checkbox" checked={theme.contrastGuard !== false} onChange={(e) => set({ contrastGuard: e.target.checked })} /> {t('read.guard')}
          </label>
          <label className="field" style={{ maxWidth: 360 }}>
            {t('read.safe', { n: safe })}
            <input type="range" min={0} max={25} step={1} value={safe} onChange={(e) => set({ safeBottom: Number(e.target.value) })} style={accent} />
          </label>
        </>
      ) : (
        <label style={check}>
          <input type="checkbox" checked={safe > 0} onChange={(e) => set({ safeBottom: e.target.checked ? 12 : 0 })} /> {t('read.safeSimple')}
        </label>
      )}
      <div className="hint">{t('read.safeHint')}</div>
    </>
  )
}

/** The singers' screen and the livestream caption. Pro only. */
export function OutputsSettingsSection({ display }: { display: DisplayStatus | null }) {
  const { t } = useUi()
  const [stage, setStage] = useState<StageSettings>(DEFAULT_STAGE)
  const [status, setStatus] = useState<StreamStatus | null>(null)
  const [copied, setCopied] = useState('')
  const [port, setPort] = useState('')
  useEffect(() => {
    void window.zamar.outputs.stage().then(setStage)
    void window.zamar.outputs.stream().then((s) => {
      setStatus(s)
      setPort(String(s.settings.port))
    })
    return window.zamar.outputs.onStream(setStatus)
  }, [])
  const saveStage = async (patch: Partial<StageSettings>) => setStage(await window.zamar.outputs.setStage(patch))
  const saveStream = async (patch: Partial<StreamSettings>) => setStatus(await window.zamar.outputs.setStream(patch))
  const copy = async (lan: boolean) => {
    await window.zamar.outputs.copyStreamLink(lan)
    setCopied(lan ? 'lan' : 'local')
    setTimeout(() => setCopied(''), 2500)
  }

  const displays = display?.displays ?? []
  const projectorId = display?.activeId ?? null
  // The singers' screen needs a screen that is neither this computer's nor the big screen.
  const free = displays.filter((d) => !d.primary && d.id !== projectorId)
  const screenName = (id: number) => {
    const i = displays.findIndex((d) => d.id === id)
    return i < 0 ? '' : `${t('settings.screenN', { n: i + 1 })} · ${displays[i].label}`
  }
  const st = status?.settings
  const colours: [StreamBackground, WordKey][] = [
    ['transparent', 'stream.transparent'],
    ['green', 'stream.green'],
    ['blue', 'stream.blue'],
    ['black', 'stream.black']
  ]

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }} data-tour="stage">{t('stageout.title')}</h2>
      <div className="hint">{t('stageout.hint')}</div>
      <label style={check} data-tour="stage-on">
        <input type="checkbox" checked={stage.on} onChange={(e) => void saveStage({ on: e.target.checked })} /> {t('stageout.on')}
      </label>
      {stage.on ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, alignItems: 'end' }} data-tour="stage-screen">
            <label className="field">
              {t('stageout.which')}
              <select className="select" value={stage.displayId ?? ''} onChange={(e) => void saveStage({ displayId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">{t('stageout.pick')}</option>
                {displays
                  .filter((d) => !d.primary)
                  .map((d) => (
                    <option key={d.id} value={d.id} disabled={d.id === projectorId}>
                      {d.id === projectorId ? t('stageout.inUse', { name: screenName(d.id) }) : screenName(d.id)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              {t('stageout.size', { n: stage.textSize })}
              <input type="range" min={80} max={160} step={5} value={stage.textSize} onChange={(e) => void saveStage({ textSize: Number(e.target.value) })} style={accent} />
            </label>
          </div>
          {!free.length ? (
            <div className="hint" style={{ color: 'var(--chorus)' }}>
              {t('stageout.needThird')}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }} data-tour="stage-extras">
            <label style={check}>
              <input type="checkbox" checked={stage.showNext} onChange={(e) => void saveStage({ showNext: e.target.checked })} /> {t('stageout.next')}
            </label>
            <label style={check}>
              <input type="checkbox" checked={stage.showClock} onChange={(e) => void saveStage({ showClock: e.target.checked })} /> {t('stageout.clock')}
            </label>
            <label style={check}>
              <input type="checkbox" checked={stage.showChords !== false} onChange={(e) => void saveStage({ showChords: e.target.checked })} /> {t('stage2.chords')}
            </label>
          </div>
          {stage.showChords !== false ? (
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }} data-testid="stage-chord-options">
              <label style={check}>
                {t('more.stage.style')}
                <select className="select" value={stage.chordStyle === 'numbers' ? 'numbers' : 'letters'} onChange={(e) => void saveStage({ chordStyle: e.target.value === 'numbers' ? 'numbers' : 'letters' })}>
                  <option value="letters">{t('more.stage.letters')}</option>
                  <option value="numbers">{t('more.stage.numbers')}</option>
                </select>
              </label>
              {stage.chordStyle !== 'numbers' ? (
                <label style={check}>
                  <input type="checkbox" checked={!!stage.capoShapes} onChange={(e) => void saveStage({ capoShapes: e.target.checked })} /> {t('more.stage.capoShapes')}
                </label>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      <h2 style={{ margin: '12px 0 0', fontSize: 15 }} data-tour="stream">{t('stream.title')}</h2>
      <div className="hint">{t('stream.hint')}</div>
      {st && status ? (
        <>
          <label style={check} data-tour="stream-on">
            <input type="checkbox" checked={st.on} onChange={(e) => void saveStream({ on: e.target.checked })} /> {t('stream.on')}
          </label>
          {st.on ? (
            <>
              {status.running ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }} data-tour="stream-link">
                  <span className="saved">● {t('stream.running')}</span>
                  <input className="input" readOnly value={status.url} aria-label={t('stream.linkHint')} style={{ flex: '1 1 240px' }} onFocus={(e) => e.target.select()} />
                  <button className="btn" onClick={() => void copy(false)}>
                    {copied === 'local' ? t('stream.copied') : t('stream.copy')}
                  </button>
                </div>
              ) : (
                <div className="hint" role="alert" style={{ color: 'var(--bad)' }}>
                  {status.error === 'in-use' ? t('stream.portInUse', { port: st.port }) : t('stream.failed')}
                </div>
              )}
              <div className="hint">{t('stream.linkHint')}</div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
                <label className="field" style={{ width: 120 }}>
                  {t('stream.port')}
                  <input
                    className="input"
                    inputMode="numeric"
                    value={port}
                    onChange={(e) => setPort(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    onBlur={() => {
                      const n = Number(port)
                      if (n >= 1024 && n <= 65535 && n !== st.port) void saveStream({ port: n })
                      else setPort(String(st.port))
                    }}
                  />
                </label>
                <label style={{ ...check, paddingBottom: 9 }}>
                  <input type="checkbox" checked={st.lan} onChange={(e) => void saveStream({ lan: e.target.checked })} /> {t('stream.lan')}
                </label>
              </div>
              {st.lan ? (
                <div className="hint">
                  {t('stream.lanHint', { url: status.lanUrl || '?' })}{' '}
                  {status.lanUrl ? (
                    <button className="linkbtn" onClick={() => void copy(true)}>
                      {copied === 'lan' ? t('stream.copied') : t('stream.copy')}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
          <label style={check} data-tour="stream-window">
            <input type="checkbox" checked={st.window} onChange={(e) => void saveStream({ window: e.target.checked })} /> {t('stream.window')}
          </label>
          {st.window ? (
            <>
              <div className="hint">{t('stream.windowHint')}</div>
              <label className="field" style={{ maxWidth: 360 }}>
                {t('stream.windowScreen')}
                <select className="select" value={st.displayId ?? ''} onChange={(e) => void saveStream({ displayId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">{t('stream.plainWindow')}</option>
                  {displays
                    .filter((d) => !d.primary && d.id !== projectorId && d.id !== (stage.on ? stage.displayId : null))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {screenName(d.id)}
                      </option>
                    ))}
                </select>
              </label>
            </>
          ) : null}
          {st.on || st.window ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }} data-tour="stream-look">
                <label className="field">
                  {t('stream.layout')}
                  <select className="select" value={st.layout} onChange={(e) => void saveStream({ layout: e.target.value as StreamSettings['layout'] })}>
                    <option value="lower">{t('stream.lower')}</option>
                    <option value="full">{t('stream.full')}</option>
                  </select>
                </label>
                <label className="field">
                  {t('stream.behind')}
                  <select className="select" value={st.background} onChange={(e) => void saveStream({ background: e.target.value as StreamBackground })}>
                    {colours.map(([v, k]) => (
                      <option key={v} value={v}>
                        {t(k)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                <label style={check}>
                  <input type="checkbox" checked={st.band} onChange={(e) => void saveStream({ band: e.target.checked })} /> {t('stream.band')}
                </label>
                <label style={check}>
                  <input type="checkbox" checked={st.logo} onChange={(e) => void saveStream({ logo: e.target.checked })} /> {t('stream.logo')}
                </label>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </>
  )
}
