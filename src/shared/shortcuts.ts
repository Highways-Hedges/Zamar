// The keyboard shortcuts of the main window, in one table. App.tsx asks this
// table which action a key press means, the footer and the top buttons show
// the keys from it, and Settings lets a Pro change them (saved in the
// 'v1b.shortcuts' setting as changes from the standard keys).
//
// A key is written as a short text, e.g. "B", "Space", "ArrowRight", "Ctrl+F",
// "Ctrl+Shift+K" or "F1". "Ctrl" means Ctrl on Windows and Linux and Cmd on a Mac.

import type { WordKey } from './words'

export type ShortcutAction = 'next' | 'prev' | 'black' | 'clear' | 'clearBackground' | 'hideWords' | 'logo' | 'findSong' | 'findBible' | 'help'

export interface ShortcutDef {
  id: ShortcutAction
  /** The name of the action, from words-v1b-system.ts. */
  label: WordKey
  /**
   * 'live': only while nothing is being typed and no window is open, so single keys are fine.
   * 'anywhere': also while typing, so it needs Ctrl, Alt or a function key.
   */
  scope: 'live' | 'anywhere'
  keys: string[]
}

export const SHORTCUTS: ShortcutDef[] = [
  { id: 'next', label: 'sys.key.next', scope: 'live', keys: ['Space', 'ArrowRight', 'ArrowDown', 'PageDown'] },
  { id: 'prev', label: 'sys.key.prev', scope: 'live', keys: ['ArrowLeft', 'ArrowUp', 'PageUp'] },
  { id: 'black', label: 'sys.key.black', scope: 'live', keys: ['B', '.'] },
  { id: 'clear', label: 'sys.key.clear', scope: 'live', keys: ['C'] },
  { id: 'clearBackground', label: 'sys.key.clearBackground', scope: 'live', keys: ['G'] },
  { id: 'hideWords', label: 'sys.key.hideWords', scope: 'live', keys: ['Escape'] },
  { id: 'logo', label: 'sys.key.logo', scope: 'live', keys: ['L'] },
  { id: 'findSong', label: 'sys.key.findSong', scope: 'anywhere', keys: ['Ctrl+F'] },
  { id: 'findBible', label: 'sys.key.findBible', scope: 'anywhere', keys: ['Ctrl+B'] },
  { id: 'help', label: 'sys.key.help', scope: 'anywhere', keys: ['F1'] }
]

/** The actions and their keys: the standard ones with any saved changes on top. */
export type ShortcutMap = Record<ShortcutAction, string[]>
/** What is saved: only the actions whose keys were changed. */
export type ShortcutChanges = Partial<Record<ShortcutAction, string[]>>

export const STANDARD_SHORTCUTS: ShortcutMap = Object.fromEntries(SHORTCUTS.map((s) => [s.id, s.keys])) as ShortcutMap

/** Keys the window or the computer itself already uses: copy, paste, undo, quit, zoom… */
export const RESERVED_KEYS = new Set([
  'Ctrl+A', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+Q', 'Ctrl+W',
  'Ctrl+0', 'Ctrl+=', 'Ctrl+-', 'Ctrl++', 'Ctrl+Shift+=', 'Ctrl+Shift++', 'Ctrl+Shift+I', 'F11', 'Alt+F4', 'Ctrl+Tab', 'Ctrl+Shift+Tab'
])

/** Keys that can never be given to an action: they move around the window or are fixed. */
const NEVER = /^(Tab|Shift\+Tab|Enter|Control|Shift|Alt|Meta|CapsLock|ContextMenu|Dead|Unidentified|Process)$|(^|\+)(Control|Shift|Alt|Meta)$/

/** 1 to 9 jump to that slide and cannot be changed. */
export const SLIDE_NUMBER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

