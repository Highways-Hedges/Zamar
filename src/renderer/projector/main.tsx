import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ProjectorFrame } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import { StageOverlay } from '../common/StageOverlay'
import { TestPattern } from './TestPattern'
import { useCamera } from './camera'
import '@fontsource-variable/inter'

function Projector() {
  const [frame, setFrame] = useState<ProjectorFrame | null>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  const stutters = useRef(0)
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
  // Version 2: a live camera behind the words, when one is switched on.
  const camera = useCamera(frame?.camera)
  if (!frame) return null
  return (
    <div style={{ position: 'relative', width: size.width, height: size.height }}>
      <SlideView
        slide={frame.slide}
        theme={frame.theme}
        backgroundUrl={frame.backgroundUrl}
        black={frame.black}
        clear={frame.clear}
        logo={frame.logo}
        logoScreen={frame.logoScreen}
        stage={size}
        media="play"
        paused={frame.paused}
        restart={frame.restart}
        transitions={frame.transitions}
        build={frame.build}
        guardDim={frame.guardDim}
        camera={camera}
        // Two transitions in a row that could not keep up: ask for plain fades instead.
        onStutter={() => {
          if (++stutters.current === 2) window.zamarProjector.slow()
        }}
      />
      {/* Countdown and message, over whatever is showing. */}
      <StageOverlay overlay={frame.overlay} stage={size} hidden={frame.black} />
      {/* Version 2: a test pattern while setting up, over everything. */}
      {frame.testPattern ? <TestPattern id={frame.testPattern} /> : null}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Projector />)
