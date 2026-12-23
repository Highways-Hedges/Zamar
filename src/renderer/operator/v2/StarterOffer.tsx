// The gentle offer of the free starter pack in the Media tab: a card when the
// list is empty, a single line while some of the pack is not added yet, and
// nothing once it is all in (or the person said "Not now").

import { useEffect, useState } from 'react'
import type { MediaInfo } from '../../../shared/types'
import { STARTER_PACK, type StarterStatus } from '../../../shared/v2/starter'
import { useUi } from '../ui'

const DISMISSED = 'zamar.starter.dismissed'

interface Props {
  /** The media list is empty (and no search is typed). */
  empty: boolean
  version: number
  onAdded(added: MediaInfo[]): void
}

export function StarterOffer({ empty, version, onAdded }: Props) {
  const { t } = useUi()
  const [status, setStatus] = useState<StarterStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) === '1')

  useEffect(() => {
    let stale = false
    window.zamar.v2.starter
      .status()
      .then((s) => !stale && setStatus(s))
      .catch(() => undefined)
    return () => {
      stale = true
    }
  }, [version])

  async function add() {
    setBusy(true)
    try {
      const r = await window.zamar.v2.starter.add()
      setNote(r.added ? t('starter.addedN', { n: r.added }) : t('starter.already'))
      setStatus((s) => (s ? { ...s, added: s.total } : s))
      if (r.items.length) onAdded(r.items)
    } finally {
      setBusy(false)
    }
  }

  if (note) {
    return (
      <div className="hint" role="status" style={{ color: 'var(--ok, #7BD88F)' }}>
        {note} {t('starter.tip')}
      </div>
    )
  }
  if (!status || !status.available || status.added >= status.total) return null
  if (dismissed && !empty) return null

  if (empty || status.added === 0) {
    return (
      <div style={{ border: '1px solid var(--line2)', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--raised)' }}>
        <div style={{ fontWeight: 700 }}>{t('starter.offerTitle')}</div>
        <div className="hint" style={{ lineHeight: 1.45 }}>
          {t('starter.offerBody', { n: STARTER_PACK.length })}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn primary" disabled={busy} onClick={() => void add()}>
            {busy ? t('starter.adding') : t('starter.add')}
          </button>
          {!empty ? (
            <button
              className="linkbtn"
              onClick={() => {
                localStorage.setItem(DISMISSED, '1')
                setDismissed(true)
              }}
            >
              {t('starter.later')}
            </button>
          ) : null}
        </div>
      </div>
    )
  }
  return (
    <button className="dashed" disabled={busy} onClick={() => void add()}>
      {busy ? t('starter.adding') : t('starter.addMissing', { n: status.total - status.added })}
    </button>
  )
}
