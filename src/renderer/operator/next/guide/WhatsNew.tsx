// "What's new": shown once when Zamar starts after an update, and again from Help.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { WhatsNewNote, WhatsNewState } from '../../../../shared/next/guide-whatsnew'
import { useUi } from '../../ui'
import './guide.css'

/** Help's "What's new" button asks for the page with this. */
export const WHATS_NEW_EVENT = 'zamar:whats-new'

export function openWhatsNew(): void {
  window.dispatchEvent(new Event(WHATS_NEW_EVENT))
}

/** Lives in the main window all the time; draws nothing until there is something to show. */
export function WhatsNewHost() {
  const [show, setShow] = useState<{ notes: WhatsNewNote[]; version: string; atStart: boolean } | null>(null)

  useEffect(() => {
    const get = () => window.zamar.next.call<WhatsNewState>('guide2:whatsNew:get')
    void get()
      .then((s) => s.pending.length && setShow({ notes: s.pending, version: s.version, atStart: true }))
      .catch(() => {})
    const onAsk = () => void get().then((s) => setShow({ notes: s.latest, version: s.version, atStart: false }))
    window.addEventListener(WHATS_NEW_EVENT, onAsk)
    return () => window.removeEventListener(WHATS_NEW_EVENT, onAsk)
  }, [])

  if (!show) return null
  return (
    <WhatsNewPage
      notes={show.notes}
      version={show.version}
      onClose={() => {
        if (show.atStart) void window.zamar.next.call('guide2:whatsNew:seen').catch(() => {})
        setShow(null)
      }}
    />
  )
}

function WhatsNewPage({ notes, version, onClose }: { notes: WhatsNewNote[]; version: string; onClose(): void }) {
  const { t } = useUi()
  const ok = useRef<HTMLButtonElement>(null)
  // A long list scrolls: start at the top, with Got it ready for Enter.
  useEffect(() => ok.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return
      // Help or Settings may be open underneath: this page closes first.
      e.preventDefault()
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return createPortal(
    <div className="overlay centered guide-over" role="dialog" aria-modal="true" aria-label={t('guide.new.title', { version })}>
      <div className="guide-new">
        <h1>{t('guide.new.title', { version })}</h1>
        <div className="hint">{t('guide.new.intro')}</div>
        {notes.map((n) => (
          <section key={n.version}>
            {notes.length > 1 ? <h2>{t('guide.new.inVersion', { version: n.version })}</h2> : null}
            <ul>
              {n.items.map((it) => (
                <li key={it.title}>
                  <strong>{t(it.title)}</strong>
                  <span>{t(it.body)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="foot">
          <span className="hint">{t('guide.new.again')}</span>
          <button className="btn primary" ref={ok} onClick={onClose}>
            {t('guide.new.ok')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
