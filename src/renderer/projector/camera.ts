// Version 2: the live camera behind the words on the big screen.
// Opens the chosen camera (pictures only, never sound). If it cannot be opened or is
// unplugged, the normal background comes back at once and Zamar keeps trying quietly,
// so plugging it back in is enough.

import { useEffect, useState } from 'react'
import type { ProjectorApi } from '../../shared/types'
import type { CameraFrame, CameraState } from '../../shared/v2/ndi'

const report = (s: CameraState) => {
  try {
    ;(window as { zamarProjector?: ProjectorApi }).zamarProjector?.camera?.(s)
  } catch {
    // nothing to tell
  }
}

const stopAll = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop())

async function openCamera(deviceId: string, label: string): Promise<MediaStream> {
  const video = (id: string): MediaStreamConstraints => ({
    audio: false,
    video: { deviceId: { exact: id }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }
  })
  try {
    return await navigator.mediaDevices.getUserMedia(video(deviceId))
  } catch (e) {
    // The id can change (another USB port, another computer): find the camera by its name.
    if (!label) throw e
    const all = await navigator.mediaDevices.enumerateDevices()
    const same = all.find((d) => d.kind === 'videoinput' && d.label === label && d.deviceId !== deviceId)
    if (!same) throw e
    return navigator.mediaDevices.getUserMedia(video(same.deviceId))
  }
}

export function useCamera(want: CameraFrame | null | undefined): { stream: MediaStream; dim: number } | null {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const id = want?.deviceId ?? ''
  const label = want?.label ?? ''
  useEffect(() => {
    if (!id || !navigator.mediaDevices) {
      report('off')
      return
    }
    let gone = false
    let current: MediaStream | null = null
    let retry: ReturnType<typeof setTimeout> | null = null
    const again = (ms: number) => {
      if (!gone && !retry) retry = setTimeout(() => ((retry = null), void open()), ms)
    }
    const lost = () => {
      stopAll(current)
      current = null
      setStream(null)
      report('failed')
      again(3000)
    }
    const open = async () => {
      try {
        const s = await openCamera(id, label)
        if (gone) return stopAll(s)
        current = s
        s.getVideoTracks().forEach((t) => t.addEventListener('ended', lost))
        setStream(s)
        report('ok')
      } catch {
        if (gone) return
        setStream(null)
        report('failed')
        again(5000)
      }
    }
    // A camera plugged in: try at once instead of waiting.
    const plugged = () => {
      if (!current && retry) {
        clearTimeout(retry)
        retry = null
        void open()
      }
    }
    navigator.mediaDevices.addEventListener('devicechange', plugged)
    void open()
    return () => {
      gone = true
      if (retry) clearTimeout(retry)
      navigator.mediaDevices.removeEventListener('devicechange', plugged)
      stopAll(current)
      setStream(null)
    }
  }, [id, label])
  return stream && want ? { stream, dim: want.dim } : null
}