const NAMED: Record<string, string> = { ' ': 'Space', Spacebar: 'Space', Esc: 'Escape', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown', Del: 'Delete' }

export interface KeyPress {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}

/** One printable character, so Shift is already part of it (B or b, . or >). */
const printable = (k: string) => [...k].length === 1

/** The key text for a key press, e.g. "Ctrl+F", or "" for a lone Ctrl or Shift. */
export function keyOf(e: KeyPress): string {
  let k = NAMED[e.key] ?? e.key
  if (!k || /^(Control|Shift|Alt|Meta|AltGraph|OS)$/.test(k)) return ''
  if (printable(k)) k = k.toUpperCase()
  const ctrl = e.ctrlKey || e.metaKey
  const parts: string[] = []
  if (ctrl) parts.push('Ctrl')
  if (e.altKey) parts.push('Alt')
  // Shift only counts with keys it does not already change (Shift+F5, Ctrl+Shift+K), so B and Shift+B are the same.
  if (e.shiftKey && (!printable(k) || ctrl || e.altKey) && k !== 'Space') parts.push('Shift')
  parts.push(k)
  return parts.join('+')
}

/** Write a saved key the one way keyOf would, so "ctrl+f" and "Ctrl+F" are the same. */
export function normalKey(text: string): string {
  const { mods: bits, last: key } = splitKey(String(text ?? ''))
  const mods = new Set(bits.map((b) => b.toLowerCase()))
  return keyOf({
    key: key.length === 1 ? key : key.replace(/^space$/i, ' '),
    ctrlKey: mods.has('ctrl') || mods.has('cmd') || mods.has('control'),
    metaKey: mods.has('meta'),
    altKey: mods.has('alt') || mods.has('option'),
    shiftKey: mods.has('shift')
  })
}

/** Has Ctrl or Alt, or is a function key (F1–F24). */
export function hasModifier(key: string): boolean {
  return /^(Ctrl|Alt)\+/.test(key) || /(^|\+)F([1-9]|1\d|2[0-4])$/.test(key)
}

/** The standard keys with the saved changes on top. Bad saved keys are left out. */
export function resolveShortcuts(changes: ShortcutChanges | null | undefined): ShortcutMap {
  const out = { ...STANDARD_SHORTCUTS }
  if (!changes || typeof changes !== 'object') return out
  for (const def of SHORTCUTS) {
    const saved = changes[def.id]
    if (!Array.isArray(saved)) continue
    const keys = [...new Set(saved.map((k) => normalKey(String(k))).filter((k) => k && !checkKey(def.id, k)))]
    if (keys.length) out[def.id] = keys
  }
  return out
}

/** Only the actions that differ from the standard keys, for saving. */
export function shortcutChanges(map: ShortcutMap): ShortcutChanges {
  const out: ShortcutChanges = {}
  for (const def of SHORTCUTS) {
    const keys = map[def.id] ?? []
    if (keys.join('|') !== def.keys.join('|')) out[def.id] = keys
  }
  return out
}

/** Which action a key press means, or null. */
export function actionFor(map: ShortcutMap, key: string): ShortcutAction | null {
  if (!key) return null
  for (const def of SHORTCUTS) if (map[def.id]?.includes(key)) return def.id
  return null
}

export type KeyProblem = 'empty' | 'never' | 'reserved' | 'slideNumber' | 'needsModifier'

/** Why a key cannot be given to an action, or null when it can. */
export function checkKey(action: ShortcutAction, key: string): KeyProblem | null {
  const def = SHORTCUTS.find((s) => s.id === action)
  if (!key) return 'empty'
  if (NEVER.test(key)) return 'never'
  if (RESERVED_KEYS.has(key)) return 'reserved'
  if (SLIDE_NUMBER_KEYS.includes(key)) return 'slideNumber'
  // Typing a letter in the song search must never blank the screen, so keys that work while typing need Ctrl, Alt or F1–F12.
  if (def?.scope === 'anywhere' && !hasModifier(key)) return 'needsModifier'
  return null
}

/** The other action that already uses this key, if any. */
export function conflictFor(map: ShortcutMap, action: ShortcutAction, key: string): ShortcutAction | null {
  for (const def of SHORTCUTS) if (def.id !== action && map[def.id]?.includes(key)) return def.id
  return null
}

/** Every key used by more than one action, with those actions. */
export function findConflicts(map: ShortcutMap): { key: string; actions: ShortcutAction[] }[] {
  const by = new Map<string, ShortcutAction[]>()
  for (const def of SHORTCUTS) for (const k of map[def.id] ?? []) by.set(k, [...(by.get(k) ?? []), def.id])
  return [...by].filter(([, a]) => a.length > 1).map(([key, actions]) => ({ key, actions }))
}

/**
 * Give a key to an action. When another action had it, it is taken from that one
 * (unless that would leave it with no key at all, then nothing changes).
 * `replace` is the key being changed; without it the key is added.
 */
export function assignKey(map: ShortcutMap, action: ShortcutAction, key: string, replace?: string): { map: ShortcutMap; problem: KeyProblem | 'onlyKey' | null; tookFrom: ShortcutAction | null } {
  const problem = checkKey(action, key)
  if (problem) return { map, problem, tookFrom: null }
  const other = conflictFor(map, action, key)
  if (other && map[other].length === 1) return { map, problem: 'onlyKey', tookFrom: other }
  const next = { ...map }
  if (other) next[other] = next[other].filter((k) => k !== key)
  const cur = next[action].filter((k) => k !== key)
  const at = replace ? cur.indexOf(replace) : -1
  if (at >= 0) cur.splice(at, 1, key)
  else cur.push(key)
  next[action] = cur
  return { map: next, problem: null, tookFrom: other }
}

/** Take a key away from an action; the last key of an action stays. */
export function removeKey(map: ShortcutMap, action: ShortcutAction, key: string): ShortcutMap {
  if (map[action].length <= 1) return map
  return { ...map, [action]: map[action].filter((k) => k !== key) }
}

const ARROWS: Record<string, string> = { ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', PageDown: 'Page Down', PageUp: 'Page Up', Escape: 'Esc' }

/** A key as people read it: "→", "Ctrl+F", or "⌘F" on a Mac. */
export function keyLabel(key: string, mac = false): string {
  const { mods, last: raw } = splitKey(key)
  const last = ARROWS[raw] ?? raw
  if (mac) {
    const sym: Record<string, string> = { Ctrl: '⌘', Alt: '⌥', Shift: '⇧' }
    return mods.map((b) => sym[b] ?? b).join('') + last
  }
  return [...mods, last].join('+')
}

/** "Ctrl+Shift+K" → Ctrl, Shift and K; "Ctrl++" → Ctrl and +. */
function splitKey(key: string): { mods: string[]; last: string } {
  if (key === '+' || key.endsWith('++')) return { mods: key.slice(0, -1).split('+').filter(Boolean), last: '+' }
  const bits = key.split('+')
  const last = bits.pop() ?? ''
  return { mods: bits, last }
}
