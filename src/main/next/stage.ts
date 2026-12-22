// Piece C, "Singers' screen and fonts": second and third Bible versions on the singers' screen, the Urdu Nastaliq font, a script preview in the font picker.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named stage-*.ts. Its channels start with "stage2:".
import type { V1Parts } from '../v1'

export function setupStage(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
