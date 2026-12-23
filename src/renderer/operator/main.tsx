import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '../common/scriptFonts.css'
import './styles.css'
import './v1.css'
import './look.css'
import { App } from './App'
import { setTranslation } from '../../shared/words'
import { isRightToLeft } from '../../shared/languages'
import { applyLook } from './V1Settings'
import { startMidiControl } from './v2/controlMidi'

// The chosen language and look are set before the first screen is drawn.
const language = window.zamar.language.current
setTranslation(language?.words ?? null)
if (language) {
  document.documentElement.lang = language.code
  document.documentElement.dir = isRightToLeft(language.code) ? 'rtl' : 'ltr'
}
applyLook(window.zamar.look.shown())
window.zamar.look.onShown(applyLook)
// MIDI pads and pedals (version 2): listens only when turned on in Settings.
startMidiControl()


createRoot(document.getElementById('root')!).render(<App />)
