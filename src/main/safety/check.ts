// The check before the service: gather what is true about today's list, the
// big screen and the computer. shared/safety.ts turns it into lines to read.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import type { ItemRef, LogoSettings, Theme } from '../../shared/types'
import type { CheckFacts, CheckItemFacts } from '../../shared/safety'
import type { BibleStore } from '../bibles'
import { buildItem } from '../items'
import { getMedia } from '../media'
import { serviceItems } from '../services'
import { listLost } from './lost'

export interface CheckContext {
  db: DatabaseSync
  bibles: BibleStore
  root: string
  mediaDir: string
  backupsDir: string
  theme: Theme
  logo: LogoSettings
  screens: number
  projectorOn: boolean
  onBattery: boolean
  locked: boolean
  now?: Date
}

function itemFacts(ctx: CheckContext, serviceItemId: number, title: string, ref: ItemRef & { parallelBibleId?: string; thirdBibleId?: string }): CheckItemFacts {
  const facts: CheckItemFacts = { serviceItemId, title, kind: ref.kind, exists: false, slides: 0 }
  if (ref.kind === 'bible') {
    const lacking = [ref.bibleId, ref.parallelBibleId, ref.thirdBibleId].find((id) => id && !ctx.bibles.get(id))
    if (lacking) return { ...facts, bibleMissing: lacking }
  }
  let item: ReturnType<typeof buildItem> = null
  try {
    item = buildItem(ctx.db, ctx.bibles, ref, ctx.theme)
  } catch {
    // treated as not found
  }
  if (!item) return facts
  facts.exists = true
  facts.slides = item.slides.length
  if (ref.kind === 'media') {
    const m = getMedia(ctx.db, ref.mediaId)
    facts.fileMissing = !m || !fs.existsSync(path.join(ctx.mediaDir, m.file))
  } else {
    // Any other item that shows a file (e.g. slides kept as pictures).
    for (const s of item.slides) {
      const c = s.content as { file?: unknown }
      if (typeof c.file === 'string' && !fs.existsSync(path.join(ctx.mediaDir, c.file))) facts.fileMissing = true
    }
  }
  if (ref.kind === 'song') {
    let maxLines = 0
    let maxLineLength = 0
    for (const s of item.slides) {
      if (s.content.kind !== 'song') continue
      const lines = s.content.text.split('\n')
      maxLines = Math.max(maxLines, lines.length)
      for (const l of lines) maxLineLength = Math.max(maxLineLength, l.length)
    }
    facts.maxLines = maxLines
    facts.maxLineLength = maxLineLength
  }
  return facts
}

function freeMb(root: string): number | null {
  try {
    const s = fs.statfsSync(root)
    return (Number(s.bavail) * Number(s.bsize)) / (1024 * 1024)
  } catch {
    return null
  }
}

export function backupName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `zamar-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.db`
}

export function gatherFacts(ctx: CheckContext, serviceId: number): CheckFacts {
  const lost = listLost(ctx.db, ctx.mediaDir, ctx.theme, ctx.logo)
  return {
    screens: ctx.screens,
    projectorOn: ctx.projectorOn,
    items: serviceItems(ctx.db, serviceId).map((it) => itemFacts(ctx, it.id, it.title, it.ref)),
    backgroundMissing: lost.some((l) => l.role === 'background' || l.role === 'backgroundVideo'),
    logoMissing: lost.some((l) => l.role === 'logo'),
    lostMedia: lost.filter((l) => l.role === 'media' || l.role === 'slide').length,
    freeMb: freeMb(ctx.root),
    backupToday: fs.existsSync(path.join(ctx.backupsDir, backupName(ctx.now ?? new Date()))),
    onBattery: ctx.onBattery,
    locked: ctx.locked
  }
}
