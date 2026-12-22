import { useEffect, useState } from 'react'
import type { Theme } from '../../../shared/types'
import { MAX_LOOKS, type SavedLook } from '../../../shared/v1a'
import { useUi } from '../ui'
import { AccentSection } from '../next/edit/AccentSection'

/** The saved looks, kept fresh wherever they are shown. */
export function useLooks(): SavedLook[] {
  const [looks, setLooks] = useState<SavedLook[]>([])
  useEffect(() => {
    void window.zamar.v1a.looks.list().then(setLooks)
    return window.zamar.v1a.looks.onChange(setLooks)
  }, [])
  return looks
}

/** Is the current look the same as this saved one? Compared on what shows. */
export function sameLook(a: Theme, b: Theme): boolean {
  const keys: (keyof Theme)[] = ['fontFamily', 'maxFontSize', 'color', 'shadow', 'background', 'backgroundImage', 'backgroundVideo', 'backgroundDim', 'align', 'outline', 'outlineColor', 'logoWhite', 'accent']
  return keys.every((k) => (a[k] ?? null) === (b[k] ?? null))
}

const OUTLINES: [string, number][] = [
  ['look.outlineNone', 0],
  ['look.outlineThin', 2],
  ['look.outlineMedium', 4],
  ['look.outlineThick', 7]
]

interface Props {
  theme: Theme
  onSet(patch: Partial<Theme>): void
  onTheme(t: Theme): void
}

/** Settings: outline, white logo, and the saved looks. */
export function LooksSection({ theme, onSet, onTheme }: Props) {
  const { t, pro } = useUi()
  const looks = useLooks()
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const api = window.zamar.v1a.looks
  const outline = theme.outline ?? 0
  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="hint" style={{ width: 90 }}>
          {t('look.outline')}
        </span>
        <select className="select" value={OUTLINES.find(([, n]) => n === outline) ? outline : outline} onChange={(e) => onSet({ outline: Number(e.target.value) })}>
          {OUTLINES.map(([k, n]) => (
            <option key={n} value={n}>
              {t(k as 'look.outlineNone')}
            </option>
          ))}
          {!OUTLINES.some(([, n]) => n === outline) ? <option value={outline}>{outline}</option> : null}
        </select>
        {outline > 0 && pro ? (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {t('look.outlineColor')}
            <input type="color" value={theme.outlineColor || '#000000'} onChange={(e) => onSet({ outlineColor: e.target.value.toUpperCase() })} />
          </label>
        ) : null}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={!!theme.logoWhite} onChange={(e) => onSet({ logoWhite: e.target.checked })} /> {t('look.logoWhite')}
      </label>

      <AccentSection theme={theme} onSet={onSet} />

      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('looks.title')}</h2>
      <div className="hint">{t('looks.intro')}</div>
      {!looks.length ? <div className="hint">{t('looks.none')}</div> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {looks.map((l) => {
          const inUse = sameLook(l.theme, theme)
          return (
            <div key={l.id} className="svc" style={{ border: '1px solid var(--line)', alignItems: 'center' }}>
              <span
                aria-hidden="true"
                style={{
                  width: 34,
                  height: 20,
                  borderRadius: 4,
                  flex: 'none',
                  background: l.theme.backgroundImage ? `center / cover url("${window.zamar.settings.mediaUrl(l.theme.backgroundImage)}")` : l.theme.background,
                  color: l.theme.color,
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                Aa
              </span>
              {renaming?.id === l.id ? (
                <form
                  style={{ display: 'flex', gap: 6, flex: 1 }}
                  onSubmit={(e) => {
                    e.preventDefault()
                    void api.rename(l.id, renaming.name)
                    setRenaming(null)
                  }}
                >
                  <input className="input" autoFocus value={renaming.name} maxLength={60} onChange={(e) => setRenaming({ id: l.id, name: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)} />
                  <button className="btn primary" type="submit">
                    {t('text.save')}
                  </button>
                </form>
              ) : (
                <span className="ellipsis" style={{ flex: 1, fontWeight: 600 }}>
                  {l.name}
                  {inUse ? <span className="saved"> · {t('looks.inUse')}</span> : null}
                </span>
              )}
              {renaming?.id === l.id ? null : (
                <>
                  <button className="btn" disabled={inUse} onClick={async () => onTheme(await api.apply(l.id))}>
                    {t('looks.apply')}
                  </button>
                  {pro ? (
                    <button className="linkbtn" disabled={inUse} title={t('looks.update')} onClick={() => void api.overwrite(l.id)}>
                      {t('looks.update')}
                    </button>
                  ) : null}
                  <button className="linkbtn" onClick={() => setRenaming({ id: l.id, name: l.name })}>
                    {t('looks.rename')}
                  </button>
                  {confirm === l.id ? (
                    <button
                      className="btn danger"
                      onClick={() => {
                        setConfirm(null)
                        void api.remove(l.id)
                      }}
                    >
                      {t('looks.removeYes')}
                    </button>
                  ) : (
                    <button className="linkbtn" onClick={() => setConfirm(l.id)}>
                      {t('looks.remove')}
                    </button>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
      {looks.length < MAX_LOOKS ? (
        <form
          style={{ display: 'flex', gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault()
            void api.saveCurrent(name.trim() || t('looks.title'))
            setName('')
          }}
        >
          <input className="input" style={{ flex: 1 }} value={name} maxLength={60} placeholder={t('looks.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
          <button className="btn" type="submit">
            {t('looks.save')}
          </button>
        </form>
      ) : (
        <div className="hint">{t('looks.full')}</div>
      )}
    </>
  )
}
