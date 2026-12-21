import { useState } from 'react'
import type { ServiceOpenResult, ServiceSaveResult } from '../../../shared/safety'
import { useUi } from '../ui'
import { Modal } from './Modal'
import { errorText } from './store'

export type FileNote = { kind: 'saved'; result: ServiceSaveResult } | { kind: 'opened'; result: ServiceOpenResult } | { kind: 'error'; message: string }

/** What happened after saving or opening a service file. */
export function FileDialog({ note, onClose }: { note: FileNote; onClose(): void }) {
  const { t } = useUi()
  const [look, setLook] = useState<'offer' | 'done' | string>('offer')
  if (note.kind === 'error') {
    return (
      <Modal title={t('file.kind')} onClose={onClose}>
        <div className="safetybad" role="alert">
          {note.message}
        </div>
      </Modal>
    )
  }
  if (note.kind === 'saved') {
    const r = note.result
    return (
      <Modal title={t('file.savedTitle')} onClose={onClose}>
        <p className="safetytext">{t('file.saved', { n: r.items, file: r.file })}</p>
        {r.skipped.length ? <div className="safetywarn">{t('file.skipped', { titles: r.skipped.join(', ') })}</div> : null}
        {r.fontsPacked?.length ? <div className="hint">{t('file.fontsPacked', { fonts: r.fontsPacked.join(', ') })}</div> : null}
        {r.fontsNotAllowed?.length ? <div className="safetywarn">{t('file.fontsNotAllowed', { fonts: r.fontsNotAllowed.join(', ') })}</div> : null}
      </Modal>
    )
  }
  const r = note.result
  return (
    <Modal title={t('file.openedTitle')} onClose={onClose}>
      <p className="safetytext">{t('file.opened', { name: r.name, n: r.items })}</p>
      {r.songsAdded ? <div className="hint">{t('file.songsAdded', { n: r.songsAdded })}</div> : null}
      {r.mediaAdded ? <div className="hint">{t('file.mediaAdded', { n: r.mediaAdded })}</div> : null}
      {r.slidesAdded ? <div className="hint">{t('file.slidesAdded', { n: r.slidesAdded })}</div> : null}
      {r.biblesFromFile?.length ? <div className="hint">{t('file.biblesFromFile', { bibles: r.biblesFromFile.join(', ') })}</div> : null}
      {r.fontsAdded?.length ? <div className="hint">{t('file.fontsAdded', { fonts: r.fontsAdded.join(', ') })}</div> : null}
      {r.biblesMissing.length ? <div className="safetywarn">{t('file.biblesMissing', { bibles: r.biblesMissing.join(', ') })}</div> : null}
      {r.skipped.length ? <div className="safetywarn">{t('file.skipped', { titles: r.skipped.join(', ') })}</div> : null}
      {r.hasLook && look === 'offer' ? (
        <div className="safetyrow">
          <button
            className="btn"
            onClick={async () => {
              try {
                await window.zamar.safety.serviceFile.useLook(r.lookToken)
                setLook('done')
              } catch (e) {
                setLook(errorText(e))
              }
            }}
          >
            {t('file.useLook')}
          </button>
        </div>
      ) : look === 'done' ? (
        <div className="saved">{t('file.lookUsed')}</div>
      ) : look !== 'offer' ? (
        <div className="safetybad" role="alert">
          {look}
        </div>
      ) : null}
    </Modal>
  )
}
