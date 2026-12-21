// A small typed client for the record: channels, and hooks the screens share.

import { useEffect, useState } from 'react'
import type { RecordSettings, RecordSetup, RecordStatus, ToolStatus } from '../../../../shared/later/record-logic'

const call = <T>(channel: string, ...args: unknown[]) => window.zamar.later.call<T>(channel, ...args)
const on = <T>(channel: string, cb: (v: T) => void) => window.zamar.later.on<T>(channel, cb)

export const recordApi = {
  status: () => call<RecordStatus>('record:status'),
  config: () => call<RecordSetup>('record:config'),
  start: () => call<RecordStatus>('record:start'),
  stop: () => call<RecordStatus>('record:stop'),
  goLive: () => call<RecordStatus>('record:goLive'),
  endLive: () => call<RecordStatus>('record:endLive'),
  dismiss: () => call<void>('record:dismiss'),
  openFolder: () => call<void>('record:openFolder'),
  // set-up: refused while the Sunday lock is on
  save: (patch: Partial<RecordSettings>) => call<RecordSetup>('record:save', patch),
  chooseFolder: () => call<RecordSetup>('record:chooseFolder'),
  saveKey: (key: string) => call<RecordSetup>('record:saveKey', key),
  removeKey: () => call<RecordSetup>('record:removeKey'),
  setupTool: () => call<RecordSetup>('record:setupTool'),
  onStatus: (cb: (s: RecordStatus) => void) => on('record:status', cb),
  onLevel: (cb: (n: number) => void) => on('record:level', cb),
  onTool: (cb: (s: ToolStatus) => void) => on('record:tool', cb)
}

export function useRecordStatus(): RecordStatus | null {
  const [s, set] = useState<RecordStatus | null>(null)
  useEffect(() => {
    void recordApi.status().then(set)
    return recordApi.onStatus(set)
  }, [])
  return s
}

/** An error code from the main process ("noKey"), without Electron's wrapping. */
export function errorCode(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').trim()
}

/** Codes the main process uses that have their own words. */
export const KNOWN_PROBLEMS = new Set([
  'noSpace',
  'diskFull',
  'folder',
  'camera',
  'sound',
  'picture',
  'format',
  'timeout',
  'failed',
  'crashed',
  'restarted',
  'write',
  'cameraFallback',
  'soundFallback',
  'noKey',
  'noTool',
  'badKey',
  'badUrl'
])
