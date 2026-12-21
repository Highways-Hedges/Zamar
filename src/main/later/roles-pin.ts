// PINs and the recovery code, hashed the same way as the Sunday lock's PIN
// (src/main/safety/lock.ts): scrypt with a random salt, compared in constant time.

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { validPin } from '../../shared/safety'
import { makeRecoveryCode, normalRecoveryCode } from '../../shared/later/roles-rules'

export interface Hashed {
  salt: string
  hash: string
}

function hashWith(secret: string, salt: string): string {
  return scryptSync(secret, Buffer.from(salt, 'hex'), 32).toString('hex')
}

function matches(secret: string, saved: Hashed): boolean {
  if (!saved.salt || !saved.hash) return false
  const a = Buffer.from(hashWith(secret, saved.salt), 'hex')
  const b = Buffer.from(saved.hash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

function hashSecret(secret: string): Hashed {
  const salt = randomBytes(16).toString('hex')
  return { salt, hash: hashWith(secret, salt) }
}

/** A PIN is 4 to 8 digits; anything else is refused before hashing. */
export function hashPin(pin: string): Hashed {
  if (!validPin(pin)) throw new Error('bad-pin')
  return hashSecret(pin)
}

export function pinMatches(pin: string, saved: Hashed): boolean {
  return validPin(String(pin ?? '')) && matches(String(pin), saved)
}

/** A new recovery code to write down, and its hash to keep. The code itself is never saved. */
export function newRecoveryCode(): { code: string; saved: Hashed } {
  const code = makeRecoveryCode(randomBytes(12))
  return { code, saved: hashSecret(normalRecoveryCode(code)) }
}

export function recoveryMatches(typed: string, saved: Hashed): boolean {
  const n = normalRecoveryCode(typed)
  return n.length === 12 && matches(n, saved)
}
