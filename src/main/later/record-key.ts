// The stream key: kept on this computer only, outside the library (so backups
// and copies of the library never carry it), and locked with the computer's
// own key store when there is one. Screens only ever get the last 4 signs.

import { app, safeStorage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { cleanStreamKey } from '../../shared/later/record-logic'

const file = () => path.join(app.getPath('userData'), 'stream-key.json')

const canLock = () => safeStorage.isAsyncEncryptionAvailable().catch(() => false)

export async function readKey(): Promise<string> {
  try {
    const raw = JSON.parse(fs.readFileSync(file(), 'utf8')) as { enc?: string; plain?: string }
    if (raw.enc) return (await canLock()) ? (await safeStorage.decryptStringAsync(Buffer.from(raw.enc, 'base64'))).result : ''
    return raw.plain ?? ''
  } catch {
    return ''
  }
}

export async function writeKey(key: string): Promise<void> {
  const k = cleanStreamKey(key)
  if (!k) return void fs.rmSync(file(), { force: true })
  const body = (await canLock()) ? { enc: (await safeStorage.encryptStringAsync(k)).toString('base64') } : { plain: k }
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  fs.writeFileSync(file(), JSON.stringify(body), { mode: 0o600 })
}
