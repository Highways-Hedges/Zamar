// Piece B, "Editing and looks": undo and redo for the service list, find and replace in the song editor, an effect for one song or slide, an accent colour in the look.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named edit-*.ts. Its channels start with "edit2:".
import type { V1Parts } from '../v1'

export function setupEdit(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
