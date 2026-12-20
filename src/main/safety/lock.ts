// The Sunday lock: while it is on, nothing can be changed or deleted by
// accident. It is kept in sunday-lock.json in the Zamar folder, so a church
// that forgets its PIN can delete that file to start again.

import fs from 'node:fs'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { validPin, type LockState } from '../../shared/safety'

interface Saved {
  locked: boolean
  autoSunday: boolean
  salt: string
  hash: string
}

const EMPTY: Saved = { locked: false, autoSunday: false, salt: '', hash: '' }

function hashPin(pin: string, salt: string): string {
  return scryptSync(pin, Buffer.from(salt, 'hex'), 32).toString('hex')
}

export class SundayLock {
  private saved: Saved = { ...EMPTY }
  private listeners = new Set<(s: LockState) => void>()

  constructor(
    private file: string,
    now = new Date()
  ) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Saved>
      this.saved = { locked: !!raw.locked, autoSunday: !!raw.autoSunday, salt: String(raw.salt ?? ''), hash: String(raw.hash ?? '') }
    } catch {
      // no lock file: unlocked, no PIN
    }
    if (this.saved.autoSunday && now.getDay() === 0 && !this.saved.locked) {
      this.saved.locked = true
      this.write()
    }
  }

  get locked(): boolean {
    return this.saved.locked
  }

  state(): LockState {
    return { locked: this.saved.locked, hasPin: !!this.saved.hash, autoSunday: this.saved.autoSunday }
  }

  onChange(cb: (s: LockState) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private write(): void {
    try {
      const tmp = this.file + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(this.saved, null, 2))
      fs.renameSync(tmp, this.file)
    } catch (e) {
      console.error('Could not save the Sunday lock', e)
    }
  }

  private commit(): LockState {
    this.write()
    const s = this.state()
    for (const cb of this.listeners) cb(s)
    return s
  }

  private pinMatches(pin: string): boolean {
    if (!this.saved.hash) return true
    if (!validPin(pin)) return false
    const a = Buffer.from(hashPin(pin, this.saved.salt), 'hex')
    const b = Buffer.from(this.saved.hash, 'hex')
    return a.length === b.length && timingSafeEqual(a, b)
  }

  /** Turn the lock on. A new PIN can be set only when there is none yet. */
  lock(newPin = ''): LockState {
    if (newPin && !this.saved.hash && validPin(newPin)) {
      this.saved.salt = randomBytes(16).toString('hex')
      this.saved.hash = hashPin(newPin, this.saved.salt)
    }
    this.saved.locked = true
    return this.commit()
  }

  unlock(pin = ''): LockState {
    if (!this.pinMatches(pin)) return this.state()
    this.saved.locked = false
    return this.commit()
  }

  clearPin(pin: string): LockState {
    if (!this.pinMatches(pin)) return this.state()
    this.saved.salt = ''
    this.saved.hash = ''
    return this.commit()
  }

  /** Changing this is itself a change, so it is refused while locked. */
  setAutoSunday(on: boolean): LockState {
    if (this.saved.locked) return this.state()
    this.saved.autoSunday = on
    return this.commit()
  }
}
