import { useEffect, useState } from 'react'
import type { LostFile } from '../../../shared/safety'
import type { WordKey } from '../../../shared/words'
import { useUi } from '../ui'
import { Modal } from './Modal'
import { errorText } from './store'

interface Props {
  onClose(): void
  /** Files came back: screens showing them should load again. */
  onChanged(): void
}

const ROLE_WORD: Record<Exclude<LostFile['role'], 'media' | 'slide'>, WordKey> = {
  background: 'lost.background',
  backgroundVideo: 'lost.backgroundVideo',
  logo: 'lost.logo'
}

/** Pictures, videos and sound whose files have gone, and ways to get them back. */
export function LostDialog({ onClose, onChanged }: Props) {
  const { t } = useUi()
  const [lost, setLost] = useState<LostFile[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    void window.zamar.safety.lost.list().then(setLost)
  }, [])

  async function search() {
    setBusy(true)
    setError('')
    setNote('')
    try {
      const r = await window.zamar.safety.lost.searchFolder()
      if (r) {
        setLost(r.left)
        setNote(t('lost.found', { found: r.found, n: r.lookedAt }))
        if (r.found) onChanged()
      }
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function replace(l: LostFile) {
    setError('')
    try {
      const left = await window.zamar.safety.lost.replace(l)
      if (left.length !== lost?.length) onChanged()
      setLost(left)
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Modal title={t('lost.title')} width={680} onClose={onClose}>
      {!lost ? null : !lost.length ? (
        <div className="checksummary ok">{t('lost.none')}</div>
      ) : (
        <>
          <p className="safetytext">{t('lost.explain')}</p>
          <div className="safetyrow">
            <button className="btn primary" disabled={busy} onClick={() => void search()}>
              {busy ? t('lost.searching') : t('lost.search')}
            </button>
          </div>
          <div className="hint">{t('lost.searchHint')}</div>
          <ul className="checklist">
            {lost.map((l) => (
              <li key={`${l.role}/${l.mediaId}/${l.presentationId}/${l.file}/${l.name}`} className="warn">
                <span className="mark" aria-hidden="true">
                  !
                </span>
                <span style={{ flex: 1, minWidth: 0 }} className="ellipsis">
                  {l.role === 'media' || l.role === 'slide' ? l.name : t(ROLE_WORD[l.role])}
                </span>
                <button className="btn" disabled={busy} onClick={() => void replace(l)}>
                  {t('lost.replace')}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {note ? <div className="saved">{note}</div> : null}
      {error ? (
        <div className="safetybad" role="alert">
          {error}
        </div>
      ) : null}
    </Modal>
  )
}
