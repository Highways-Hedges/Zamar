// Settings for the "system" leftovers: keyboard shortcuts, the Zamar folder and
// backups, and new versions. Shown at the end of Settings; the new-version note
// itself sits at the top (UpdateNote).

import { useUi } from '../ui'
import { useUpdate } from './hooks'
import './system.css'
import { ShortcutsSection } from './KeysSection'
import { FolderSection } from './FolderSection'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const

export function SystemSettings() {
  return (
    <>
      <ShortcutsSection />
      <FolderSection />
      <UpdateSection />
    </>
  )
}

// ---------------------------------------------------------------- new versions

function UpdateSection() {
  const { t } = useUi()
  const s = useUpdate()
  if (!s) return null
  return (
    <>
      <h2 style={h2}>{t('sys.update.section')}</h2>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={s.on} onChange={(e) => void window.zamar.system.updates.setOn(e.target.checked)} />
        {t('sys.update.setting')}
      </label>
      <div className="hint">
        {t('sys.update.settingHint')} {t('sys.update.current', { current: s.current })}
      </div>
    </>
  )
}

/** The quiet note at the top of Settings when a newer Zamar is out. Never a pop-up. */
export function UpdateNote() {
  const { t } = useUi()
  const s = useUpdate()
  if (!s?.available) return null
  return (
    <div className="note" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span className="sys-dot" aria-hidden="true" />
      <span style={{ flex: '1 1 300px' }}>
        <strong>{t('sys.update.title')}</strong> {t('sys.update.body', { version: s.available.version, current: s.current })}
      </span>
      <button className="btn" onClick={() => void window.zamar.system.updates.open()}>
        {t('sys.update.get')} ↗
      </button>
      <button className="btn" onClick={() => void window.zamar.system.updates.dismiss()}>
        {t('sys.update.later')}
      </button>
    </div>
  )
}
