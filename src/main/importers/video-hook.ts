// Old-format videos (.wmv, .avi, .mpg…) found inside a PowerPoint file are
// made into MP4s as the file comes in. The converter itself belongs to
// "Safety and files" (src/main/next/keep.ts), which fills this in when Zamar
// starts; the importer only asks through here, so it can be tested without it.

import type { ConvertResult } from '../../shared/next/keep-logic'

export const videoHook: {
  /** Is the video tool (ffmpeg) on this computer? */
  ready: (() => boolean) | null
  /** Convert a video file anywhere on the computer; the MP4 lands in the media folder. The file itself is only read. */
  convert: ((input: string) => Promise<ConvertResult>) | null
} = { ready: null, convert: null }
