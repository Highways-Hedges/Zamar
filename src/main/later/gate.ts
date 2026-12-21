// The permission check every action passes through, next to the Sunday lock.
// Permissions (src/main/later/roles.ts) sets it; until then everything is allowed.

import { ipcMain, type IpcMainInvokeEvent } from 'electron'

/** Returns an error text when the action is refused, or null when it may go ahead. */
export type Gate = (channel: string) => string | null

let gate: Gate = () => null

export function setGate(g: Gate): void {
  gate = g
}

export function checkGate(channel: string): string | null {
  return gate(channel)
}

/**
 * For actions registered straight on ipcMain (not through the Sunday lock's
 * handle): the same permission check, without the lock, which these do themselves.
 */
export function gatedHandle(channel: string, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown): void {
  ipcMain.handle(channel, (e, ...args) => {
    const refused = checkGate(channel)
    if (refused) throw new Error(refused)
    return fn(e, ...args)
  })
}
