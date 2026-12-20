import { createContext, useContext } from 'react'
import type { LogoFrame, LogoSettings } from '../../shared/types'
import { DEFAULT_LOGO } from '../../shared/types'
import { word, type Translate, type UiMode } from '../../shared/words'

export interface Ui {
  mode: UiMode
  /** True when every feature and the usual terms are shown. */
  pro: boolean
  /** The word for a key, in simple or pro wording. */
  t: Translate
  logo: LogoSettings
  /** The logo ready to draw on a slide, or null when none was added. */
  logoFrame: LogoFrame | null
}

export function makeUi(mode: UiMode, logo: LogoSettings): Ui {
  return {
    mode,
    pro: mode === 'pro',
    t: (key, vars) => word(mode, key, vars),
    logo,
    logoFrame: logo.file ? { url: window.zamar.settings.mediaUrl(logo.file), settings: logo } : null
  }
}

const UiContext = createContext<Ui>({ mode: 'simple', pro: false, t: (key, vars) => word('simple', key, vars), logo: DEFAULT_LOGO, logoFrame: null })

export const UiProvider = UiContext.Provider

export function useUi(): Ui {
  return useContext(UiContext)
}
