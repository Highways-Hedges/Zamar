import { useEffect, useMemo, useRef, useState } from 'react'
import { HELP_TOPICS, searchHelp } from '../../shared/help'
import { useUi } from './ui'
import { openWhatsNew } from './next/guide/WhatsNew'

/** Searchable help, written in the same Simple or Pro words as the rest of the window. */
export function HelpDialog({ onClose, topic, onTour }: { onClose(): void; topic?: string; onTour?(): void }) {
  const { t, pro } = useUi()
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(topic ?? HELP_TOPICS[0].id)
  const box = useRef<HTMLInputElement>(null)
  const found = useMemo(() => searchHelp(HELP_TOPICS, t, q), [t, q])
  const page = found.find((x) => x.id === openId) ?? found[0] ?? null

  useEffect(() => {
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('help.title')}>
      <div className="modal help">
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('help.title')}</h1>
          <button className="btn primary" onClick={onClose}>
            {t('done')}
          </button>
        </div>
        <div className="helpbody">
          <div className="helplist">
            <input
              ref={box}
              className="input"
              type="search"
              aria-label={t('help.search')}
              placeholder={t('help.search')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="hint">{q.trim() ? (found.length ? '' : t('help.none')) : t('help.searchExample')}</div>
            {onTour ? (
              <button className="btn" onClick={onTour}>
                {t('sys.tour.again')}
              </button>
            ) : null}
            <button className="btn" title={t('guide.new.openHint')} onClick={openWhatsNew}>
              {t('guide.new.open')}
            </button>
            <div className="list" role="listbox" aria-label={t('help.all')}>
              {found.map((x) => (
                <button key={x.id} role="option" aria-selected={page?.id === x.id} className={`row ${page?.id === x.id ? 'selected' : ''}`} onClick={() => setOpenId(x.id)}>
                  {t(x.title)}
                </button>
              ))}
            </div>
          </div>
          <article className="helppage" aria-live="polite">
            {page ? (
              <>
                <h2>{t(page.title)}</h2>
                {page.proOnly && !pro ? <p className="note">{t('help.proNote')}</p> : null}
                {t(page.body)
                  .split('\n')
                  .map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                <p className="hint">{t('help.key')}</p>
              </>
            ) : null}
          </article>
        </div>
      </div>
    </div>
  )
}
