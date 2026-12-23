import { useEffect, useState } from 'react'
import type { ImportBatch, ImportPickKind, ImportPreview, ImportProgress, PictureTool } from '../../shared/types'
import type { WordKey } from '../../shared/words'
import { useUi } from './ui'
import { PcoImport } from './v2/PcoImport'
import { ServicePreview } from './next/bring/ServicePreview'
import './next/bring/bring.css'

interface Props {
  onClose(): void
  /** Something was brought in or undone. serviceId: a service list the import made, to open. */
  onChanged(serviceId?: number): void
  onPasteLyrics(): void
  /** A preview already made, e.g. from a file dropped on the window. */
  initial?: ImportPreview | null
  /** A list was made from Planning Center: show it. */
  onShowService?(serviceId: number): void
}

const TOOL_WORD: Record<PictureTool, WordKey> = {
  powerpoint: 'import.toolPowerpoint',
  keynote: 'import.toolKeynote',
  libreoffice: 'import.toolLibreoffice',
  zamar: 'import.toolZamar',
  pdf: 'import.toolPdf'
}

const TOOL_NAME: Record<PictureTool, string> = { powerpoint: 'PowerPoint', keynote: 'Keynote', libreoffice: 'LibreOffice', zamar: 'Zamar', pdf: 'PDF' }

