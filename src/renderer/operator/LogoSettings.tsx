import type { LogoSettings } from '../../shared/types'
import type { WordKey } from '../../shared/words'
import { useUi } from './ui'

const POSITIONS: [LogoSettings['position'], WordKey, string, string][] = [
  ['tl', 'logo.pos.tl', 'flex-start', 'flex-start'],
  ['tc', 'logo.pos.tc', 'center', 'flex-start'],
  ['tr', 'logo.pos.tr', 'flex-end', 'flex-start'],
  ['bl', 'logo.pos.bl', 'flex-start', 'flex-end'],
  ['bc', 'logo.pos.bc', 'center', 'flex-end'],
  ['br', 'logo.pos.br', 'flex-end', 'flex-end']
]
const SIZES: [LogoSettings['size'], WordKey][] = [
  ['s', 'logo.size.s'],
  ['m', 'logo.size.m'],
  ['l', 'logo.size.l']
]

/** The church logo part of Settings: add a logo and choose where it sits on slides. */
export function LogoSettingsSection() {
  const { t, logo, logoFrame } = useUi()
  const api = window.zamar.settings
  // The new settings come back to every window through settings.onLogo.
  const set = (patch: Partial<LogoSettings>) => void api.setLogo(patch)
  const check = (key: 'show' | 'onSongs' | 'onBible' | 'onPictures' | 'onVideos' | 'onClear', label: WordKey, bold = false) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: bold ? 600 : 400 }}>
      <input type="checkbox" checked={logo[key]} onChange={(e) => set({ [key]: e.target.checked })} /> {t(label)}
    </label>
  )

  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('logo.title')}</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div className="logothumb">{logoFrame ? <img src={logoFrame.url} alt="" /> : null}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: '1 1 220px' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className={`btn ${logoFrame ? '' : 'primary'}`} onClick={() => void api.pickLogo()}>
              {logoFrame ? t('logo.change') : t('logo.choose')}
            </button>
            {logoFrame ? (
              <button className="btn" onClick={() => void api.removeLogo()}>
                {t('logo.remove')}
              </button>
            ) : null}
          </div>
          <div className="hint">{t('logo.hint')}</div>
        </div>
      </div>
      {logoFrame ? (
        <>
          {check('show', 'logo.show', true)}
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', opacity: logo.show ? 1 : 0.5 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="hint">{t('logo.where')}</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 6 }}>
                {POSITIONS.map(([pos, label, justify, align]) => (
                  <button
                    key={pos}
                    className={`logopos ${logo.position === pos ? 'on' : ''}`}
                    style={{ justifyContent: justify, alignItems: align }}
                    aria-label={t(label)}
                    aria-pressed={logo.position === pos}
                    title={t(label)}
                    onClick={() => set({ position: pos })}
                  >
                    <span />
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="hint">{t('logo.size')}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {SIZES.map(([size, label]) => (
                  <button key={size} className={`btn ${logo.size === size ? 'on' : ''}`} aria-pressed={logo.size === size} onClick={() => set({ size })}>
                    {t(label)}
                  </button>
                ))}
              </div>
              <label className="field" style={{ marginTop: 4 }}>
                {t('logo.opacity', { n: logo.opacity })}
                <input type="range" min={20} max={100} step={10} value={logo.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} style={{ accentColor: 'var(--live)' }} />
              </label>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="hint">{t('logo.showOn')}</span>
              {check('onSongs', 'logo.onSongs')}
              {check('onBible', 'logo.onBible')}
              {check('onPictures', 'logo.onPictures')}
              {check('onVideos', 'logo.onVideos')}
              {check('onClear', 'logo.onClear')}
            </div>
          </div>
          <div className="hint" style={{ lineHeight: 1.5 }}>
            {t('logo.screenHint')}
          </div>
        </>
      ) : null}
    </>
  )
}
