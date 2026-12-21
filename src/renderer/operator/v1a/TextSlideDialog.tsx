import { useState } from 'react'
import type { Theme } from '../../../shared/types'
import { MAX_TEXT_LENGTH, MAX_TEXT_SLIDES, type TextItemRef } from '../../../shared/v1a'
import { SlideView } from '../../common/SlideView'
import { Modal } from '../safety/Modal'
import { useUi } from '../ui'

interface Props {
  /** The item being changed, or null for a new one. */
  initial: TextItemRef | null
  theme: Theme
  stage: { width: number; height: number }
  onClose(): void
  /** show = also put it on the big screen now. */
  onSave(ref: TextItemRef, show: boolean): void
}

/** Type an announcement, a welcome or any words: one box per slide. */
export function TextSlideDialog({ initial, theme, stage, onClose, onSave }: Props) {
  const { t, logoFrame } = useUi()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [slides, setSlides] = useState<string[]>(initial?.slides.length ? initial.slides : [''])
  const [current, setCurrent] = useState(0)
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  const change = (i: number, text: string) => setSlides((s) => s.map((x, j) => (j === i ? text : x)))
  const ref: TextItemRef = { kind: 'text', title: title.trim(), slides }
  const editing = !!initial
  return (
    <Modal
      title={editing ? t('text.editTitle') : t('text.newTitle')}
      width={900}
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={() => onSave(ref, true)}>
            {editing ? t('text.saveAndShow') : t('text.addAndShow')}
          </button>
          <button className="btn primary" onClick={() => onSave(ref, false)}>
            {editing ? t('text.save') : t('text.addToList')}
          </button>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflow: 'auto', paddingRight: 4 }}>
          <label className="field">
            {t('text.name')}
            <input className="input" value={title} maxLength={120} placeholder={t('text.namePlaceholder')} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {slides.map((s, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="hint" style={{ flex: 1 }}>
                  {t('text.slide', { n: i + 1 })}
                </span>
                {slides.length > 1 ? (
                  <button
                    className="iconbtn"
                    aria-label={t('text.removeSlide', { n: i + 1 })}
                    onClick={() => {
                      setSlides((all) => all.filter((_, j) => j !== i))
                      setCurrent((c) => Math.max(0, Math.min(c, slides.length - 2)))
                    }}
                  >
                    ✕
                  </button>
                ) : null}
              </div>
              <textarea
                className="input"
                rows={4}
                autoFocus={i === 0}
                maxLength={MAX_TEXT_LENGTH}
                value={s}
                placeholder={t('text.placeholder')}
                onFocus={() => setCurrent(i)}
                onChange={(e) => change(i, e.target.value)}
                onKeyDown={(e) => {
                  // Ctrl+Enter = save, like the other editors.
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    onSave(ref, false)
                  }
                }}
              />
            </div>
          ))}
          {slides.length < MAX_TEXT_SLIDES ? (
            <button
              className="dashed"
              onClick={() => {
                setSlides((all) => [...all, ''])
                setCurrent(slides.length)
              }}
            >
              {t('text.addSlide')}
            </button>
          ) : null}
          <div className="hint">{t('text.tip')}</div>
        </div>
        <div style={{ borderRadius: 6, overflow: 'hidden', lineHeight: 0, position: 'sticky', top: 0 }}>
          <SlideView slide={{ kind: 'song', text: slides[current] ?? '' }} theme={theme} backgroundUrl={bg} logo={logoFrame} stage={stage} fit />
        </div>
      </div>
    </Modal>
  )
}
