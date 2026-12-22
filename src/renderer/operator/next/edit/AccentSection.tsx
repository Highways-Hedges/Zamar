// The look's accent colour, in Settings beside the other parts of the look (rules: src/shared/next/edit-fx.ts).
import { useEffect, useState } from 'react'
import type { Theme } from '../../../../shared/types'
import { EFFECT_ACCENT, withAlpha } from '../../../../shared/transitions/effects3'
import { accentOf } from '../../../../shared/next/edit-fx'
import { useUi } from '../../ui'

interface Props {
  theme: Theme
  onSet(patch: Partial<Theme>): void
}

/** Shown with the rest of the look (v1a/LooksSection.tsx), above the saved looks. */
export function AccentSection({ theme, onSet }: Props) {
  const { t } = useUi()
  // The colour just picked shows at once; saving it takes a moment longer.
  const [picked, setPicked] = useState<string | undefined>(accentOf(theme))
  useEffect(() => setPicked(accentOf(theme)), [theme.accent])
  const own = picked
  const accent = own ?? EFFECT_ACCENT
  const set = (value: string | undefined) => {
    setPicked(value)
    onSet({ accent: value })
  }
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('edit.accent.title')}</h2>
      <div className="hint">{t('edit.accent.hint')}</div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="color"
          data-edit="accent"
          aria-label={t('edit.accent.pick')}
          value={accent.length === 4 ? accent.replace(/[0-9A-F]/gi, (c) => c + c) : accent}
          onChange={(e) => set(e.target.value.toUpperCase())}
          style={{ width: 52, height: 34, padding: 0, border: 'none', background: 'none' }}
        />
        <span style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 13 }}>{accent}</span>
        {own && own !== EFFECT_ACCENT ? (
          <button className="linkbtn" onClick={() => set(undefined)}>
            {t('edit.accent.gold')}
          </button>
        ) : (
          <span className="hint">{t('edit.accent.isGold')}</span>
        )}
      </div>
      <div className="hint">{t('edit.accent.sample')}</div>
      <div
        aria-hidden="true"
        style={{
          borderRadius: 8,
          padding: '16px 12px',
          textAlign: 'center',
          background: theme.backgroundImage ? `center / cover url("${window.zamar.settings.mediaUrl(theme.backgroundImage)}")` : theme.background,
          fontFamily: theme.fontFamily,
          fontWeight: 700,
          fontSize: 19,
          color: theme.color
        }}
      >
        <span style={{ background: withAlpha(accent, 0.55), borderRadius: 4, padding: '2px 8px' }}>{t('edit.accent.sampleText')}</span>
      </div>
    </>
  )
}
