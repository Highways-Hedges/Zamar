// The NDI and camera state for the main window, kept up to date by the main process.

import { useEffect, useState } from 'react'
import type { NdiStatus } from '../../../shared/v2/ndi'

export function useNdiStatus(): [NdiStatus | null, (s: NdiStatus) => void] {
  const [status, setStatus] = useState<NdiStatus | null>(null)
  useEffect(() => {
    const api = window.zamar.v2?.ndi
    if (!api) return
    let alive = true
    api
      .status()
      .then((s) => alive && setStatus(s))
      .catch(() => undefined)
    const off = api.onStatus(setStatus)
    return () => {
      alive = false
      off()
    }
  }, [])
  return [status, setStatus]
}
