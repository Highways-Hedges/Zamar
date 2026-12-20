import { useEffect, useMemo, useRef, useState } from 'react'
import type { Song, SongInput, SongVersion, Theme } from '../../shared/types'
import { buildSongSlides, cleanPastedLyrics, parseSections } from '../../shared/song'
import { SlideView } from '../common/SlideView'
import { useUi } from './ui'

export interface EditorTarget {
  songId: number | null
}

interface Props {
  target: EditorTarget
  theme: Theme
  stage: { width: number; height: number }
  onClose(savedId: number | null): void
  onDeleted(): void
}

const EMPTY: SongInput = { title: '', author: '', copyright: '', ccli: '', tags: '', lyrics: '', arrangement: '', linesPerSlide: 2 }

export function SongEditor({ target, theme, stage, onClose, onDeleted }: Props) {
  const { t, pro, logoFrame } = useUi()
  const [song, setSong] = useState<SongInput>(EMPTY)
  const [id, setId] = useState<number | null>(target.songId)
  const [loaded, setLoaded] = useState(target.songId == null)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [dirty, setDirty] = useState(false)
  const [history, setHistory] = useState<SongVersion[] | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [cleanNote, setCleanNote] = useState('')
  const titleRef = useRef<HTMLInputElement>(null)
  const lyricsRef = useRef<HTMLTextAreaElement>(null)
  const saving = useRef<Promise<Song | null> | null>(null)

  useEffect(() => {
    if (target.songId == null) {
      setTimeout(() => lyricsRef.current?.focus(), 0)
      return
    }
    void window.zamar.songs.get(target.songId).then((s) => {
      if (s) setSong({ ...s })
      setLoaded(true)
    })
  }, [target.songId])

  function update(patch: Partial<SongInput>) {
    setSong((s) => ({ ...s, ...patch }))
    setDirty(true)
  }

  async function save(current: SongInput): Promise<Song | null> {
    if (!current.title.trim() && !current.lyrics.trim()) return null
    setStatus('saving')
    try {
      const saved = await window.zamar.songs.save({ ...current, id: id ?? undefined })
      setId(saved.id)
      setStatus('saved')
      return saved
    } catch {
      setStatus('error')
      return null
    }
  }

  // Save automatically shortly after each change.
  useEffect(() => {
    if (!dirty || !loaded) return
    const t = setTimeout(() => {
      setDirty(false)
      saving.current = save(song)
    }, 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song, dirty, loaded])

  async function close() {
    let savedId = id
    if (dirty) {
      const s = await save(song)
      savedId = s?.id ?? savedId
    } else if (saving.current) {
      const s = await saving.current
      savedId = s?.id ?? savedId
    }
    onClose(savedId)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const sections = useMemo(() => parseSections(song.lyrics), [song.lyrics])
  const slides = useMemo(() => buildSongSlides(song.lyrics, song.arrangement, song.linesPerSlide), [song.lyrics, song.arrangement, song.linesPerSlide])
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null

  function cleanUp() {
    const r = cleanPastedLyrics(song.lyrics)
    const patch: Partial<SongInput> = { lyrics: r.text }
    if (r.copyright && !song.copyright) patch.copyright = r.copyright
    // If the first section is a single short line and there is no title, it was probably the title.
    update(patch)
    setCleanNote(t('editor.cleaned', { n: parseSections(r.text).length }))
  }

  const statusText = status === 'saving' ? t('editor.saving') : status === 'saved' ? t('editor.saved') : status === 'error' ? t('editor.error') : ''

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('editor.aria')}>
      <div className="modal">
        <div className="modalhead">
          <button className="linkbtn" onClick={() => void close()}>
            {t('editor.back')}
          </button>
          <h1>{id ? t('editor.edit') : t('editor.new')}</h1>
          <span className={status === 'error' ? 'error' : 'saved'}>{statusText}</span>
          {id && pro ? (
            <button className="btn" onClick={async () => setHistory(history ? null : await window.zamar.songs.history(id))}>
              {history ? t('editor.historyHide') : t('editor.history')}
            </button>
          ) : null}
          {id ? (
            confirmDelete ? (
              <button
                className="btn danger"
                onClick={async () => {
                  await window.zamar.songs.remove(id)
                  onDeleted()
                }}
              >
                {t('editor.deleteYes')}
              </button>
            ) : (
              <button className="btn danger" onClick={() => setConfirmDelete(true)}>
                {t('editor.delete')}
              </button>
            )
          ) : null}
          <button className="btn primary" onClick={() => void close()}>
            {t('done')}
          </button>
        </div>

        {history ? (
          <div className="card">
            <div className="label" style={{ marginBottom: 8 }}>
              {t('editor.historyTitle')}
            </div>
            {!history.length ? <div className="hint">{t('editor.historyNone')}</div> : null}
            <div className="list">
              {history.map((h) => (
                <div key={h.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '4px 0' }}>
                  <span style={{ flex: 1 }} className="ellipsis">
                    {new Date(h.savedAt.replace(' ', 'T') + 'Z').toLocaleString()} · {h.title} · {parseSections(h.lyrics)[0]?.lines[0] ?? ''}
                  </span>
                  <button
                    className="btn"
                    onClick={async () => {
                      const s = await window.zamar.songs.restore(h.id)
                      setSong({ ...s })
                      setDirty(false)
                      setHistory(await window.zamar.songs.history(s.id))
                      setStatus('saved')
                    }}
                  >
                    {t('editor.restore')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="cols4">
          <label className="field span2">
            {t('editor.title')}
            <input
              ref={titleRef}
              className="input"
              value={song.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder={t('editor.titleExample')}
            />
          </label>
          {pro ? (
            <>
              <label className="field">
                {t('editor.author')}
                <input className="input" value={song.author} onChange={(e) => update({ author: e.target.value })} />
              </label>
              <label className="field">
                {t('editor.ccli')}
                <input className="input" value={song.ccli} placeholder={t('editor.optional')} onChange={(e) => update({ ccli: e.target.value })} />
              </label>
              <label className="field span2">
                {t('editor.copyright')}
                <input className="input" value={song.copyright} onChange={(e) => update({ copyright: e.target.value })} />
              </label>
              <label className="field">
                {t('editor.tags')}
                <input className="input" value={song.tags} placeholder={t('editor.tagsExample')} onChange={(e) => update({ tags: e.target.value })} />
              </label>
              <label className="field">
                {t('editor.lines')}
                <select className="select" value={song.linesPerSlide} onChange={(e) => update({ linesPerSlide: Number(e.target.value) })}>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                  <option value={6}>6</option>
                  <option value={0}>{t('editor.whole')}</option>
                </select>
              </label>
            </>
          ) : null}
        </div>

        <div className="split">
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 14, flex: 1 }}>{t('editor.lyrics')}</h2>
              <button className="btn blue" onClick={cleanUp}>
                {t('editor.clean')}
              </button>
            </div>
            <div className="hint">{t('editor.cleanHint')}</div>
            {cleanNote ? <div className="saved">{cleanNote}</div> : null}
            <textarea
              ref={lyricsRef}
              className="textarea"
              aria-label={t('editor.lyrics')}
              style={{ minHeight: 420, flex: 1 }}
              value={song.lyrics}
              placeholder={'[Verse 1]\nAmazing grace! How sweet the sound\nThat saved a wretch like me!\n\n[Chorus]\n...'}
              onChange={(e) => update({ lyrics: e.target.value })}
            />
          </section>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pro ? (
              <>
                <h2 style={{ margin: 0, fontSize: 14 }}>{t('editor.orderTitle')}</h2>
                <div className="hint">{t('editor.orderHint')}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {sections.map((s) => (
                    <button
                      key={s.code}
                      className={`chip ${s.code.startsWith('C') ? 'c' : ''}`}
                      style={{ border: 'none', padding: '6px 11px', fontSize: 13 }}
                      title={s.label}
                      onClick={() => update({ arrangement: (song.arrangement + ' ' + s.code).trim() })}
                    >
                      + {s.code}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    aria-label={t('editor.orderTitle')}
                    value={song.arrangement}
                    placeholder={sections.map((s) => s.code).join(' ') || 'V1 C V2 C'}
                    onChange={(e) => update({ arrangement: e.target.value })}
                  />
                  <button className="btn" onClick={() => update({ arrangement: '' })} disabled={!song.arrangement}>
                    {t('editor.reset')}
                  </button>
                </div>
              </>
            ) : null}
            <h2 style={{ margin: pro ? '8px 0 0' : 0, fontSize: 14 }}>{t('editor.preview', { n: slides.length })}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {slides.slice(0, 12).map((s, i) => (
                <div key={i}>
                  <div style={{ borderRadius: 5, overflow: 'hidden', lineHeight: 0 }}>
                    <SlideView slide={{ kind: 'song', text: s.text }} theme={theme} backgroundUrl={bg} logo={logoFrame} stage={stage} fit />
                  </div>
                  <div className="hint" style={{ paddingTop: 4 }}>
                    {s.code}
                    {s.parts > 1 ? ` · ${s.part}/${s.parts}` : ''}
                  </div>
                </div>
              ))}
            </div>
            {slides.length > 12 ? <div className="hint">{t('editor.more', { n: slides.length - 12 })}</div> : null}
          </section>
        </div>
      </div>
    </div>
  )
}
