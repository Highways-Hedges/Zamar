// Piece A, "Bringing things in": service lists from OpenLP, FreeShow and ProPresenter; Bible passages and backgrounds from EasyWorship and ProPresenter; more SWORD verse numberings.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named bring-*.ts. Its channels start with "bring2:".
import type { V1Parts } from '../v1'

export function setupBring(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
