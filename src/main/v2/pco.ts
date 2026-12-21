// Version 2 "pco" feature: bring in a plan from Planning Center Services.
// Wired up from src/main/v2.ts. The API work and the list-making are in
// ./pco-core.ts; this file keeps the token, answers the window and never throws
// into the rest of Zamar.
//
// Sign-in: a personal access token (Application ID + Secret) pasted once in Pro
// Settings. OAuth would need a client secret, which a free, open-source desktop
// app cannot keep secret; it can come later through a small sign-in service.

import { net, safeStorage } from 'electron'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { V2Feature, V2Parts } from '../v2'
import { getSetting, setSetting } from '../library'
import { hideId, pcoError, type PcoPlanItem, type PcoPreview, type PcoStatus } from '../../shared/v2/pco'
import { buildPreview, commitPreview, PcoClient, type PcoAuth, type PcoBible, type PcoFetch } from './pco-core'

interface StoredAuth {
  appId: string
  /** The secret: base64 of safeStorage's bytes when enc is true, else the secret itself. */
  secret: string
  enc: boolean
  organization: string
}

const AUTH_KEY = 'v2.pco.auth'
const LAST_TYPE_KEY = 'v2.pco.lastServiceType'
/** Planning Center plan id → Zamar list id, so bringing a plan in again updates its list. */
const PLANS_KEY = 'v2.pco.plans'

/**
 * Test-only: ZAMAR_TEST_PCO_FIXTURES names a JSON file of { "<path>": <response> } so the
 * real screens can be shown without a Planning Center account. Never set in a real install.
 */
export function fixtureFetch(map: Record<string, unknown>): PcoFetch {
  return async (url) => {
    const u = new URL(url)
    const key = [u.pathname + u.search, u.pathname].find((k) => k in map)
    const body = key ? map[key] : undefined
    return {
      status: body === undefined ? 404 : 200,
      headers: { get: () => null },
      json: async () => body
    }
  }
}

export function setupPco(p: V2Parts): V2Feature {
  const { lib } = p
  const fixturesFile = process.env.ZAMAR_TEST_PCO_FIXTURES
  let fixtures: Record<string, unknown> | null = null
  if (fixturesFile) {
    try {
      fixtures = JSON.parse(fs.readFileSync(fixturesFile, 'utf8'))
    } catch (e) {
      console.error('Zamar: could not read the Planning Center test data', e)
    }
  }

  const realFetch: PcoFetch = async (url, init) => {
    // Electron's own fetch uses the computer's proxy settings, like a browser would.
    const res = await net.fetch(url, { headers: init.headers })
    return { status: res.status, headers: res.headers, json: () => res.json() }
  }

  const stored = (): StoredAuth | null => {
    const a = getSetting<StoredAuth | null>(lib, AUTH_KEY, null)
    return a && a.appId && a.secret ? a : null
  }

  const auth = (): PcoAuth | null => {
    if (fixtures) return { appId: 'test', secret: 'test' }
    const a = stored()
    if (!a) return null
    try {
      const secret = a.enc ? safeStorage.decryptString(Buffer.from(a.secret, 'base64')) : a.secret
      return { appId: a.appId, secret }
    } catch {
      return null
    }
  }

  const client = (): PcoClient => {
    const a = auth()
    if (!a) throw pcoError('notconnected')
    return new PcoClient(fixtures ? fixtureFetch(fixtures) : realFetch, a)
  }

  const status = (): PcoStatus => {
    const a = stored()
    return {
      connected: !!fixtures || !!a,
      organization: fixtures ? 'Grace Community Church (test data)' : (a?.organization ?? ''),
      appIdHint: a ? hideId(a.appId) : '',
      encrypted: a ? a.enc : canEncrypt(),
      lastServiceTypeId: getSetting<string | null>(lib, LAST_TYPE_KEY, null),
      fixtures: !!fixtures
    }
  }

  const plansMap = () => getSetting<Record<string, number>>(lib, PLANS_KEY, {})

  // Previews wait here until "Bring in" (or are replaced by the next one).
  const previews = new Map<string, { preview: PcoPreview; items: PcoPlanItem[] }>()
  const typeNames = new Map<string, string>()

  const h = p.safety.handle
  h('v2:pco:status', () => status())

  h('v2:pco:connect', async (_e, appId: string, secret: string) => {
    const a = { appId: String(appId ?? '').trim(), secret: String(secret ?? '').trim() }
    if (!a.appId || !a.secret) throw pcoError('auth')
    const organization = await new PcoClient(fixtures ? fixtureFetch(fixtures) : realFetch, a).organization()
    const enc = canEncrypt()
    const secretOut = enc ? safeStorage.encryptString(a.secret).toString('base64') : a.secret
    setSetting(lib, AUTH_KEY, { appId: a.appId, secret: secretOut, enc, organization } satisfies StoredAuth)
    return status()
  })

  h('v2:pco:disconnect', () => {
    setSetting(lib, AUTH_KEY, null)
    return status()
  })

  h('v2:pco:serviceTypes', async () => {
    const types = await client().serviceTypes()
    for (const t of types) typeNames.set(t.id, t.name)
    return types
  })

  h('v2:pco:plans', async (_e, serviceTypeId: string) => {
    setSetting(lib, LAST_TYPE_KEY, String(serviceTypeId))
    const map = plansMap()
    const exists = (id: number | undefined) => !!id && !!lib.db.prepare('SELECT 1 FROM services WHERE id = ?').get(id)
    const plans = await client().plans(String(serviceTypeId))
    return plans.map((pl) => ({ ...pl, serviceId: exists(map[pl.id]) ? map[pl.id] : null }))
  })

  h('v2:pco:preview', async (_e, serviceTypeId: string, planId: string, bibleId: string | null) => {
    const c = client()
    const st = String(serviceTypeId)
    const plans = await c.plans(st)
    const plan = plans.find((x) => x.id === String(planId))
    if (!plan) throw pcoError('notfound')
    const items = await c.planItems(st, plan.id)
    const id = randomUUID()
    const preview = buildPreview({
      id,
      db: lib.db,
      plan,
      serviceTypeName: typeNames.get(st) ?? '',
      items,
      bible: bibleFor(bibleId),
      previousServiceId: plansMap()[plan.id] ?? null
    })
    previews.clear()
    previews.set(id, { preview, items })
    return preview
  })

  h('v2:pco:commit', (_e, previewId: string, chosen: number[]) => {
    const got = previews.get(previewId)
    if (!got) throw pcoError('notfound')
    const result = commitPreview(lib.db, got.preview, got.items, Array.isArray(chosen) ? chosen.map(Number) : [])
    setSetting(lib, PLANS_KEY, { ...plansMap(), [got.preview.planId]: result.serviceId })
    previews.delete(previewId)
    // The list on screen may be the one that changed; the big screen keeps what it shows.
    p.broadcast('v2:pco:imported', result)
    return result
  })

  function bibleFor(bibleId: string | null): PcoBible | null {
    const list = p.bibles.list()
    const info = (bibleId && p.bibles.get(bibleId)) || list.find((b) => b.bundled) || list[0]
    if (!info) return null
    return {
      id: info.id,
      name: info.abbreviation || info.name,
      parse: (text) => {
        const r = p.bibles.query(info.id, text)
        return r.kind === 'passage' ? r.ref : null
      },
      label: (ref) => p.bibles.label(info.id, ref)
    }
  }

  return {}
}

function canEncrypt(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}
