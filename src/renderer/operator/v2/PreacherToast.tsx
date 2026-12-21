// The small note in the main window when the preacher sends verses or asks for one.
// It never changes the big screen by itself: the operator decides.

import { useEffect, useState } from 'react'
import type { PreacherEvent } from '../../../shared/v2/preacher'
import { useUi } from '../ui'
import { showVerseNow } from './PreacherVerses'
import './preacher.css'

export function PreacherToast({ onOpen }: { onOpen(): void }) {
  const { t, pro } = useUi()
  const [ev, setEv] = useState<PreacherEvent | null>(null)

  useEffect(() => window.zamar.v2.preacher.onEvent(setEv), [])

  // The request was dealt with in the Bible tab (shown, removed or "Not now"): the note goes too.
  useEffect(() => {
    if (ev?.kind !== 'ask') return
    return window.zamar.v2.preacher.onVerses((st) => {
      if (st.askedId !== ev.id) setEv(null)
    })
  }, [ev])

  useEffect(() => {
    if (!ev) return
    // A request stays longer than "verses arrived".
    const timer = setTimeout(() => setEv(null), ev.kind === 'ask' ? 30_000 : 10_000)
    return () => clearTimeout(timer)
  }, [ev])

  if (!ev) return null

  const showAsked = async () => {
    if (ev.kind !== 'ask') return
    const api = window.zamar.v2.preacher
    const st = await api.verses()
    const v = st.verses.find((x) => x.id === ev.id)
    const bibles = await window.zamar.bibles.list()
    const chosen = localStorage.getItem('zamar.bible') ?? ''
    const bibleId = bibles.find((b) => b.id === chosen)?.id ?? bibles[0]?.id
    const second = pro ? (localStorage.getItem('zamar.bible2') ?? '') : ''
    if (v && bibleId) {
      await showVerseNow(v.ref, bibleId, bibles.some((b) => b.id === second) ? second : '')
      await api.dismissAsk()
    }
    setEv(null)
  }

  return (
    <div className="pvtoast" role="alert">
      <span className="msg">
        {ev.kind === 'sent'
          ? t('preacher.toast.sent', { n: ev.n }) + (ev.notUnderstood ? ' ' + t('preacher.toast.sentBad', { n: ev.notUnderstood }) : '')
          : t('preacher.toast.ask', { label: ev.label })}
      </span>
      {ev.kind === 'ask' ? (
        <button className="btn on pvbtn" onClick={() => void showAsked()}>
          {t('preacher.toast.show')}
        </button>
      ) : null}
      <button
        className="btn pvbtn"
        onClick={() => {
          onOpen()
          setEv(null)
        }}
      >
        {t('preacher.toast.open')}
      </button>
      <button className="pvx" aria-label={t('preacher.toast.close')} title={t('preacher.toast.close')} onClick={() => setEv(null)}>
        ×
      </button>
    </div>
  )
}
