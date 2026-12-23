// Under the operator's live copy of the big screen: a small warning when the
// words may be too small for the back row, and the back-row view of the slide.

import { useState } from 'react'
import type { LiveState, StageSize, Theme } from '../../../shared/types'
import { checkReadability } from '../../../shared/v2/backrow'
import { useUi } from '../ui'
import { useRoom } from './backrowHooks'
import { BackrowView } from './BackrowView'

export function BackrowLive({ live, theme, stage }: { live: LiveState; theme: Theme; stage: StageSize }) {
  const { t, logoFrame } = useUi()
  const room = useRoom()
  const [show, setShow] = useState(false)
  if (!room || !room.screenWidth || !room.backRow) return null
  const r = checkReadability(theme.maxFontSize, room, stage)
  const slide = live.item?.slides[live.index]?.content ?? null
  return (
    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {r.state === 'small' ? (
        <div className="hint" role="status" data-testid="backrow-warning" style={{ color: 'var(--bad)' }}>
          ⚠ {t('backrow.warn')}. {t('backrow.fix', { min: r.minPx })}
        </div>
      ) : null}
      <div>
        <button className="linkbtn" aria-pressed={show} onClick={() => setShow(!show)}>
          {show ? t('backrow.viewHide') : t('backrow.view')}
        </button>
      </div>
      {show ? (
        <>
          <BackrowView slide={slide} theme={theme} stage={stage} room={room} logo={logoFrame} black={live.black} clear={live.clear} logoScreen={live.logo} />
          <div className="hint">{t('backrow.viewHint')}</div>
        </>
      ) : null}
    </div>
  )
}
