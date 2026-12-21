// Typed calls to the main process for add-ons, and the one "Add this?" offer
// on screen at a time (it can come from Settings, a drop, or a double-click).

import type { AddonLookChoice, AddonPreview, AddonSummary, CatalogueEntry, InstallResult, RemoveResult } from '../../../../shared/later/addons-manifest'
import { readAddonError } from '../../../../shared/later/addons-manifest'
import { isLockedError } from '../../../../shared/safety'
import type { Translate, WordKey } from '../../../../shared/words'

const call = <T>(ch: string, ...args: unknown[]) => window.zamar.later.call<T>(ch, ...args)

export const addonsApi = {
  list: () => call<AddonSummary[]>('addons:list'),
  looks: () => call<AddonLookChoice[]>('addons:looks'),
  pending: () => call<AddonPreview[]>('addons:pending'),
  pickFile: () => call<AddonPreview | null>('addons:pickFile'),
  inspect: (file: string) => call<AddonPreview>('addons:inspect', file),
  cancel: (token: string) => call<void>('addons:cancel', token),
  install: (token: string) => call<InstallResult>('addons:importConfirm', token),
  setOn: (id: string, on: boolean) => call<AddonSummary>('addons:setOn', id, on),
  remove: (id: string) => call<RemoveResult>('addons:remove', id),
  catalogue: () => call<CatalogueEntry[]>('addons:catalogue'),
  download: (id: string) => call<AddonPreview>('addons:importOnline', id),
  openGuide: () => call<void>('addons:openGuide'),
  openHomepage: (id: string) => call<void>('addons:openHomepage', id),
  onChanged: (cb: (list: AddonSummary[]) => void) => window.zamar.later.on<AddonSummary[]>('addons:changed', cb),
  onOffer: (cb: (p: AddonPreview) => void) => window.zamar.later.on<AddonPreview>('addons:offer', cb),
  onRefused: (cb: (message: string) => void) => window.zamar.later.on<string>('addons:refused', cb)
}

/** Plain words for why something went wrong. */
export function errorText(t: Translate, e: unknown): string {
  if (isLockedError(e)) return t('addons.locked')
  const err = readAddonError(e)
  if (!err) return t('addons.err.generic')
  return t(`addons.err.${err.code}` as WordKey, { detail: err.detail })
}

// ---------------------------------------------------------------- the offer on screen

type Offer = AddonPreview | null
let current: Offer = null
const listeners = new Set<(o: Offer) => void>()

export const offers = {
  get: () => current,
  /** Show "Add this?" for a checked add-on. A newer offer replaces an older one. */
  show(p: AddonPreview) {
    if (current && current.token !== p.token) void addonsApi.cancel(current.token)
    current = p
    listeners.forEach((l) => l(current))
  },
  close() {
    current = null
    listeners.forEach((l) => l(current))
  },
  subscribe(cb: (o: Offer) => void): () => void {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }
}

export const isAddonFile = (name: string) => /\.zamaraddon$/i.test(name)
