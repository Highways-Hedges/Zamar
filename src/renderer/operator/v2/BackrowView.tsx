// A slide drawn at the size the back row sees it, from an arm's length.

import type { LogoFrame, SlideContent, StageSize, Theme } from '../../../shared/types'
import { backRowWidthPx, eyesightBlurPx, type RoomSettings } from '../../../shared/v2/backrow'
import { SlideView } from '../../common/SlideView'

interface Props {
  slide: SlideContent | null
  theme: Theme
  stage: StageSize
  room: RoomSettings
  logo?: LogoFrame | null
  black?: boolean
  clear?: boolean
  logoScreen?: boolean
}

export function BackrowView({ slide, theme, stage, room, logo, black, clear, logoScreen }: Props) {
  const width = backRowWidthPx(room)
  if (!width) return null
  const bg = theme.backgroundImage ? window.zamar.settings.mediaUrl(theme.backgroundImage) : null
  return (
    // A dim "wall" around the small picture, like the room around the screen.
    <div
      data-testid="backrow-view"
      style={{ background: '#2a2722', borderRadius: 8, padding: '28px 8px', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'hidden', lineHeight: 0 }}
    >
      <div style={{ filter: room.blur ? `blur(${eyesightBlurPx()}px)` : undefined, boxShadow: '0 0 12px rgba(0,0,0,0.6)' }}>
        <SlideView slide={slide} theme={theme} backgroundUrl={bg} logo={logo} black={black} clear={clear} logoScreen={logoScreen} stage={stage} displayWidth={width} media="still" />
      </div>
    </div>
  )
}
