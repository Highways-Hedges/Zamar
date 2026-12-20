// Where the church logo sits on a slide, worked out once so the previews,
// the settings screen and the projector all agree.

import type { LogoSettings, SlideContent, StageSize } from './types'

export const LOGO_SIZE_PERCENT: Record<LogoSettings['size'], number> = { s: 7, m: 10, l: 14 }

export interface LogoBox {
  /** Logo height in stage pixels; the width follows the picture's shape. */
  height: number
  maxWidth: number
  marginX: number
  marginY: number
  horizontal: 'left' | 'center' | 'right'
  vertical: 'top' | 'bottom'
  opacity: number
  /** Space at the top or bottom of the slide that words must stay out of. */
  reserveTop: number
  reserveBottom: number
}

export function logoBox(logo: LogoSettings, stage: StageSize): LogoBox {
  const height = Math.round((stage.height * LOGO_SIZE_PERCENT[logo.size]) / 100)
  const marginX = Math.round(stage.width * 0.03)
  const marginY = Math.round(stage.height * 0.04)
  const vertical = logo.position[0] === 't' ? 'top' : 'bottom'
  const horizontal = logo.position[1] === 'l' ? 'left' : logo.position[1] === 'c' ? 'center' : 'right'
  const band = marginY + height + Math.round(marginY / 2)
  return {
    height,
    maxWidth: Math.round(stage.width * 0.3),
    marginX,
    marginY,
    horizontal,
    vertical,
    opacity: Math.max(0.2, Math.min(1, logo.opacity / 100)),
    reserveTop: vertical === 'top' ? band : 0,
    reserveBottom: vertical === 'bottom' ? band : 0
  }
}

/** Should the small corner logo show for this kind of content? */
export function logoShows(logo: LogoSettings, kind: SlideContent['kind'] | 'empty'): boolean {
  if (!logo.file || !logo.show) return false
  if (kind === 'song') return logo.onSongs
  if (kind === 'bible') return logo.onBible
  if (kind === 'image') return logo.onPictures
  if (kind === 'video') return logo.onVideos
  // Sound plays over an otherwise empty screen.
  return logo.onClear
}
