import { useEffect, useState } from 'react'
import type { ImportBatch, ImportKind, ImportPreview } from '../../shared/types'
import { useUi } from './ui'

interface Props {
  onClose(): void
  onChanged(): void
  onPasteLyrics(): void
}

export function ImportDialog({ onClose, onChanged, onPasteLyrics }: Props) {
  const { t, pro } = useUi()
  const [kind, setKind] = useState<ImportKind>('songs')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [done, setDone] = useState<ImportBatch | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [batches, setBatches] = useState<ImportBatch[]>([])

  useEffect(() => {
    void window.zamar.importer.batches().then(setBatches)
  }, [done])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function pick(k: ImportKind) {
    setKind(k)
    setError('')
    setDone(null)
    setBusy(true)
    try {
      const p = await window.zamar.importer.pick(k)
      if (p) {
        setPreview(p)
        setChosen(new Set(p.songs.filter((s) => s.status === 'new').map((s) => s.key)))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      const b = await window.zamar.importer.commit(preview.id, [...chosen])
      setDone(b)
      setPreview(null)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function undo(id: number) {
    await window.zamar.importer.undo(id)
    setDone(null)
    setBatches(await window.zamar.importer.batches())
    onChanged()
  }

  const counts = preview
    ? {
        fresh: preview.songs.filter((s) => s.status === 'new').length,
        dup: preview.songs.filter((s) => s.status === 'duplicate').length,
        bad: preview.songs.filter((s) => s.status === 'error').length
      }
    : null

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('import.title')}>
      <div className="modal">
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            {t('editor.back')}
          </button>
          <h1>{t('import.title')}</h1>
        </div>

        <div className="cols4">
          <button className={`card ${kind === 'songs' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('songs')}>
            <div style={{ fontWeight: 600 }}>{t('import.songFiles')}</div>
            <div className="sub">{t('import.songFilesHint')}</div>
          </button>
          <button className={`card ${kind === 'bible' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('bible')}>
            <div style={{ fontWeight: 600 }}>{t('import.bibleFile')}</div>
            <div className="sub">{t('import.bibleFileHint')}</div>
          </button>
          <button className="card" onClick={onPasteLyrics}>
            <div style={{ fontWeight: 600 }}>{t('import.paste')}</div>
            <div className="sub">{t('import.pasteHint')}</div>
          </button>
          {pro ? (
            <div className="card" style={{ color: '#A9B0BD' }}>
              <div style={{ fontWeight: 600 }}>{t('import.other')}</div>
              <div className="sub">{t('import.otherHint')}</div>
            </div>
          ) : null}
        </div>

        {busy ? <div className="hint">{t('import.reading')}</div> : null}
        {error ? <div className="error">{error}</div> : null}

        {preview && preview.kind === 'songs' && counts ? (
          <>
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontWeight: 600 }}>{preview.files.length === 1 ? preview.files[0] : t('import.files', { n: preview.files.length })}</span>
              <span className="st-new">{t('import.newSongs', { n: counts.fresh })}</span>
              {counts.dup ? <span className="st-duplicate">{t('import.dups', { n: counts.dup })}</span> : null}
              {counts.bad ? <span style={{ color: '#A9B0BD' }}>{t('import.bad', { n: counts.bad })}</span> : null}
            </div>
            <div className="tablebox">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('import.colImport')}</th>
                    <th>{t('import.colTitle')}</th>
                    {pro ? <th>{t('import.colSections')}</th> : null}
                    {pro ? <th>{t('import.colCopyright')}</th> : null}
                    <th>{t('import.colStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.songs.map((s) => (
                    <tr key={s.key}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={t('import.rowAria', { title: s.title })}
                          disabled={s.status === 'error'}
                          checked={chosen.has(s.key)}
                          onChange={(e) => {
                            const next = new Set(chosen)
                            if (e.target.checked) next.add(s.key)
                            else next.delete(s.key)
                            setChosen(next)
                          }}
                        />
                      </td>
                      <td style={{ fontWeight: 500 }}>{s.title}</td>
                      {pro ? <td style={{ color: '#A9B0BD' }}>{s.sections}</td> : null}
                      {pro ? <td style={{ color: '#A9B0BD' }}>{s.copyright}</td> : null}
                      <td className={`st-${s.status}`}>
                        {s.status === 'new'
                          ? t('import.stNew')
                          : s.status === 'duplicate'
                            ? t('import.stDup')
                            : pro
                              ? (s.message ?? t('import.stBad'))
                              : t('import.stBad')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        {preview && preview.kind === 'bible' ? (
          preview.bible ? (
            <div className="card">
              <div style={{ fontSize: 18, fontWeight: 700 }}>
                {preview.bible.name} ({preview.bible.abbreviation})
              </div>
              <div className="sub">
                {t('import.books', { books: preview.bible.books, verses: preview.bible.verses.toLocaleString() })}
                {preview.bible.language ? t('import.language', { language: preview.bible.language }) : ''}
              </div>
              <div className="sub">{t('import.copyrightLine', { text: preview.bible.copyright || t('import.noCopyright') })}</div>
              {preview.bible.duplicateOf ? (
                <div className="st-duplicate" style={{ marginTop: 8 }}>
                  {t('import.bibleDup')}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="error">{preview.errors.join(' ')}</div>
          )
        ) : null}

        {preview && (preview.kind === 'bible' ? !!preview.bible : true) ? (
          <>
            <div className="notice">{t('import.rights')}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={() => setPreview(null)}>
                {t('cancel')}
              </button>
              <button className="btn primary" disabled={busy || (preview.kind === 'songs' && !chosen.size)} onClick={() => void commit()}>
                {preview.kind === 'bible' ? t('import.commitBible') : t(chosen.size === 1 ? 'import.commitSong' : 'import.commitSongs', { n: chosen.size })}
              </button>
            </div>
          </>
        ) : null}

        {done ? (
          <div className="success">
            <div className="big">
              {done.kind === 'bible'
                ? t('import.added', { label: done.label })
                : t(done.count === 1 ? 'import.addedSong' : 'import.addedSongs', { n: done.count })}
            </div>
            <div style={{ color: '#C9D3CC' }}>{t('import.undoHint')}</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn" onClick={() => void undo(done.id)}>
                {t('import.undoThis')}
              </button>
              <button className="btn primary" onClick={onClose}>
                {t('done')}
              </button>
            </div>
          </div>
        ) : null}

        {batches.filter((b) => !b.undone).length && !preview ? (
          <div>
            <div className="label" style={{ marginBottom: 6 }}>
              {t('import.recent')}
            </div>
            {batches
              .filter((b) => !b.undone)
              .slice(0, 8)
              .map((b) => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' }}>
                  <span style={{ flex: 1 }} className="ellipsis">
                    {new Date(b.createdAt.replace(' ', 'T') + 'Z').toLocaleString()} · {b.label} ·{' '}
                    {b.kind === 'bible' ? t('service.bible') : t('import.nSongs', { n: b.count })}
                  </span>
                  <button className="btn" onClick={() => void undo(b.id)}>
                    {t('import.undo')}
                  </button>
                </div>
              ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