export function ImportDialog({ onClose, onChanged, onPasteLyrics, initial, onShowService }: Props) {
  const { t, pro } = useUi()
  const [kind, setKind] = useState<ImportPickKind | 'pco'>(initial?.kind ?? 'songs')
  // Planning Center: Pro always sees it; Simple once someone has connected it in Pro.
  const [pcoReady, setPcoReady] = useState(false)
  useEffect(() => {
    void window.zamar.v2.pco.status().then((s) => setPcoReady(s.connected))
  }, [])
  const [preview, setPreviewState] = useState<ImportPreview | null>(null)
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [done, setDone] = useState<ImportBatch | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [batches, setBatches] = useState<ImportBatch[]>([])
  const [asWords, setAsWords] = useState(true)
  const [asPictures, setAsPictures] = useState(false)
  const [tool, setTool] = useState<PictureTool | null>(null)
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [serviceName, setServiceName] = useState('')
  /** The names of the lists made, when several service files were brought in at once. */
  const [serviceNames, setServiceNames] = useState<string[]>([])

  function setPreview(p: ImportPreview | null) {
    setPreviewState(p)
    setProgress(null)
    if (!p) return
    if (p.kind !== 'presentation' && p.errors.length && !p.songs.length) setError(p.errors.join(' '))
    setChosen(new Set(p.songs.filter((s) => s.status === 'new').map((s) => s.key)))
    if (p.presentation) {
      setAsWords(p.presentation.remembered.words && p.presentation.words.kind !== 'none')
      setAsPictures(p.presentation.remembered.pictures && p.presentation.tools.length > 0)
      setTool(p.presentation.tools[0] ?? null)
    }
  }

  useEffect(() => {
    if (initial) setPreview(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  useEffect(() => window.zamar.importer.onProgress(setProgress), [])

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

  async function pick(k: ImportPickKind) {
    setKind(k)
    setError('')
    setDone(null)
    setBusy(true)
    try {
      const p = await window.zamar.importer.pick(k)
      if (p) setPreview(p)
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
      const b = await window.zamar.importer.commit(
        preview.id,
        [...chosen],
        preview.kind === 'presentation' ? { words: asWords, pictures: asPictures, tool: tool ?? undefined } : undefined
      )
      setServiceName(b.serviceId && preview.service ? preview.service.name : '')
      setServiceNames((b.serviceIds?.length ?? 0) > 1 ? (preview.services ?? []).map((s) => s.name) : [])
      setDone(b)
      setPreview(null)
      onChanged(b.serviceId)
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

        <div className="cols4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <button className={`card ${kind === 'songs' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('songs')}>
            <div style={{ fontWeight: 600 }}>{t('import.songFiles')}</div>
            <div className="sub">{t('import.songFilesHint')}</div>
          </button>
          <button className={`card ${kind === 'bible' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('bible')}>
            <div style={{ fontWeight: 600 }}>{t('import.bibleFile')}</div>
            <div className="sub">{t('import.bibleFileHint')}</div>
          </button>
          <button className={`card ${kind === 'presentation' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('presentation')}>
            <div style={{ fontWeight: 600 }}>{t('import.slides')}</div>
            <div className="sub">{t('import.slidesHint')}</div>
          </button>
          <button className="card" onClick={onPasteLyrics}>
            <div style={{ fontWeight: 600 }}>{t('import.paste')}</div>
            <div className="sub">{t('import.pasteHint')}</div>
          </button>
          {pro ? (
            <button className={`card ${kind === 'apps' ? 'active' : ''}`} disabled={busy} onClick={() => void pick('apps')} title={t('bring.appsHelp')}>
              <div style={{ fontWeight: 600 }}>{t('import.apps')}</div>
              <div className="sub">{t('bring.appsHint')}</div>
            </button>
          ) : null}
          {pro || pcoReady ? (
            <button
              className={`card ${kind === 'pco' ? 'active' : ''}`}
              disabled={busy}
              onClick={() => {
                setKind('pco')
                setPreview(null)
                setDone(null)
                setError('')
              }}
            >
              <div style={{ fontWeight: 600 }}>{t('pco.card')}</div>
              <div className="sub">{t('pco.cardHint')}</div>
            </button>
          ) : null}
        </div>

        {kind === 'pco' ? (
          <PcoImport
            onDone={() => onChanged()}
            onShowList={(id) => {
              onShowService?.(id)
              onClose()
            }}
          />
        ) : null}

        {kind === 'apps' && pro && !preview && !done ? <div className="hint">{t('import.appsHelp')}</div> : null}
        {busy ? (
          <div className="hint" role="status">
            {progress && preview && progress.previewId === preview.id && progress.total
              ? t('import.making', { done: progress.done, total: progress.total })
              : preview?.kind === 'presentation'
                ? t('import.working')
                : t('import.reading')}
          </div>
        ) : null}
        {error ? <div className="error">{error}</div> : null}

        {preview && preview.kind === 'songs' && counts ? (
          <>
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontWeight: 600 }}>{preview.files.length === 1 ? preview.files[0] : t('import.files', { n: preview.files.length })}</span>
              <span className="st-new">{t('import.newSongs', { n: counts.fresh })}</span>
              {counts.dup ? <span className="st-duplicate">{t('import.dups', { n: counts.dup })}</span> : null}
              {counts.bad ? <span style={{ color: 'var(--muted)' }}>{t('import.bad', { n: counts.bad })}</span> : null}
            </div>
            {(preview.services?.length ?? 0) > 1 ? <div className="hint" data-testid="bring-several">{t('more.lists.several', { n: preview.services!.length })}</div> : null}
            {preview.service ? (
              <div className={(preview.services?.length ?? 0) > 1 ? 'bring-lists' : undefined} style={{ display: 'contents' }}>
                {(preview.services ?? [preview.service]).map((s, i) => (
                  <ServicePreview key={i} service={s} backgrounds={i === (preview.services?.length ?? 1) - 1 ? preview.backgrounds : undefined} songs={preview.songs} chosen={chosen} compact={(preview.services?.length ?? 0) > 1} />
                ))}
              </div>
            ) : preview.backgrounds ? (
              <div className="hint">{t('bring.backgrounds', { n: preview.backgrounds })}</div>
            ) : null}
            {preview.songs.length ? (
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
                      {pro ? <td style={{ color: 'var(--muted)' }}>{s.sections}</td> : null}
                      {pro ? <td style={{ color: 'var(--muted)' }}>{s.copyright}</td> : null}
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
            ) : null}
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

        {preview && preview.kind === 'presentation' ? (
          preview.presentation ? (
            <PresentationChoice
              preview={preview}
              asWords={asWords}
              asPictures={asPictures}
              tool={tool}
              busy={busy}
              onWords={setAsWords}
              onPictures={setAsPictures}
              onTool={setTool}
            />
          ) : (
            <div className="error">{preview.errors.join(' ')}</div>
          )
        ) : null}

        {preview && (preview.kind === 'bible' ? !!preview.bible : preview.kind === 'presentation' ? !!preview.presentation : true) ? (
          <>
            <div className="notice">{t('import.rights')}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={() => setPreview(null)}>
                {t('cancel')}
              </button>
              <button
                className="btn primary"
                disabled={busy || (preview.kind === 'songs' && !chosen.size && !preview.service && !preview.backgrounds) || (preview.kind === 'presentation' && !asWords && !asPictures)}
                onClick={() => void commit()}
              >
                {preview.kind === 'bible'
                  ? t('import.commitBible')
                  : preview.kind === 'presentation'
                    ? t('import.commitSlides')
                    : !chosen.size && preview.service
                      ? t('bring.commitList')
                      : t(chosen.size === 1 ? 'import.commitSong' : 'import.commitSongs', { n: chosen.size })}
              </button>
            </div>
          </>
        ) : null}

        {done ? (
          <div className="success">
            <div className="big">
              {done.kind === 'songs' ? t(done.count === 1 ? 'import.addedSong' : 'import.addedSongs', { n: done.count }) : t('import.added', { label: done.label })}
            </div>
            {serviceNames.length > 1 ? (
              <div style={{ color: 'var(--text)' }} data-testid="bring-made-several">{t('more.lists.made', { n: serviceNames.length, names: serviceNames.map((n) => `“${n}”`).join(', ') })}</div>
            ) : done.serviceId && serviceName ? (
              <div style={{ color: 'var(--text)' }}>{t('bring.made', { name: serviceName })}</div>
            ) : null}
            {done.notes?.some((n) => n.startsWith('slidesFailed:')) ? (
              <div style={{ color: 'var(--chorus)' }}>{t('more.slides.failed', { names: done.notes.filter((n) => n.startsWith('slidesFailed:')).map((n) => n.slice(13)).join(', ') })}</div>
            ) : null}
            {done.mediaAdded ? <div style={{ color: 'var(--text)' }}>{t('bring.mediaAdded', { n: done.mediaAdded })}</div> : null}
            <VideoNotes notes={done.notes ?? []} />
            {done.kind === 'presentation' ? (
              <div style={{ color: 'var(--text)' }}>
                {done.tool && done.tool !== 'pdf' ? t(done.notes?.some((n) => n.startsWith('fallback:')) ? 'import.fellBack' : 'import.madeWith', { tool: TOOL_NAME[done.tool] }) + ' ' : ''}
                {done.notes?.includes('song') ? t('import.findSong') + ' ' : ''}
                {done.tool || !done.notes?.includes('song') ? t('import.findSlides') : ''}
              </div>
            ) : null}
            <div style={{ color: 'var(--text)' }}>{t('import.undoHint')}</div>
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

        {batches.filter((b) => !b.undone).length && !preview && kind !== 'pco' ? (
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
                    {b.kind === 'bible' ? t('service.bible') : b.kind === 'presentation' ? t('import.nItems', { n: b.count }) : t('import.nSongs', { n: b.count })}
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

function PresentationChoice(props: {
  preview: ImportPreview
  asWords: boolean
  asPictures: boolean
  tool: PictureTool | null
  busy: boolean
  onWords(v: boolean): void
  onPictures(v: boolean): void
  onTool(t: PictureTool): void
}) {
  const { t, pro } = useUi()
  const p = props.preview.presentation!
  const canWords = p.words.kind !== 'none'
  const canPictures = p.tools.length > 0
  const hasOffice = p.tools.some((x) => x === 'powerpoint' || x === 'keynote' || x === 'libreoffice')
  const option = (on: boolean, disabled: boolean, set: (v: boolean) => void, title: string, hint: string, extra: React.ReactNode) => (
    <div className={`card ${on && !disabled ? 'active' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: disabled ? 0.7 : 1 }}>
      <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: disabled ? 'default' : 'pointer' }}>
        <input type="checkbox" checked={on && !disabled} disabled={disabled || props.busy} onChange={(e) => set(e.target.checked)} style={{ marginTop: 3, width: 18, height: 18 }} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{title}</span>
          <span className="sub" style={{ marginTop: 0 }}>
            {hint}
          </span>
        </span>
      </label>
      <div style={{ paddingLeft: 30 }}>{extra}</div>
    </div>
  )
  return (
    <>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <span style={{ fontWeight: 600 }}>{props.preview.files[0]}</span>
        {p.slides ? <span style={{ color: 'var(--muted)' }}>{t('import.slideCount', { n: p.slides })}</span> : null}
        {p.hidden ? <span style={{ color: 'var(--muted)' }}>{t('import.hiddenSkipped', { n: p.hidden })}</span> : null}
      </div>
      <h2 className="h2" style={{ margin: 0 }}>
        {t('import.howTitle')}
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>
        {option(
          props.asPictures,
          !canPictures,
          props.onPictures,
          t('import.asPictures'),
          t('import.asPicturesHint'),
          canPictures ? (
            <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {p.tools.length > 1 || pro ? (
                <span className="field" style={{ fontSize: 13 }}>
                  {t('import.tool')}
                  <select className="select" value={props.tool ?? ''} disabled={props.busy} onChange={(e) => props.onTool(e.target.value as PictureTool)}>
                    {p.tools.map((x) => (
                      <option key={x} value={x}>
                        {t(TOOL_WORD[x])}
                      </option>
                    ))}
                  </select>
                </span>
              ) : (
                <span className="sub" style={{ marginTop: 0 }}>
                  {t('import.tool')}: {t(TOOL_WORD[p.tools[0]])}
                </span>
              )}
              {!hasOffice && p.tools.includes('zamar') ? (
                <a href="https://www.libreoffice.org/download/download-libreoffice/" target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                  {t('import.getLibre')}
                </a>
              ) : null}
            </span>
          ) : (
            <span className="sub" style={{ marginTop: 0, color: 'var(--chorus)' }}>
              {t('import.noPictures')}
            </span>
          )
        )}
        {option(
          props.asWords,
          !canWords,
          props.onWords,
          t('import.asWords'),
          t('import.asWordsHint'),
          canWords ? (
            <span style={{ fontSize: 13, color: 'var(--text)' }}>
              {p.words.kind === 'song' ? t('import.wordsSong', { title: p.words.title, parts: p.words.parts }) : t('import.wordsSlides', { n: p.words.parts })}
              {p.words.sample.length ? (
                <span style={{ display: 'block', marginTop: 6, color: 'var(--muted)', whiteSpace: 'pre-line', fontStyle: 'italic' }}>{p.words.sample.join('\n')}</span>
              ) : null}
            </span>
          ) : (
            <span className="sub" style={{ marginTop: 0, color: 'var(--chorus)' }}>
              {t('import.noWords')}
            </span>
          )
        )}
      </div>
      {p.videos?.count ? <div className="hint">{t('import.videos', { n: p.videos.count })}</div> : null}
      {p.videos?.missing.length ? <div className="hint" style={{ color: 'var(--chorus)' }}>{t('import.videosMissing', { names: p.videos.missing.join(', ') })}</div> : null}
      {p.videos?.odd?.length ? <div className="hint" style={{ color: 'var(--chorus)' }}>{t('import.videosOdd', { names: p.videos.odd.join(', ') })}</div> : null}
      {p.videos?.convert?.length ? (
        <div className="hint" data-testid="old-videos-hint" style={p.videos.toolReady ? undefined : { color: 'var(--chorus)' }}>
          {t(p.videos.toolReady ? 'more.videos.willConvert' : 'more.videos.needTool', { names: p.videos.convert.join(', ') })}
        </div>
      ) : null}
      {!props.asWords && !props.asPictures ? <div className="hint">{t('import.atLeastOne')}</div> : null}
    </>
  )
}

/** What happened to the videos on the slides, after a presentation is brought in. */
function VideoNotes({ notes }: { notes: string[] }) {
  const { t } = useUi()
  const added = Number(notes.find((n) => n.startsWith('videos:'))?.slice(7) ?? 0)
  const linked = notes.filter((n) => n.startsWith('videoLinked:')).map((n) => n.slice(12))
  const odd = notes.filter((n) => n.startsWith('videoFormat:')).map((n) => n.slice(12))
  const converted = notes.filter((n) => n.startsWith('videoConverted:')).map((n) => n.slice(15))
  const needTool = notes.filter((n) => n.startsWith('videoNeedsTool:')).map((n) => n.slice(15))
  if (!added && !linked.length && !odd.length && !converted.length && !needTool.length) return null
  return (
    <div style={{ color: 'var(--text)' }}>
      {added ? <div>{t('import.videosAdded', { n: added })}</div> : null}
      {linked.length ? <div style={{ color: 'var(--chorus)' }}>{t('import.videosMissing', { names: linked.join(', ') })}</div> : null}
      {converted.length ? <div data-testid="old-videos-done">{t('more.videos.converted', { names: converted.join(', ') })}</div> : null}
      {needTool.length ? <div style={{ color: 'var(--chorus)' }}>{t('more.videos.leftOut', { names: needTool.join(', ') })}</div> : null}
      {odd.length ? <div style={{ color: 'var(--chorus)' }}>{t('import.videosOdd', { names: odd.join(', ') })}</div> : null}
    </div>
  )
}
