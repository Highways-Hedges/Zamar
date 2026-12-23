// The service list an import will make, shown in the import window before
// anything is saved: every item in order, and what cannot come along.
import type { ReactElement } from 'react'
import type { BroughtLine, BroughtService } from '../../../../shared/next/bring'
import type { ImportPreviewSong } from '../../../../shared/types'
import type { WordKey } from '../../../../shared/words'
import { useUi } from '../../ui'

const MARK: Record<string, string> = { song: '♪', bible: '✝', image: '▣', video: '▶', audio: '♫', text: '¶', slides: '▤' }

function kindKey(l: BroughtLine): WordKey {
  if (l.kind === 'media') return `bring.kind.${l.media ?? 'image'}`
  return `bring.kind.${l.kind}`
}

interface Props {
  service: BroughtService
  backgrounds?: number
  songs: ImportPreviewSong[]
  /** The rows ticked in the song table below. */
  chosen: Set<number>
  /** Several lists are shown one under the other: each keeps to a few lines and scrolls. */
  compact?: boolean
}

export function ServicePreview({ service, backgrounds, songs, chosen, compact }: Props): ReactElement {
  const { t } = useUi()
  // A new song that was unticked is not saved, so it cannot be in the list. A duplicate uses the copy Zamar already has.
  const unticked = new Set(songs.filter((s) => s.status === 'new' && !chosen.has(s.key)).map((s) => s.title))
  const lines = service.lines ?? []
  const left = lines.filter((l) => l.kind === 'song' && unticked.has(l.title)).length
  return (
    <div className="card bring-list" data-testid="bring-list">
      <div style={{ fontWeight: 600 }}>{t('bring.listTitle', { name: service.name, n: service.items - left })}</div>
      {lines.length ? (
        <ol className={`bring-lines${compact ? ' compact' : ''}`}>
          {lines.map((l, i) => {
            const off = l.kind === 'song' && unticked.has(l.title)
            const note = off
              ? t('bring.songUnticked')
              : l.passage
                ? t(`bring.passage.${l.passage}`, { bible: l.bible ?? '' })
                : l.kind === 'slides'
                  ? t(l.slides ? 'more.slides.count' : 'more.slides.note', { n: l.slides ?? 0 })
                  : ''
            return (
              <li key={i} className={off ? 'off' : ''}>
                <span className="bring-mark" aria-hidden="true">
                  {MARK[l.kind === 'media' ? (l.media ?? 'image') : l.kind]}
                </span>
                <span className="bring-title">{l.title}</span>
                <span className="bring-kind">{t(kindKey(l))}</span>
                {note ? <span className={`bring-note ${(l.passage === 'same' || l.kind === 'slides') && !off ? '' : 'warn'}`}>{note}</span> : null}
              </li>
            )
          })}
        </ol>
      ) : null}
      {service.skipped.length ? (
        <div className="hint">
          <div style={{ color: 'var(--chorus)' }}>{t('bring.skipped', { names: service.skipped.join(', ') })}</div>
          <div>{t('bring.skippedWhy')}</div>
        </div>
      ) : null}
      {backgrounds ? <div className="hint">{t('bring.backgrounds', { n: backgrounds })}</div> : null}
      {!songs.length ? <div className="hint">{t('bring.listOnly')}</div> : null}
    </div>
  )
}
