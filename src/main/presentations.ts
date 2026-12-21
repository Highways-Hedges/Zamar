// Slide shows brought in from PowerPoint, Keynote or PDF.

import type { DatabaseSync } from 'node:sqlite'
import { mediaKindOf } from '../shared/media'
import type { Presentation, PresentationMode, PresentationSlide, PresentationSummary } from '../shared/types'

interface Row {
  id: number
  title: string
  source: string
  mode: string
  slides_json: string
  notes_json: string
  created_at: string
}

function toPresentation(r: Row): Presentation {
  return {
    id: r.id,
    title: r.title,
    source: r.source,
    mode: r.mode === 'pictures' ? 'pictures' : 'words',
    slides: JSON.parse(r.slides_json) as PresentationSlide[],
    notes: JSON.parse(r.notes_json) as string[],
    createdAt: r.created_at
  }
}

export function savePresentation(
  db: DatabaseSync,
  p: { title: string; source: string; mode: PresentationMode; slides: PresentationSlide[]; notes?: string[] },
  batchId: number | null = null
): number {
  const search = [p.title, ...p.slides.map((s) => s.text ?? '')].join('\n')
  const res = db
    .prepare('INSERT INTO presentations(title, source, mode, slides_json, notes_json, search_text, import_batch_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(p.title, p.source, p.mode, JSON.stringify(p.slides), JSON.stringify(p.notes ?? []), search, batchId)
  return Number(res.lastInsertRowid)
}

export function getPresentation(db: DatabaseSync, id: number): Presentation | null {
  const r = db.prepare('SELECT * FROM presentations WHERE id = ?').get(id) as Row | undefined
  return r ? toPresentation(r) : null
}

export function searchPresentations(db: DatabaseSync, q: string): PresentationSummary[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  let sql = 'SELECT * FROM presentations'
  const args: string[] = []
  if (words.length) {
    sql += ' WHERE ' + words.map(() => "(lower(title) LIKE ? ESCAPE '\\' OR lower(search_text) LIKE ? ESCAPE '\\')").join(' AND ')
    for (const w of words) {
      const like = '%' + w.replace(/[\\%_]/g, (c) => '\\' + c) + '%'
      args.push(like, like)
    }
  }
  sql += ' ORDER BY created_at DESC, id DESC LIMIT 200'
  return (db.prepare(sql).all(...args) as unknown as Row[]).map((r) => {
    const p = toPresentation(r)
    return {
      id: p.id,
      title: p.title,
      mode: p.mode,
      slideCount: p.slides.length,
      thumb: p.slides.find((s) => s.file && mediaKindOf(s.file) !== 'video')?.file ?? null,
      firstLine: p.slides.find((s) => s.text?.trim())?.text?.split('\n')[0] ?? ''
    }
  })
}

export function renamePresentation(db: DatabaseSync, id: number, title: string): void {
  db.prepare("UPDATE presentations SET title = ?, updated_at = datetime('now') WHERE id = ?").run(title.trim() || 'Untitled', id)
}

export function deletePresentation(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM presentations WHERE id = ?').run(id)
}
