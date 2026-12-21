// Quick backgrounds from the free starter pack: click one to use it behind
// every song and verse. Shown in Simple and Pro.

import { useEffect, useState } from 'react'
import type { Theme } from '../../../shared/types'
import { mediaUrl } from '../../../shared/media'
import { STARTER_PACK } from '../../../shared/v2/starter'
import { useUi } from '../ui'

export function StarterSettings() {
  const { t } = useUi()
  const [files, setFiles] = useState<Record<string, string>>({})
  const [theme, setTheme] = useState<Theme | null>(null)
  useEffect(() => {
    window.zamar.v2.starter
      .files()
      .then(setFiles)
      .catch(() => undefined)
    void window.zamar.settings.theme().then(setTheme)
    return window.zamar.settings.onTheme(setTheme)
  }, [])
  const items = STARTER_PACK.filter((a) => files[a.file])
  if (!items.length) return null
  const inUse = (f: string) => (theme?.backgroundVideo ? theme.backgroundVideo === f : theme?.backgroundImage === f)

  async function use(file: string) {
    const m = await window.zamar.v2.starter.addOne(file)
    if (m) setTheme(await window.zamar.media.useAsBackground(m.id))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('starter.settingsTitle')}</h2>
      <div className="hint">{t('starter.settingsHint')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
        {items.map((a) => {
          const f = files[a.file]
          const on = inUse(f)
          return (
            <button key={a.file} className={`mediatile ${on ? 'selected' : ''}`} title={a.name} aria-label={a.name} aria-pressed={on} onClick={() => void use(a.file)}>
              <div className="mediathumb">
                {a.kind === 'image' ? <img src={mediaUrl(f)} alt="" loading="lazy" draggable={false} /> : <video src={`${mediaUrl(f)}#t=2`} preload="metadata" muted />}
                {a.kind === 'video' ? <span className="mediakind">▶</span> : null}
              </div>
              <span className="ellipsis" style={{ fontSize: 11 }}>
                {on ? t('starter.inUse') : a.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
