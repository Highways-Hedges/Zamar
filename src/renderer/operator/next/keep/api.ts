// Piece D's calls to the main process, with their types in one place.
import type { ToolStatus } from '../../../../shared/later/record-logic'
import type {
  AddVideosResult,
  BackupSizes,
  BackupSongList,
  CheckSchedule,
  ConvertProgress,
  ConvertResult,
  ConvertTarget,
  DriveInfo,
  DueCheck,
  OldVideo,
  SongRestoreResult,
  UsbCopyResult,
  UsbProgress,
  UsbUseResult
} from '../../../../shared/next/keep-logic'

const call = <T,>(channel: string, ...args: unknown[]) => window.zamar.next.call(`keep2:${channel}`, ...args) as Promise<T>
const on = <T,>(channel: string, cb: (payload: T) => void) => window.zamar.next.on(`keep2:${channel}`, cb as (payload: unknown) => void)

export const keep = {
  convert: {
    tool: () => call<ToolStatus>('convert:tool'),
    getTool: () => call<ToolStatus>('convert:getTool'),
    onTool: (cb: (s: ToolStatus) => void) => on('convert:tool', cb),
    list: () => call<OldVideo[]>('convert:list'),
    state: () => call<ConvertProgress | null>('convert:state'),
    /** Choose old videos on the computer; each is converted and added as an MP4. */
    add: () => call<AddVideosResult>('convert:add'),
    run: (target: ConvertTarget) => call<ConvertResult>('convert:run', target),
    cancel: () => call<void>('convert:cancel'),
    onProgress: (cb: (p: ConvertProgress | null) => void) => on('convert:progress', cb)
  },
  backup: {
    now: () => call<string>('backup:now'),
    sizes: () => call<BackupSizes>('backup:sizes')
  },
  usb: {
    drives: () => call<DriveInfo[]>('usb:drives'),
    /** `drive` null asks the person to choose a folder. */
    copy: (drive: string | null, withMedia: boolean) => call<UsbCopyResult>('usb:copy', drive, withMedia),
    onProgress: (cb: (p: UsbProgress) => void) => on('usb:progress', cb),
    use: () => call<UsbUseResult>('usb:use')
  },
  song: {
    list: (file: string) => call<BackupSongList | null>('song:list', file),
    restore: (file: string, songId: number) => call<SongRestoreResult>('song:restore', file, songId)
  },
  check: {
    schedule: () => call<CheckSchedule>('check:schedule'),
    setSchedule: (s: Pick<CheckSchedule, 'on' | 'times'>) => call<CheckSchedule>('check:setSchedule', s),
    due: () => call<(DueCheck & { serviceId: number | null }) | null>('check:due'),
    done: (key: string) => call<void>('check:done', key)
  }
}
