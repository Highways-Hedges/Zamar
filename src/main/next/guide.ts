// Piece E, "Help and getting started": What's new, the clicker test, the tour for Pro screens, editing a translation inside Zamar.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named guide-*.ts. Its channels start with "guide2:".
import type { V1Parts } from '../v1'

export function setupGuide(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
