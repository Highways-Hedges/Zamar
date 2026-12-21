// "Preacher's verses" at the top of the Bible tab: the sermon verse list the
// preacher sent from their phone (or the operator pasted), kept per service.
// Click a reference to preview it, "Go live" to show it at once in the Bible
// chosen below, or add them all to today's list.

import { useEffect, useState } from 'react'
import type { ItemRef, ServiceItem } from '../../../shared/types'
import type { PreacherVerse, VerseAddResult, VerseListState } from '../../../shared/v2/preacher'
import { useUi } from '../ui'
import './preacher.css'

type BibleRef = Extract<ItemRef, { kind: 'bible' }>

interface Props {
  bibleId: string
  /** A second Bible shown under the first ('' for none). */
  second: string
  bibleName: string
  /** Preview it in the middle, as any other Bible pick. */
  onPick(ref: BibleRef['ref'], label: string): void
  /** Today's list changed. */
  onListChanged?(items: ServiceItem[]): void
}

/** Show a verse on the big screen now, in the chosen Bible. */
export async function showVerseNow(ref: BibleRef['ref'], bibleId: string, second = ''): Promise<boolean> {
  const z = window.zamar
  const item = await z.items.build({ kind: 'bible', bibleId, ref, ...(second && second !== bibleId ? { parallelBibleId: second } : {}) })
  if (!item?.slides.length) return false
  await z.live.show(item, 0, null)
  return true
}

export function PreacherVerses({ bibleId, second, bibleName, onPick, onListChanged }: Props) {
  const { t } = useUi()
  const api = window.zamar.v2.preacher
  const [st, setSt] = useState<VerseListState | null>(null)
  const [phones, setPhones] = useState(0)
  const [on, setOn] = useState(false)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [result, setResult] = useState<VerseAddResult | null>(null)
  const [note, setNote] = useState('')

  useEffect(() => {
    void api.verses().then(setSt)
    void api.status().then((s) => {
      setOn(s.on)
      setPhones(s.phones)
    })
    const offs = [
      api.onVerses(setSt),
      api.onStatus((s) => {
        setOn(s.on)
        setPhones(s.phones)
      })
    ]
    return () => offs.forEach((o) => o())
  }, [api])

  if (!st) return null
  const verses = st.verses

  const add = async () => {
    if (!text.trim()) return
    const r = await api.addText(text)
    setResult(r)
    setText(r.notUnderstood.join('\n'))
    if (!r.notUnderstood.length) setOpen(false)
  }

  const show = async (v: PreacherVerse) => {
    if (!bibleId) return
    await showVerseNow(v.ref, bibleId, second)
    if (st.askedId === v.id) setSt(await api.dismissAsk())
  }

  const addAll = async () => {
    if (st.serviceId == null || !bibleId) return
    let items: ServiceItem[] | null = null
    for (const v of verses) {
      const ref: ItemRef = { kind: 'bible', bibleId, ref: v.ref, ...(second && second !== bibleId ? { parallelBibleId: second } : {}) }
      const item = await window.zamar.items.build(ref)
      if (item?.slides.length) items = await window.zamar.services.add(st.serviceId, ref, item.title)
    }
    if (items) {
      onListChanged?.(items)
      setNote(t('preacher.verses.addedAll'))
      setTimeout(() => setNote(''), 4000)
    }
  }

  const resultLine = result ? (
    <div className="hint" role="status">
      {result.added ? <span className="saved">{t('preacher.verses.added', { n: result.added })} </span> : null}
      {result.already ? <span>{t('preacher.verses.already', { n: result.already })} </span> : null}
      {result.notUnderstood.length ? <span style={{ color: 'var(--bad)' }}>{t('preacher.verses.notUnderstood', { list: result.notUnderstood.join(' · ') })}</span> : null}
    </div>
  ) : null

  const box = open ? (
    <>
      <textarea
        className="input"
        rows={3}
        autoFocus
        value={text}
        placeholder={t('preacher.verses.box')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void add()
          if (e.key === 'Escape') setOpen(false)
        }}
      />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button className="btn on pvbtn" onClick={() => void add()} disabled={!text.trim()}>
          {t('preacher.verses.add')}
        </button>
        <button className="btn pvbtn" onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
        <span className="hint">{t('preacher.verses.boxHint')}</span>
      </div>
    </>
  ) : null

  // Nothing on the list: one slim line, so the Bible search stays at the top.
  if (!verses.length) {
    return (
      <div className={`pv ${open ? '' : 'slim'}`}>
        <div className="pvhead">
          <span className="label">{t('preacher.verses.title')}</span>
          {on && phones ? <span className="pvdot" title={t('preacher.verses.connected')} /> : null}
          {!open ? (
            <button className="linkbtn" onClick={() => setOpen(true)}>
              {t('preacher.verses.paste')}
            </button>
          ) : null}
        </div>
        {box}
        {resultLine}
        {on && !open ? <span className="hint">{t('preacher.verses.empty')}</span> : null}
      </div>
    )
  }

  return (
    <section className="pv" aria-label={t('preacher.verses.title')}>
      <div className="pvhead">
        <span className="label">
          {t('preacher.verses.title')} ({verses.length})
        </span>
        {on && phones ? <span className="pvdot" title={t('preacher.verses.connected')} /> : null}
      </div>
      {note ? <div className="saved">{note}</div> : null}
      <div className="list" style={{ gap: 2 }}>
        {verses.map((v) => (
          <div key={v.id} className={`pvrow ${st.askedId === v.id ? 'asked' : ''}`}>
            <button className="row" title={t('preacher.verses.pickHint')} onClick={() => onPick(v.ref, v.label)}>
              <span>{v.label}</span>
              {v.from === 'operator' ? <span className="sub">{t('preacher.verses.fromYou')}</span> : null}
            </button>
            <button className="btn pvbtn" title={t('preacher.verses.showHint', { bible: bibleName })} onClick={() => void show(v)} disabled={!bibleId}>
              {t('preacher.verses.show')}
            </button>
            <button className="pvx" aria-label={`${t('preacher.verses.remove')} ${v.label}`} title={t('preacher.verses.remove')} onClick={() => void api.remove(v.id).then(setSt)}>
              ×
            </button>
            {st.askedId === v.id ? (
              <div className="pvasked">
                <span className="pvask">{t('preacher.verses.asks')}</span>
                <button className="linkbtn" onClick={() => void api.dismissAsk().then(setSt)}>
                  {t('preacher.verses.dismiss')}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="pvfoot">
        <button className="btn pvbtn" onClick={() => void addAll()} disabled={st.serviceId == null || !bibleId}>
          {t('preacher.verses.addAll')}
        </button>
        {!open ? (
          <button className="linkbtn" onClick={() => setOpen(true)}>
            {t('preacher.verses.paste')}
          </button>
        ) : null}
        <button
          className="linkbtn pvclear"
          onClick={() => {
            if (confirm(t('preacher.verses.clearAsk', { n: verses.length }))) void api.clear().then(setSt)
          }}
        >
          {t('preacher.verses.clear')}
        </button>
      </div>
      {box}
      {resultLine}
    </section>
  )
}
