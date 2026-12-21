// The keyboard shortcut table and the new-version note, kept up to date for any screen.

import { useEffect, useState } from 'react'
import { resolveShortcuts, STANDARD_SHORTCUTS, keyLabel, type ShortcutAction, type ShortcutMap } from '../../../shared/shortcuts'
import type { UpdateStatus } from '../../../shared/system'

export const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

export function useShortcuts(): ShortcutMap {
  const [map, setMap] = useState<ShortcutMap>(STANDARD_SHORTCUTS)
  useEffect(() => {
    const api = window.zamar.system?.shortcuts
    if (!api) return
    void api.get().then((c) => setMap(resolveShortcuts(c)))
    return api.onChange((c) => setMap(resolveShortcuts(c)))
  }, [])
  return map
}

/** The first key (or the first `n` keys, joined with "or") of an action, as people read it. */
export function keysText(map: ShortcutMap, action: ShortcutAction, n = 1, or = 'or'): string {
  return (map[action] ?? [])
    .slice(0, n)
    .map((k) => keyLabel(k, isMac))
    .join(` ${or} `)
}

export function useUpdate(): UpdateStatus | null {
  const [s, set] = useState<UpdateStatus | null>(null)
  useEffect(() => {
    const api = window.zamar.system?.updates
    if (!api) return
    void api.get().then(set)
    return api.onChange(set)
  }, [])
  return s
}
