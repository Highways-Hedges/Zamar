// The live drawing of the joined picture in Settings: each screen, the overlaps,
// where the words go, and the total size.

import { canvasLayout, overlapBands, sizeText, wordsRects, type Size, type SpanSettings } from '../../../../shared/later/span-tiles'
import { useUi } from '../../ui'

const COLOURS = ['#FF5A5A', '#4FC3F7', '#7FD49B', '#F7C77A']

interface Props {
  settings: SpanSettings
  tile: Size
  /** Display ids that are not connected now. */
  missing: number[]
  names: string[]
}

export function SpanDiagram({ settings, tile, missing, names }: Props) {
  const { t } = useUi()
  const shown = settings.layout === 'grid' ? { ...settings, displays: [0, 1, 2, 3].map((i) => settings.displays[i] ?? -1 - i) } : settings
  if (shown.displays.length < 2) return null
  const { canvas, tiles } = canvasLayout(shown, tile)
  const pct = (n: number, of: number) => `${(n / of) * 100}%`
  const words = wordsRects(shown, tile)
  return (
    <figure style={{ margin: '4px 0 0' }} aria-label={t('span.pro.diagram')}>
      <div style={{ position: 'relative', width: '100%', maxWidth: 560, aspectRatio: `${canvas.width} / ${canvas.height}`, background: '#0b0d12', border: '1px solid #2a3140', borderRadius: 4 }}>
        {tiles.map((r, i) => {
          const id = shown.displays[i]
          const gone = missing.includes(id) || id < 0
          return (
            <div
              key={i}
              data-testid={`span-tile-${i}`}
              style={{
                position: 'absolute',
                left: pct(r.x, canvas.width),
                top: pct(r.y, canvas.height),
                width: pct(r.width, canvas.width),
                height: pct(r.height, canvas.height),
                border: `2px ${gone ? 'dashed' : 'solid'} ${COLOURS[i % 4]}`,
                background: gone ? 'rgba(255,90,90,0.08)' : 'rgba(255,255,255,0.04)',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                fontSize: 12,
                color: COLOURS[i % 4],
                padding: 4,
                overflow: 'hidden'
              }}
            >
              <span>
                <b>{i + 1}</b> {names[i] ?? ''}
              </span>
            </div>
          )
        })}
        {overlapBands(tiles).map((b, i) => (
          <div
            key={`b${i}`}
            style={{
              position: 'absolute',
              left: pct(b.x, canvas.width),
              top: pct(b.y, canvas.height),
              width: pct(b.width, canvas.width),
              height: pct(b.height, canvas.height),
              background: 'repeating-linear-gradient(45deg, rgba(247,199,122,0.45) 0 4px, transparent 4px 8px)'
            }}
          />
        ))}
        {words.map((w, i) => (
          <div
            key={`w${i}`}
            style={{
              position: 'absolute',
              left: pct(w.x + w.width * 0.06, canvas.width),
              top: pct(w.y + w.height * 0.3, canvas.height),
              width: pct(w.width * 0.88, canvas.width),
              height: pct(w.height * 0.4, canvas.height),
              border: '1px dashed #e8e8e8',
              color: '#e8e8e8',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box'
            }}
          >
            {t('span.pro.diagramWords')}
          </div>
        ))}
      </div>
      <figcaption className="hint" style={{ marginTop: 4 }}>
        {t('span.pro.total', { size: sizeText(canvas) })}
      </figcaption>
    </figure>
  )
}
