import { useEffect, useState } from 'react'
import type { ImportBatch, ImportKind, ImportPreview } from '../../shared/types'

interface Props {
  onClose(): void
  onChanged(): void
  onPasteLyrics(): void
}

export function ImportDialog({ onClose, onChanged, onPasteLyrics }: Props) {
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
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Import songs and Bibles">
      <div className="modal">
        <div className="modalhead">
          <button className="linkbtn" onClick={onClose}>
            ← Back to library
          </button>
          <h1>Import songs and Bibles</h1>
        </div>

        <div className="cols4">
          <button className={`card ${kind === 'songs' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('songs')}>
            <div style={{ fontWeight: 600 }}>Song files</div>
            <div className="sub">OpenLyrics, ChordPro, SongSelect text, plain text, or a zip of them</div>
          </button>
          <button className={`card ${kind === 'bible' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('bible')}>
            <div style={{ fontWeight: 600 }}>Bible file</div>
            <div className="sub">OSIS, Zefania, USFM (one file, several books, or a zip)</div>
          </button>
          <button className="card" onClick={onPasteLyrics}>
            <div style={{ fontWeight: 600 }}>Paste lyrics</div>
            <div className="sub">From a website or document</div>
          </button>
          <div className="card" style={{ color: '#A9B0BD' }}>
            <div style={{ fontWeight: 600 }}>Other apps</div>
            <div className="sub">OpenLP, EasyWorship, ProPresenter: coming later</div>
          </div>
        </div>

        {busy ? <div className="hint">Reading files…</div> : null}
        {error ? <div className="error">{error}</div> : null}

        {preview && preview.kind === 'songs' && counts ? (
          <>
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontWeight: 600 }}>{preview.files.length === 1 ? preview.files[0] : `${preview.files.length} files`}</span>
              <span className="st-new">{counts.fresh} new songs</span>
              {counts.dup ? <span className="st-duplicate">{counts.dup} already in your library (unticked)</span> : null}
              {counts.bad ? <span style={{ color: '#A9B0BD' }}>{counts.bad} could not be read</span> : null}
            </div>
            <div className="tablebox">
              <table className="table">
                <thead>
                  <tr>
                    <th>Import</th>
                    <th>Title</th>
                    <th>Sections</th>
                    <th>Copyright</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.songs.map((s) => (
                    <tr key={s.key}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Import ${s.title}`}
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
                      <td style={{ color: '#A9B0BD' }}>{s.sections}</td>
                      <td style={{ color: '#A9B0BD' }}>{s.copyright}</td>
                      <td className={`st-${s.status}`}>
                        {s.status === 'new' ? 'New' : s.status === 'duplicate' ? 'Already in library' : s.message ?? 'Could not read'}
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
                {preview.bible.books} books · {preview.bible.verses.toLocaleString()} verses
                {preview.bible.language ? ` · language ${preview.bible.language}` : ''}
              </div>
              <div className="sub">Copyright line shown on screen: {preview.bible.copyright || '(none in the file)'}</div>
              {preview.bible.duplicateOf ? <div className="st-duplicate" style={{ marginTop: 8 }}>You already have a Bible with this name. Importing adds a second copy.</div> : null}
            </div>
          ) : (
            <div className="error">{preview.errors.join(' ')}</div>
          )
        ) : null}

        {preview && (preview.kind === 'bible' ? !!preview.bible : true) ? (
          <>
            <div className="notice">
              Only import songs and Bibles your church has the right to project, for example through a CCLI licence or because they are public
              domain.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={() => setPreview(null)}>
                Cancel
              </button>
              <button className="btn primary" disabled={busy || (preview.kind === 'songs' && !chosen.size)} onClick={() => void commit()}>
                {preview.kind === 'bible' ? 'Import this Bible' : `Import ${chosen.size} ${chosen.size === 1 ? 'song' : 'songs'}`}
              </button>
            </div>
          </>
        ) : null}

        {done ? (
          <div className="success">
            <div className="big">{done.kind === 'bible' ? `${done.label} added` : `${done.count} ${done.count === 1 ? 'song' : 'songs'} added to your library`}</div>
            <div style={{ color: '#C9D3CC' }}>Changed your mind? Undo removes exactly what this import added and nothing else.</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn" onClick={() => void undo(done.id)}>
                Undo this import
              </button>
              <button className="btn primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : null}

        {batches.filter((b) => !b.undone).length && !preview ? (
          <div>
            <div className="label" style={{ marginBottom: 6 }}>
              Recent imports
            </div>
            {batches
              .filter((b) => !b.undone)
              .slice(0, 8)
              .map((b) => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' }}>
                  <span style={{ flex: 1 }} className="ellipsis">
                    {new Date(b.createdAt.replace(' ', 'T') + 'Z').toLocaleString()} · {b.label} · {b.kind === 'bible' ? 'Bible' : `${b.count} songs`}
                  </span>
                  <button className="btn" onClick={() => void undo(b.id)}>
                    Undo
                  </button>
                </div>
              ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
