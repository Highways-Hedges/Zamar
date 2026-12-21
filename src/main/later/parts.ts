// What the "later" features get from the rest of Zamar.

import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import type { LogoSettings, ProjectorFrame, Theme } from '../../shared/types'
import type { Translate } from '../../shared/words'
import type { BibleStore } from '../bibles'
import type { Library } from '../library'
import type { LiveController } from '../live'
import type { ProjectorManager } from '../projector'
import type { Extras } from '../extras'

export type Handler = (e: IpcMainInvokeEvent, ...args: any[]) => unknown

export interface LaterParts {
  lib: Library
  bibles: BibleStore
  live: LiveController
  projector: ProjectorManager
  extras: Extras
  theme(): Theme
  logo(): LogoSettings
  /** What the big screen shows now. */
  frame(): ProjectorFrame
  t: Translate
  /** Register an action the operator window calls: goes through the Sunday lock and the permission check. */
  handle(channel: string, fn: Handler): void
  /** Send to the main window. */
  broadcast(channel: string, payload: unknown): void
  /** The main window. */
  window(): BrowserWindow | null
  /** The look or logo setting moved (e.g. this computer's campus changed): redraw every screen. */
  lookChanged(): void
  /** Load one of Zamar's own pages into a window. */
  loadPage(win: BrowserWindow, page: string, query?: Record<string, string>): void
}

export interface LaterFeature {
  stop(): void
}
