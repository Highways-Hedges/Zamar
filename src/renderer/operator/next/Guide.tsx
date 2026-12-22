// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// Operator-screen side. Only this piece edits this file; bigger parts go in a
// folder beside it named guide/. Talk to the main process with
// window.zamar.next.call('guide2:...').
import { useState, type ReactElement } from 'react'
import { PRO_CHAPTERS, type TourChapter } from '../../../shared/next/guide-tour'
import { Need } from '../later/roles'
import { Tour } from '../system/Tour'
import { useUi } from '../ui'
import { TranslationEditor } from './guide/TranslationEditor'
import { openWhatsNew, WhatsNewHost } from './guide/WhatsNew'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const
const line = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } as const

/** Shown in Settings, after the other sections. (The clicker test sits with the keyboard keys: system/KeysSection.tsx.) */
export function GuideSettings(): ReactElement | null {
  const { t, pro } = useUi()
  const [chapter, setChapter] = useState<TourChapter | null>(null)
  const [translating, setTranslating] = useState(false)
  return (
    <>
      <h2 style={h2} data-tour="guide">
        {t('guide.section')}
      </h2>
      <div style={line}>
        <button className="btn" onClick={openWhatsNew}>
          {t('guide.new.open')}
        </button>
        <span className="hint" style={{ flex: '1 1 200px' }}>
          {t('guide.new.openHint')}
        </span>
      </div>

      <div style={{ fontWeight: 600, fontSize: 13 }}>{t('guide.tour.title')}</div>
      {pro ? (
        <div style={line}>
          {PRO_CHAPTERS.map((c) => (
            <button key={c.id} className="btn" data-chapter={c.id} onClick={() => setChapter(c)}>
              {t(c.name)}
            </button>
          ))}
          <span className="hint" style={{ flex: '1 1 200px' }}>
            {t('guide.tour.hint')}
          </span>
        </div>
      ) : (
        <div className="hint">{t('guide.tour.proOnly')}</div>
      )}

      <Need action="guide2:lang:saveText">
        <div style={line}>
          <button className="btn" onClick={() => setTranslating(true)}>
            {t('guide.tr.open')}
          </button>
          <span className="hint" style={{ flex: '1 1 200px' }}>
            {t('guide.tr.hint')}
          </span>
        </div>
      </Need>

      {chapter ? <Tour steps={chapter.steps} onClose={() => setChapter(null)} /> : null}
      {translating ? <TranslationEditor onClose={() => setTranslating(false)} /> : null}
    </>
  )
}

/** Always present in the main window: for dialogs, notes and anything else not tied to one panel. */
export function GuideExtras(): ReactElement | null {
  return <WhatsNewHost />
}
