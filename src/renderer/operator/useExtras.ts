import { useEffect, useState } from 'react'
import type { ContrastReport } from '../../shared/types'
import { DEFAULT_TRANSITIONS, type TransitionSettings } from '../../shared/transitions'

/** The church's chosen transitions, kept up to date. */
export function useTransitions(): [TransitionSettings, (t: TransitionSettings) => void] {
  const [tr, setTr] = useState<TransitionSettings>(DEFAULT_TRANSITIONS)
  useEffect(() => {
    void window.zamar.transitions.get().then(setTr)
    return window.zamar.transitions.onChange(setTr)
  }, [])
  const save = (t: TransitionSettings) => {
    setTr(t)
    void window.zamar.transitions.set(t).then(setTr)
  }
  return [tr, save]
}

/** True once this computer could not keep up and Zamar switched to plain fades. */
export function useSlow(): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    void window.zamar.transitions.slow().then(setSlow)
    return window.zamar.transitions.onSlow(setSlow)
  }, [])
  return slow
}

/** Whether the words can be read on the background, and the darkening Zamar adds. */
export function useContrast(): ContrastReport {
  const [c, setC] = useState<ContrastReport>({ ratio: null, state: 'unknown', guardDim: 0 })
  useEffect(() => {
    void window.zamar.outputs.contrast().then(setC)
    return window.zamar.outputs.onContrast(setC)
  }, [])
  return c
}
