import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '../common/scriptFonts.css'
import './styles.css'
import './v1.css'
import { App } from './App'
import { setTranslation } from '../../shared/words'
import { isRightToLeft } from '../../shared/languages'
import { applyLook } from './V1Settings'

// The chosen language and look are set before the first screen is drawn.
const language = window.zamar.language.current
setTranslation(language?.words ?? null)
if (language) {
  document.documentElement.lang = language.code
  document.documentElement.dir = isRightToLeft(language.code) ? 'rtl' : 'ltr'
}
void window.zamar.look.get().then(applyLook)


createRoot(document.getElementById('root')!).render(<App />)
