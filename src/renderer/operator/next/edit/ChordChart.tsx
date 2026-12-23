// "Chord chart": one song on paper for the band. Opened from the song editor
// (SongEditor.tsx). Shows the page exactly as it will print, with a few
// choices: chord names or numbers, capo shapes, two columns, text size.
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { capoKey, cleanCapo, cleanSteps, songKey, transposeKey } from '../../../../shared/chords'
import { CHART_LABEL_KEYS, chartHtml, DEFAULT_CHART, type ChartLabels, type ChartOptions, type ChartSong } from '../../../../shared/next/more-chart'
import type { SongInput } from '../../../../shared/types'
import type { WordKey } from '../../../../shared/words'
import { useUi } from '../../ui'

type Result = { ok: true; file?: string } | { ok: false; reason: 'cancelled' | 'failed'; detail?: string }
const call = <T,>(ch: string, ...args: unknown[]) => window.zamar.next.call(ch, ...args) as Promise<T>
const SAVED = 'zamar.chart'

function remembered(): ChartOptions {
  try {
    return { ...DEFAULT_CHART, ...(JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Partial<ChartOptions>) }
  } catch {
    return DEFAULT_CHART
  }
}

export function ChordChart({ song, onClose }: { song: SongInput; onClose(): void }): ReactElement {
  const { t } = useUi()
  const [options, setOptions] = useState<ChartOptions>(remembered)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<ChartOptions>) => {
    setOptions((o) => {
      const next = { ...o, ...patch }
      localStorage.setItem(SAVED, JSON.stringify(next))
      return next
    })
    setNote('')
  }

  const chart: ChartSong = useMemo(
    () => ({ title: song.title, author: song.author, copyright: song.copyright, ccli: song.ccli, lyrics: song.lyrics, arrangement: song.arrangement, key: song.key, transpose: song.transpose, capo: song.capo }),
    [song]
  )
  const labels = useMemo(() => {
    const out = {} as ChartLabels
    for (const [k, word] of Object.entries(CHART_LABEL_KEYS)) out[k as keyof ChartLabels] = t(word as WordKey, { key: '{key}', n: '{n}' })
    return out
  }, [t])
  const html = useMemo(() => chartHtml(chart, options, labels), [chart, options, labels])

  const written = songKey(song.lyrics, song.key)
  const bandKey = written ? transposeKey(written, cleanSteps(song.transpose ?? 0)) : ''
  const capo = bandKey ? cleanCapo(song.capo) : 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const run = async (channel: 'edit2:chart:print' | 'edit2:chart:pdf') => {
    setBusy(true)
    setNote('')
    try {
      const r = await call<Result>(channel, chart, options)
      if (r.ok) setNote(r.file ? t('more.chart.saved', { file: r.file }) : t('more.chart.printed'))
      else if (r.reason === 'failed') setNote(t('more.chart.failed', { detail: r.detail ?? '' }))
    } catch (e) {
      setNote(t('more.chart.failed', { detail: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  const check = { display: 'flex', alignItems: 'center', gap: 8 } as const
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('more.chart.title')} data-testid="chord-chart" style={{ zIndex: 60 }}>
      <div className="modal" style={{ width: 'min(1040px, 100%)', height: 'min(92vh, 900px)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('back')}
          </button>
          <h1>{t('more.chart.title')}</h1>
          <span style={{ flex: 1 }} />
          <button className="btn" disabled={busy} onClick={() => void run('edit2:chart:pdf')}>
            {t('more.chart.pdf')}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void run('edit2:chart:print')}>
            {t('more.chart.print')}
          </button>
        </div>
        <div className="hint">{t('more.chart.intro')}</div>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={check}>
            <span className="hint">{t('more.chart.style')}</span>
            <select className="select" value={options.style} aria-label={t('more.chart.style')} onChange={(e) => set({ style: e.target.value === 'numbers' ? 'numbers' : 'letters' })}>
              <option value="letters">{t('more.stage.letters')}</option>
              <option value="numbers">{t('more.stage.numbers')}</option>
            </select>
          </label>
          {capo && options.style !== 'numbers' ? (
            <label style={check}>
              <input type="checkbox" checked={options.capoShapes} onChange={(e) => set({ capoShapes: e.target.checked })} /> {t('more.chart.capoShapes', { n: capo, key: capoKey(bandKey, capo) })}
            </label>
          ) : null}
          <label style={check}>
            <input type="checkbox" checked={options.columns === 2} onChange={(e) => set({ columns: e.target.checked ? 2 : 1 })} /> {t('more.chart.columns')}
          </label>
          <label style={check}>
            <span className="hint">{t('more.chart.size')}</span>
            <input type="range" min={70} max={140} step={5} value={options.size} aria-label={t('more.chart.size')} onChange={(e) => set({ size: Number(e.target.value) })} />
            <span style={{ fontVariantNumeric: 'tabular-nums', width: 44 }}>{options.size}%</span>
          </label>
        </div>
        {options.style === 'numbers' && !bandKey ? <div style={{ color: 'var(--live-text)', fontSize: 13 }}>{t('more.chart.noKey')}</div> : null}
        {note ? <div className="saved" data-testid="chart-note">{note}</div> : null}
        <div style={{ flex: 1, minHeight: 0, background: '#5b606b', borderRadius: 10, padding: 16, overflow: 'auto', display: 'flex', justifyContent: 'center' }}>
          <iframe
            title={t('more.chart.title')}
            data-testid="chart-page"
            sandbox=""
            srcDoc={html}
            style={{ width: 'min(100%, 794px)', minHeight: 1000, height: 'max-content', border: 0, background: '#fff', boxShadow: '0 6px 24px rgba(0,0,0,0.45)' }}
          />
        </div>
      </div>
    </div>
  )
}
