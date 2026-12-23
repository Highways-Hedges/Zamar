// Settings, "Fonts for your language": every font shown writing the chosen
// alphabet, so a church can see which one suits its language before choosing
// it for the slides. Zamar's own fonts (Inter, Noto Nastaliq Urdu) come first.
import { useEffect, useMemo, useState } from 'react'
import type { Theme } from '../../../../shared/types'
import { DEFAULT_THEME } from '../../../../shared/types'
import { withScriptFonts } from '../../../../shared/scripts'
import { NASTALIQ_CLASS, SCRIPT_SAMPLES, pickerFonts, sameFont, scriptSample, usesNastaliq, type PickerFont } from '../../../../shared/next/stage-scripts'
import { useUi } from '../../ui'

type SystemFont = { family: string; scripts: string[] }

/** How many rows show before "Show all": a long list of look-alike fonts helps nobody. */
const FIRST_ROWS = 8

export function ScriptFontPicker() {
  const { t } = useUi()
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)
  const [script, setScript] = useState('urdu')
  const [own, setOwn] = useState('')
  const [only, setOnly] = useState(true)
  const [all, setAll] = useState(false)
  const [system, setSystem] = useState<SystemFont[] | null>(null)
  const [saved, setSaved] = useState('')

  useEffect(() => {
    void window.zamar.settings.theme().then(setTheme)
    void (window.zamar.next.call('stage2:fonts') as Promise<SystemFont[]>).then(setSystem, () => setSystem([]))
    return window.zamar.settings.onTheme(setTheme)
  }, [])

  const sample = scriptSample(script)
  const text = own.trim() || sample.sample
  const fonts = useMemo(() => pickerFonts(system ?? [], script, only), [system, script, only])
  const shown = all ? fonts : fonts.slice(0, FIRST_ROWS)
  const installedShown = fonts.some((f) => !f.builtIn)

  async function use(f: PickerFont) {
    setTheme(await window.zamar.settings.setTheme({ ...theme, fontFamily: f.css }))
    setSaved(f.name)
  }

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('scriptfont.title')}</h2>
      <div className="hint">{t('scriptfont.hint')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <label className="field">
          {t('scriptfont.script')}
          <select
            className="select"
            data-stage2="script"
            value={script}
            onChange={(e) => {
              setScript(e.target.value)
              setAll(false)
            }}
          >
            {SCRIPT_SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('scriptfont.own')}
          <input className="input" dir="auto" value={own} placeholder={t('scriptfont.ownHint')} onChange={(e) => setOwn(e.target.value)} />
        </label>
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
        <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> {t('scriptfont.only')}
      </label>
      <div data-stage2="fonts" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {shown.map((f) => {
          const inUse = sameFont(f.css, theme.fontFamily)
          const has = f.scripts.includes(script)
          const nastaliq = usesNastaliq(f.css)
          return (
            <div
              key={f.css}
              data-font={f.name}
              className="darkwell"
              style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, alignItems: 'center', padding: '10px 12px', borderRadius: 8, border: `1px solid ${inUse ? 'var(--live)' : '#2B3342'}`, background: '#0B1A2E' }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', fontSize: 12 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{f.name}</span>
                  <span style={{ color: 'var(--muted)' }}>{t(f.builtIn ? 'scriptfont.builtIn' : 'scriptfont.thisComputer')}</span>
                  {!has ? <span style={{ color: 'var(--chorus)' }}>{t('scriptfont.lacks')}</span> : null}
                </div>
                {/* Drawn exactly as a slide would draw it: the font, then Zamar's built-in fonts for what it lacks. */}
                <div className={nastaliq ? NASTALIQ_CLASS : undefined} style={{ fontFamily: withScriptFonts(f.css), fontSize: 26, fontWeight: 600, color: '#fff', marginTop: nastaliq ? 18 : 4, overflowWrap: 'break-word' }}>
                  <div dir="auto" style={{ lineHeight: 1.4 }}>
                    {text}
                  </div>
                </div>
              </div>
              {inUse ? (
                <span style={{ color: 'var(--live-text)', fontWeight: 700, fontSize: 13 }}>{t('scriptfont.inUse')}</span>
              ) : (
                <button className="btn" onClick={() => void use(f)}>
                  {t('scriptfont.use')}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {system === null ? <div className="hint">{t('scriptfont.reading')}</div> : null}
      {system !== null && only && !installedShown && script !== 'latin' ? <div className="hint">{t('scriptfont.none')}</div> : null}
      {fonts.length > shown.length ? (
        <button className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(true)}>
          {t('scriptfont.more', { n: String(fonts.length) })}
        </button>
      ) : null}
      {saved ? (
        <div className="hint" role="status" style={{ color: 'var(--ok)' }}>
          {t('scriptfont.saved', { name: saved })}
        </div>
      ) : null}
      {script === 'urdu' ? <div className="hint">{t('scriptfont.nastaliqNote')}</div> : null}
    </>
  )
}
