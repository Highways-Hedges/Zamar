// Piece C, "Singers' screen and fonts": second and third Bible versions on the singers' screen, the Urdu Nastaliq font, a script preview in the font picker.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named stage-*.ts. Its channels start with "stage2:".
import { ipcMain } from 'electron'
import type { V1Parts } from '../v1'
import { gatedHandle } from '../later/gate'
import { scanSystemFonts, type SystemFont } from './stage-fonts'

export function setupStage(_p: V1Parts): { stop(): void } {
  // The computer's fonts are read once, the first time the font picker asks.
  let fonts: Promise<SystemFont[]> | null = null
  gatedHandle('stage2:fonts', (_e, again?: boolean) => {
    if (!fonts || again) fonts = scanSystemFonts().catch(() => [])
    return fonts
  })
  return {
    stop() {
      ipcMain.removeHandler('stage2:fonts')
    }
  }
}
