// "Press your clicker": works out what a button on a presentation clicker does
// in Zamar, and gives a button Zamar does not know yet to next, back or blank.
// Clickers are keyboards as far as the computer can tell: most send Page Down
// and Page Up, some send arrows, and the blank button sends B or a full stop.

import { actionFor, assignKey, checkKey, SLIDE_NUMBER_KEYS, type KeyProblem, type ShortcutAction, type ShortcutMap } from '../shortcuts'

/** The three things a clicker is for. */
export type ClickerJob = 'next' | 'prev' | 'black'
export const CLICKER_JOBS: ClickerJob[] = ['next', 'prev', 'black']

export interface ClickerPress {
  key: string
  /** What Zamar does with it today, or null when nothing. */
  action: ShortcutAction | null
  /** 1 to 9: jumps to that slide; cannot be changed. */
  slideNumber: boolean
  /** Can be given to next, back or blank. */
  canSet: boolean
}

export function readPress(map: ShortcutMap, key: string): ClickerPress {
  const slideNumber = SLIDE_NUMBER_KEYS.includes(key)
  const action = slideNumber ? null : actionFor(map, key)
  return { key, action, slideNumber, canSet: !slideNumber && checkKey('next', key) === null }
}

/** Which of the clicker's jobs have been seen working in this test. */
export function jobsSeen(presses: ClickerPress[]): Record<ClickerJob, boolean> {
  const has = (j: ClickerJob) => presses.some((p) => p.action === j)
  return { next: has('next'), prev: has('prev'), black: has('black') }
}

export interface ClickerSet {
  map: ShortcutMap
  problem: KeyProblem | 'onlyKey' | null
  /** The action that used the button before, if any. */
  tookFrom: ShortcutAction | null
}

/** Give a button to one of the clicker's jobs, keeping the keys that job already has. */
export function giveButtonTo(map: ShortcutMap, job: ClickerJob, key: string): ClickerSet {
  if (map[job]?.includes(key)) return { map, problem: null, tookFrom: null }
  return assignKey(map, job, key)
}
