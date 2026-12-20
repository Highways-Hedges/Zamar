import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ProjectorFrame } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import { StageOverlay } from '../common/StageOverlay'
import '@fontsource-variable/inter'

function Projector() {
  const [frame, setFrame] = useState<ProjectorFrame | null>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useEffect(() => {
    const off = window.zamarProjector.onFrame(setFrame)
    window.zamarProjector.ready()
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => {
      off()
      window.removeEventListener('resize', onResize)
    }
  }, [])
  if (!frame) return null
  return (
    <div style={{ position: 'relative', width: size.width, height: size.height }}>
      <SlideView slide={frame.slide} theme={frame.theme} backgroundUrl={frame.backgroundUrl} black={frame.black} clear={frame.clear} logo={frame.logo} logoScreen={frame.logoScreen} stage={size} media="play" paused={frame.paused} restart={frame.restart} />
      {/* Countdown and message, over whatever is showing. */}
      <StageOverlay overlay={frame.overlay} stage={size} hidden={frame.black} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Projector />)
