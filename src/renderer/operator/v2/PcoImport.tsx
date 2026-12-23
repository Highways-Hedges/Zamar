// Bring in → From Planning Center: pick the service type and plan, see what
// will happen to each item, then make (or update) the list.

import { useEffect, useState } from 'react'
import type { WordKey } from '../../../shared/words'
import type { PcoPlan, PcoPreview, PcoPreviewItem, PcoResult, PcoServiceType, PcoStatus } from '../../../shared/v2/pco'
import { useUi } from '../ui'
import { pcoErrorWord } from './PcoSettings'

interface Props {
  /** The list was made: show it. */
  onDone(result: PcoResult): void
  onShowList(serviceId: number): void
}

const SKIP_WORD: Record<string, WordKey> = {
  header: 'pco.skipHeader',
  media: 'pco.skipMedia',
  item: 'pco.skipItem',
  nobible: 'pco.skipNobible',
  empty: 'pco.skipEmpty'
}

export function PcoImport({ onDone, onShowList }: Props) {
  const { t, pro } = useUi()
  const api = window.zamar.v2.pco
  const [status, setStatus] = useState<PcoStatus | null>(null)
  const [types, setTypes] = useState<PcoServiceType[]>([])
  const [typeId, setTypeId] = useState('')
  const [plans, setPlans] = useState<PcoPlan[] | null>(null)
  const [planId, setPlanId] = useState('')
  const [preview, setPreview] = useState<PcoPreview | null>(null)
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<WordKey | null>(null)
  const [done, setDone] = useState<PcoResult | null>(null)

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true)
    setError(null)
    try {
      return await fn()
    } catch (e) {
      setError(pcoErrorWord(e))
      return null
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void (async () => {
      const st = await api.status()
      setStatus(st)
      if (!st.connected) return
      const list = await run(() => api.serviceTypes())
      if (!list) return
      setTypes(list)
      setTypeId(list.find((x) => x.id === st.lastServiceTypeId)?.id ?? list[0]?.id ?? '')
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!typeId) return
    setPlans(null)
    setPreview(null)
    void run(() => api.plans(typeId)).then((list) => {
      if (!list) return
      setPlans(list)
      setPlanId(list[0]?.id ?? '')
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeId])

  useEffect(() => {
    if (!typeId || !planId) return
    setPreview(null)
    const bibleId = localStorage.getItem('zamar.bible')
    void run(() => api.preview(typeId, planId, bibleId)).then((p) => {
      if (!p) return
      setPreview(p)
      setChosen(new Set(p.items.filter((i) => i.chosen).map((i) => i.key)))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeId, planId])

  async function commit() {
    if (!preview) return
    const r = await run(() => api.commit(preview.id, [...chosen]))
    if (r) {
      setDone(r)
      setPreview(null)
      onDone(r)
    }
  }

  if (!status) return null
  if (!status.connected) return <div className="note">{t('pco.notSetUp')}</div>

  if (done) {
    return (
      <div className="success">
        <div className="big">{t(done.replaced ? 'pco.doneUpdated' : 'pco.doneNew', { name: done.name, n: done.added })}</div>
        {done.newSongs ? <div style={{ color: 'var(--text)' }}>{t('pco.doneSongs', { n: done.newSongs })}</div> : null}
        {done.needWords.length ? (
          <div style={{ color: 'var(--chorus)' }}>{t('pco.needWords', { titles: done.needWords.join(', ') })}</div>
        ) : null}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="btn"
            onClick={() => {
              setDone(null)
              setPlanId('')
              setTimeout(() => setPlanId(plans?.[0]?.id ?? ''), 0)
            }}
          >
            {t('pco.another')}
          </button>
          <button className="btn primary" onClick={() => onShowList(done.serviceId)}>
            {t('pco.showList')}
          </button>
        </div>
      </div>
    )
  }

  const describe = (i: PcoPreviewItem): { text: string; color: string } => {
    switch (i.action) {
      case 'song-match':
        return {
          text: t('pco.actMatch', { title: i.songTitle ?? i.title }) + (pro ? ` (${t(i.matchedBy === 'ccli' ? 'pco.byCcli' : 'pco.byTitle')})` : ''),
          color: 'var(--chorus)'
        }
      case 'song-new':
        return { text: t('pco.actNew', { sections: i.sections ?? '' }), color: 'var(--ok)' }
      case 'song-nowords':
        return { text: t('pco.actNoWords'), color: 'var(--chorus)' }
      case 'text':
        return { text: t('pco.actText'), color: 'var(--ok)' }
      case 'bible':
        return { text: t('pco.actBible', { refs: (i.verses ?? []).map((v) => v.label).join('; ') }), color: 'var(--ok)' }
      default:
        return { text: t(SKIP_WORD[i.skip ?? 'item']), color: 'var(--muted)' }
    }
  }

  const count = preview ? preview.items.filter((i) => chosen.has(i.key) && i.action !== 'skip').length : 0

  return (
    <>
      {status.fixtures ? <div className="note">{t('pco.fixtures')}</div> : null}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {types.length > 1 ? (
          <label className="field" style={{ flex: '1 1 220px' }}>
            {t('pco.which')}
            <select className="select" value={typeId} disabled={busy} onChange={(e) => setTypeId(e.target.value)}>
              {types.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {plans && plans.length ? (
          <label className="field" style={{ flex: '2 1 320px' }}>
            {t('pco.plans')}
            <select className="select" value={planId} disabled={busy} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {[pl.dates, pl.title || pl.seriesTitle].filter(Boolean).join(' – ')} · {t('pco.items', { n: pl.itemsCount })}
                  {pl.serviceId ? ` · ${t('pco.before')}` : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {plans && !plans.length ? <div className="hint">{t('pco.noPlans')}</div> : null}
      {plans?.[0]?.past ? <div className="hint">{t('pco.pastPlans')}</div> : null}
      {busy ? (
        <div className="hint" role="status">
          {t('pco.loading')}
        </div>
      ) : null}
      {error ? (
        <div className="error" role="alert">
          {t(error)}
        </div>
      ) : null}

      {preview ? (
        <>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontWeight: 600 }}>
              {preview.replaces ? t('pco.willReplace', { name: preview.replaces.name }) : t('pco.willMake', { name: preview.listName })}
            </span>
            {preview.bibleName && preview.items.some((i) => i.action === 'bible') ? (
              <span className="sub">{t('pco.bibleUsed', { bible: preview.bibleName })}</span>
            ) : null}
          </div>
          <div className="tablebox">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('import.colImport')}</th>
                  <th>{t('pco.colItem')}</th>
                  <th>{t('pco.colWhat')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((i) => {
                  const d = describe(i)
                  const skip = i.action === 'skip'
                  return (
                    <tr key={i.key} style={skip ? { opacity: 0.6 } : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={t('pco.rowAria', { title: i.title })}
                          disabled={skip || busy}
                          checked={!skip && chosen.has(i.key)}
                          onChange={(e) => {
                            const next = new Set(chosen)
                            if (e.target.checked) next.add(i.key)
                            else next.delete(i.key)
                            setChosen(next)
                          }}
                        />
                      </td>
                      <td style={{ fontWeight: i.itemType === 'header' ? 700 : 500 }}>
                        {i.title}
                        {pro && i.ccli ? <span style={{ color: 'var(--muted)', fontWeight: 400 }}> · CCLI {i.ccli}</span> : null}
                      </td>
                      <td style={{ color: d.color }}>{d.text}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="notice">{t('import.rights')}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button className="btn primary" disabled={busy || !count} onClick={() => void commit()}>
              {t(preview.replaces ? 'pco.commitUpdate' : 'pco.commit', { n: count })}
            </button>
          </div>
        </>
      ) : null}
    </>
  )
}
