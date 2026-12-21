// Version 2 additions to the main process (integrations), wired up in one place
// so index.ts only needs a few lines. Each feature lives in ./v2/<feature>.ts and
// gets the same parts; a feature that needs something more adds it to V2Parts.

import type { BrowserWindow, WebContentsView } from 'electron'
import type { LogoSettings, ProjectorFrame, Theme } from '../shared/types'
import type { Translate, UiMode } from '../shared/words'
import type { BibleStore } from './bibles'
import type { Library } from './library'
import type { LiveController } from './live'
import type { ProjectorManager } from './projector'
import type { Extras } from './extras'
import type { Safety } from './safety'
import { setupBackrow } from './v2/backrow'
import { setupControl } from './v2/control'
import { setupNdi } from './v2/ndi'
import { setupPco } from './v2/pco'
import { setupPreacher } from './v2/preacher'
import { setupStarter } from './v2/starter'
import { setupSync } from './v2/sync'

export type PageName = 'operator' | 'projector' | 'browser' | 'convert' | 'stage' | 'stream'

export interface V2Parts {
  lib: Library
  bibles: BibleStore
  live: LiveController
  projector: ProjectorManager
  extras: Extras
  safety: Safety
  theme(): Theme
  logo(): LogoSettings
  /** The frame the big screen draws now (live slide, theme, logo, overlays). */
  frame(): ProjectorFrame
  /** Simple or Pro, as the person chose it. */
  mode(): UiMode
  t: Translate
  /** Send to the main window. */
  broadcast(channel: string, payload: unknown): void
  /** The main window, for file dialogs. */
  window(): BrowserWindow | null
  /** Load one of Zamar's pages into a window. */
  loadPage(win: BrowserWindow | WebContentsView, page: PageName, query?: Record<string, string>): void
  /** The live slide's song, theme or media changed: rebuild it on screen. */
  refreshLive(): void
}

/** What a feature hands back. Every part is optional. */
export interface V2Feature {
  /** Simple, Pro or the language changed. */
  wordsChanged?(): void
  /** Zamar is closing. */
  stop?(): void | Promise<void>
  /** Extra fields for the big screen's frame (e.g. a test pattern). Call p.projector.send() when they change. */
  frame?(): Partial<ProjectorFrame>
}

export interface V2 {
  wordsChanged(): void
  stop(): void
  /** What the features add to the big screen's frame. */
  frame(): Partial<ProjectorFrame>
}

export function setupV2(p: V2Parts): V2 {
  const features: V2Feature[] = []
  const add = (name: string, setup: (p: V2Parts) => V2Feature) => {
    // One feature failing to start must never stop Zamar from opening on a Sunday.
    try {
      features.push(setup(p))
    } catch (e) {
      console.error(`Zamar: the ${name} feature could not start`, e)
    }
  }
  add('NDI', setupNdi)
  add('control', setupControl)
  add('Planning Center', setupPco)
  add('sharing', setupSync)
  add('preacher', setupPreacher)
  add('starter pack', setupStarter)
  add('back-row preview', setupBackrow)
  return {
    wordsChanged: () => features.forEach((f) => f.wordsChanged?.()),
    frame: () => {
      let out: Partial<ProjectorFrame> = {}
      for (const f of features) {
        try {
          if (f.frame) out = { ...out, ...f.frame() }
        } catch {
          // a feature's extra must never stop the slide from showing
        }
      }
      return out
    },
    stop: () => {
      for (const f of features) {
        try {
          void f.stop?.()
        } catch {
          // closing anyway
        }
      }
    }
  }
}
