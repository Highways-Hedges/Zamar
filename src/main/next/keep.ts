// Piece D, "Safety and files": Convert to MP4, Back up now, copy a backup to a USB stick, bring back one song, the pre-service check on a timer.
// Main-process side. Only this piece edits this file; bigger parts go in
// files beside it named keep-*.ts. Its channels start with "keep2:".
import type { V1Parts } from '../v1'

export function setupKeep(_p: V1Parts): { stop(): void } {
  return { stop() {} }
}
