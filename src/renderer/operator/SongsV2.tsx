// Version 2 song screens: the song report (history and CCLI), the song settings
// section, and a song's own usage list.

import { useEffect, useState } from 'react'
import { agoParts, isoDate, periodRange, type ReportPeriod, type SongExtraSettings, type SongUseEntry, type SongUseReport } from '../../shared/song-usage'
import type { WordKey } from '../../shared/words'
import { useUi } from './ui'

/** "Last sung 3 weeks ago", or '' when never. */
export function useAgo(): (usedAt: string | undefined) => string {
  const { t } = useUi()
  return (usedAt) => {
    if (!usedAt) return ''
    const a = agoParts(usedAt)
    return t(a.key, { n: a.n })
  }
}

const PERIODS: [ReportPeriod, WordKey][] = [
  ['month', 'use.pMonth'],
  ['quarter', 'use.pQuarter'],
  ['half', 'use.pHalf'],
  ['year', 'use.pYear'],
  ['lastYear', 'use.pLastYear'],
  ['all', 'use.pAll']
]

const fmtDate = (s: string) => {
  const d = new Date(s.slice(0, 10) + 'T12:00:00')
  return isNaN(d.getTime()) ? s : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Songs we sang: the CCLI report. */
export function SongReport({ onClose, onEdit }: { onClose(): void; onEdit(songId: number): void }) {
  const { t } = useUi()
  const [period, setPeriod] = useState<ReportPeriod>('half')
  const [range, setRange] = useState(() => periodRange('half'))
  const [report, setReport] = useState<SongUseReport | null>(null)
  const [note, setNote] = useState('')

  useEffect(() => {
    let stale = false
    void window.zamar.songUse.report(range.from, range.to).then((r) => {
      if (!stale) setReport(r)
    })
    return () => {
      stale = true
    }
  }, [range])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const pick = (p: ReportPeriod) => {
    setPeriod(p)
    setRange(periodRange(p))
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('use.title')}>
      <div className="modal" style={{ width: 'min(980px, 100%)' }}>
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('use.title')}</h1>
          <span style={{ flex: 1 }} />
          <button className="btn primary" onClick={onClose}>
            {t('done')}
          </button>
        </div>
        <div className="hint" style={{ fontSize: 13 }}>
          {t('use.intro')}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="hint" style={{ marginRight: 4 }}>
            {t('use.period')}
          </span>
          {PERIODS.map(([p, k]) => (
            <button key={p} className={`btn ${period === p ? 'blue' : ''}`} onClick={() => pick(p)}>
              {t(k)}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
          <label className="field">
            {t('use.from')}
            <input className="input" type="date" value={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} />
          </label>
          <label className="field">
            {t('use.to')}
            <input className="input" type="date" value={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} />
          </label>
          <span style={{ flex: 1 }} />
          <button
            className="btn"
            disabled={!report?.rows.length}
            onClick={async () => {
              await window.zamar.songUse.copy(range.from, range.to)
              setNote(t('use.copied'))
            }}
          >
            {t('use.copy')}
          </button>
          <button
            className="btn"
            disabled={!report?.rows.length}
            onClick={async () => {
              const file = await window.zamar.songUse.saveCsv(range.from, range.to)
              if (file) setNote(t('use.saved', { file }))
            }}
          >
            {t('use.export')}
          </button>
          <button className="btn blue" onClick={() => void window.zamar.songUse.openCcli()}>
            {t('use.openCcli')} ↗
          </button>
        </div>
        {note ? <div className="saved">{note}</div> : null}
        {report ? (
          report.rows.length ? (
            <>
              <div className="hint">{t('use.total', { n: report.total, songs: report.rows.length })}</div>
              {report.missingNumbers ? <div style={{ color: 'var(--live-text)', fontSize: 13 }}>{t('use.missing', { n: report.missingNumbers })}</div> : null}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--muted)' }}>
                    <th style={{ padding: '6px 8px' }}>{t('use.colSong')}</th>
                    <th style={{ padding: '6px 8px' }}>{t('use.colNumber')}</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>{t('use.colTimes')}</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>{t('use.colTranslated')}</th>
                    <th style={{ padding: '6px 8px' }}>{t('use.colLast')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.songId} style={{ borderTop: '1px solid #262B36' }}>
                      <td style={{ padding: '6px 8px' }}>
                        <div style={{ fontWeight: 600 }}>{r.title}</div>
                        {r.author ? <div className="hint">{r.author}</div> : null}
                      </td>
                      <td style={{ padding: '6px 8px', color: r.ccli ? undefined : 'var(--live-text)' }}>{r.ccli || '—'}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{r.digital}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.translated || ''}</td>
                      <td style={{ padding: '6px 8px' }}>{fmtDate(r.lastUsed)}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                        <button className="chipbtn" onClick={() => onEdit(r.songId)}>
                          {t('use.edit')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <div className="hint" style={{ padding: 12 }}>
              {t('use.none')}
            </div>
          )
        ) : null}
      </div>
    </div>
  )
}

/** Settings > songs: where the second language goes, and whether songs are counted. */
export function SongExtrasSection() {
  const { t } = useUi()
  const [s, setS] = useState<SongExtraSettings | null>(null)
  useEffect(() => {
    void window.zamar.songUse.settings().then(setS)
  }, [])
  if (!s) return null
  const save = async (patch: Partial<SongExtraSettings>) => setS(await window.zamar.songUse.setSettings(patch))
  const radio = (v: SongExtraSettings['second'], k: WordKey) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input type="radio" name="songs2-second" checked={s.second === v} onChange={() => void save({ second: v })} /> {t(k)}
    </label>
  )
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('songs2.secondTitle')}</h2>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        {radio('lines', 'songs2.lines')}
        {radio('block', 'songs2.block')}
        {radio('off', 'songs2.off')}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={s.record} onChange={(e) => void save({ record: e.target.checked })} /> {t('songs2.record')}
      </label>
      <div className="hint">{t('songs2.recordHint')}</div>
    </>
  )
}

/** The days one song was shown, with remove and add. */
export function SongUsage({ songId }: { songId: number }) {
  const { t } = useUi()
  const [uses, setUses] = useState<SongUseEntry[] | null>(null)
  const [date, setDate] = useState(() => isoDate(new Date()))
  const load = () => void window.zamar.songUse.forSong(songId).then(setUses)
  useEffect(load, [songId])
  if (!uses) return null
  return (
    <div className="card">
      <div className="label" style={{ marginBottom: 8 }}>
        {t('use.songTitle')} · {uses.length ? t('use.count', { n: uses.length }) : t('use.never')}
      </div>
      <div className="list" style={{ maxHeight: 180, overflow: 'auto' }}>
        {uses.map((u) => (
          <div key={u.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '3px 0' }}>
            <span style={{ flex: 1 }}>
              {fmtDate(u.usedAt)} {u.usedAt.slice(11)}
              {u.serviceName ? <span className="hint"> · {t('use.inService', { name: u.serviceName })}</span> : null}
            </span>
            <button
              className="chipbtn"
              onClick={async () => {
                await window.zamar.songUse.remove(u.id)
                load()
              }}
            >
              {t('use.remove')}
            </button>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }} title={t('use.addHint')}>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button
          className="btn"
          disabled={!date}
          onClick={async () => {
            await window.zamar.songUse.add(songId, date)
            load()
          }}
        >
          {t('use.add')}
        </button>
      </div>
    </div>
  )
}
