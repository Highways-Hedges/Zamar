// The livestream caption: Zamar's words with nothing behind them.
// It runs in two places: in Zamar's own livestream window, and inside a
// streaming program's "browser source", where the background is truly see-through.

import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ProjectorApi, ProjectorFrame } from '../../shared/types'
import { SlideView } from '../common/SlideView'
import '@fontsource-variable/inter'
import '../common/scriptFonts.css'

const COLOURS = { transparent: 'transparent', green: '#00B140', blue: '#0047BB', black: '#000000' } as const

/** Inside Zamar the frames come from the app; in a streaming program they come over the local web link. */
function listen(cb: (f: ProjectorFrame) => void): () => void {
  const app = (window as { zamarProjector?: ProjectorApi }).zamarProjector
  if (app) {
    const off = app.onFrame(cb)
    app.ready()
    return off
  }
  // EventSource reconnects by itself if Zamar is restarted.
  const source = new EventSource('/events')
  source.onmessage = (e) => {
    try {
      cb(JSON.parse(e.data) as ProjectorFrame)
    } catch {
      // not a frame
    }
  }
  return () => source.close()
}

function Stream() {
  const [frame, setFrame] = useState<ProjectorFrame | null>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useEffect(() => {
    const off = listen(setFrame)
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => {
      off()
      window.removeEventListener('resize', onResize)
    }
  }, [])
  const look = frame?.stream
  useEffect(() => {
    document.body.style.background = COLOURS[look?.background ?? 'transparent']
  }, [look?.background])
  if (!frame || !look || size.width === 0) return null
  return (
    <SlideView
      slide={frame.slide}
      theme={frame.theme}
      backgroundUrl={null}
      clear={frame.clear}
      logo={frame.logo}
      stage={size}
      media="still"
      transitions={frame.transitions}
      build={frame.build}
      layout={look.layout}
      bare={COLOURS[look.background]}
      band={look.band}
    />
  )
}

createRoot(document.getElementById('root')!).render(<Stream />)
