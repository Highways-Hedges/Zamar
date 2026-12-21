import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ProjectorFrame } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import { StageOverlay } from '../common/StageOverlay'
import { SpanPicture, useVideoClock } from './span'
import { TestPattern } from './TestPattern'
import { useCamera } from './camera'
import '@fontsource-variable/inter'
import '../common/scriptFonts.css'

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
  // Joined screens: every window keeps its video copy on one shared clock.
  useVideoClock(frame?.span?.clock)
  // Version 2: a live camera behind the words, when one is switched on.
  const camera = useCamera(frame?.camera)
  if (!frame) return null
  const span = frame.span
  // Joined screens: only one window plays the sound, and only it reports a struggling transition.
  const lead = !span || span.lead
  if (span?.tile) {
    const tile = span.tile
    const box = tile.words[0] ?? { x: 0, y: 0, ...tile.canvas }
    return (
      <>
      <SpanPicture frame={frame} tile={tile} win={size}>
        <div style={{ position: 'relative', width: tile.canvas.width, height: tile.canvas.height }}>
          <SlideView
            slide={frame.slide}
            theme={frame.theme}
            backgroundUrl={frame.backgroundUrl}
            black={frame.black}
            clear={frame.clear}
            logo={frame.logo}
            logoScreen={frame.logoScreen}
            stage={tile.canvas}
            wordsBoxes={tile.words}
            camera={camera}
            media={lead ? 'play' : 'mirror'}
            paused={frame.paused}
            restart={frame.restart}
            transitions={frame.transitions}
            build={frame.build}
            guardDim={frame.guardDim}
            onStutter={() => {
              if (lead && ++stutters.current === 2) window.zamarProjector.slow()
            }}
          />
          <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height }}>
            <StageOverlay overlay={frame.overlay} stage={box} hidden={frame.black} />
          </div>
        </div>
      </SpanPicture>
      {/* Version 2: a test pattern while setting up, over this screen. */}
      {frame.testPattern ? <TestPattern id={frame.testPattern} /> : null}
      </>
    )
  }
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
        media={lead ? 'play' : 'mirror'}
        paused={frame.paused}
        restart={frame.restart}
        transitions={frame.transitions}
        build={frame.build}
        guardDim={frame.guardDim}
        camera={camera}
        // Two transitions in a row that could not keep up: ask for plain fades instead.
        onStutter={() => {
          if (lead && ++stutters.current === 2) window.zamarProjector.slow()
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
