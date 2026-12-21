// The permission check every action passes through, next to the Sunday lock.
// Permissions (src/main/later/roles.ts) sets it; until then everything is allowed.

/** Returns an error text when the action is refused, or null when it may go ahead. */
export type Gate = (channel: string) => string | null

let gate: Gate = () => null

export function setGate(g: Gate): void {
  gate = g
}

export function checkGate(channel: string): string | null {
  return gate(channel)
}
