// Electron has one permission handler per session, so the version 2 features that
// need one (MIDI for control, cameras for NDI) add a rule here instead of each
// replacing the other's handler. A rule answers true/false for the permissions it
// cares about and undefined for the rest; anything no rule answers keeps Electron's
// usual answer (allowed).

import { session, type WebContents } from 'electron'

export interface PermissionAsk {
  permission: string
  /** null for permission checks that come without a page. */
  wc: WebContents | null
  /** The page's address (requestingUrl, or the check's origin). */
  url: string
  /** For 'media': the kinds asked for ('video', 'audio'). */
  mediaTypes: string[]
}

type Rule = (ask: PermissionAsk) => boolean | undefined

const rules: Rule[] = []
let installed = false

function decide(ask: PermissionAsk): boolean {
  for (const rule of rules) {
    try {
      const answer = rule(ask)
      if (answer !== undefined) return answer
    } catch {
      return false
    }
  }
  return true
}

export function addPermissionRule(rule: Rule): void {
  rules.push(rule)
  if (installed) return
  installed = true
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    const media = (details as Electron.MediaAccessPermissionRequest).mediaTypes ?? []
    cb(decide({ permission, wc, url: details.requestingUrl || wc.getURL(), mediaTypes: [...media] }))
  })
  ses.setPermissionCheckHandler((wc, permission, origin, details) => {
    const kind = (details as { mediaType?: string }).mediaType
    const media = kind && kind !== 'unknown' ? [kind] : []
    return decide({ permission, wc, url: origin || details.requestingUrl || '', mediaTypes: media })
  })
}
