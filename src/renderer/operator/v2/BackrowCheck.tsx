// The back-row check next to the text size in Settings: is the size big enough
// for the farthest seat?

import type { StageSize, Theme } from '../../../shared/types'
import { checkReadability } from '../../../shared/v2/backrow'
import { useUi } from '../ui'
import { useRoom } from './backrowHooks'

export function BackrowCheck({ theme, stage }: { theme: Theme; stage: StageSize }) {
  const { t } = useUi()
  const room = useRoom()
  if (!room) return null
  const r = checkReadability(theme.maxFontSize, room, stage)
  if (r.state === 'unknown') return <div className="hint">{t('backrow.needRoom')}</div>
  const colour = r.state === 'ok' ? 'var(--ok)' : r.state === 'tight' ? 'var(--chorus)' : 'var(--bad)'
  const text =
    r.state === 'ok' ? t('backrow.ok', { cm: r.letterCm }) : r.state === 'tight' ? t('backrow.tight', { good: r.goodPx }) : t('backrow.small', { min: r.minPx, good: r.goodPx })
  return (
    <div className="hint" role="status" data-backrow={r.state} style={{ color: colour, lineHeight: 1.45 }}>
      {r.state === 'ok' ? '✓ ' : '⚠ '}
      {text}
      {/* The size slider stops at 140. */}
      {r.state !== 'ok' && r.goodPx > 140 ? ' ' + t('backrow.bigger') : null}
    </div>
  )
}
