// Draw a PowerPoint slide as a web page, for when no presentation program is
// installed. Good for text, pictures and simple shapes; effects such as 3D,
// SmartArt, charts and shadows come out simpler or are left out.

import type { Deck, DeckPara, DeckShape, DeckSlide, DeckText } from './pptx'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Fonts PowerPoint uses, with metric-compatible free fonts after them.
const FONT_FALLBACK: Record<string, string> = {
  calibri: 'Carlito',
  'calibri light': 'Carlito',
  cambria: 'Caladea',
  arial: 'Liberation Sans',
  'times new roman': 'Liberation Serif',
  'courier new': 'Liberation Mono'
}

function fontStack(font: string | undefined): string {
  const parts: string[] = []
  if (font) {
    parts.push(`"${font.replace(/"/g, '')}"`)
    const alt = FONT_FALLBACK[font.toLowerCase()]
    if (alt) parts.push(`"${alt}"`)
  }
  parts.push('"Segoe UI"', '"Helvetica Neue"', 'Arial', 'sans-serif')
  return parts.join(', ')
}

function paraHtml(p: DeckPara, t: DeckText, ptPx: number): string {
  const scale = t.fontScale
  const sizeOf = (s?: number) => (s ?? t.size) * ptPx * scale
  const first = p.runs.find((r) => r.text.trim()) ?? p.runs[0]
  const fontPx = sizeOf(first?.size)
  const runs = p.runs
    .map((r) => {
      if (r.text === '\n') return '<br>'
      const style = [
        `font-size:${sizeOf(r.size).toFixed(1)}px`,
        `color:${r.color ?? t.color}`,
        `font-family:${fontStack(r.font ?? t.font)}`,
        r.bold ? 'font-weight:700' : '',
        r.italic ? 'font-style:italic' : '',
        r.underline ? 'text-decoration:underline' : ''
      ]
        .filter(Boolean)
        .join(';')
      return `<span style='${style}'>${esc(r.text)}</span>`
    })
    .join('')
  const indent = p.level * fontPx * 1.2
  const bullet = p.bullet && p.runs.some((r) => r.text.trim()) ? `<span style='display:inline-block;width:${(fontPx * 0.9).toFixed(1)}px;margin-left:-${(fontPx * 0.9).toFixed(1)}px;color:${first?.color ?? t.color};font-size:${fontPx.toFixed(1)}px'>•</span>` : ''
  const pad = p.bullet ? fontPx * 0.9 : 0
  // An empty paragraph still takes up one line, as in PowerPoint.
  const content = runs || `<span style='font-size:${fontPx.toFixed(1)}px'>&#8203;</span>`
  return `<div style='text-align:${p.align};padding-left:${(indent + pad).toFixed(1)}px;line-height:1.12;margin-top:${(fontPx * 0.15).toFixed(1)}px'>${bullet}${content}</div>`
}

function textHtml(t: DeckText, emuPx: number, ptPx: number): string {
  const [l, tp, r, b] = t.inset.map((v) => v * emuPx)
  const justify = t.anchor === 'middle' ? 'center' : t.anchor === 'bottom' ? 'flex-end' : 'flex-start'
  return `<div style='position:absolute;inset:0;padding:${tp.toFixed(1)}px ${r.toFixed(1)}px ${b.toFixed(1)}px ${l.toFixed(1)}px;display:flex;flex-direction:column;justify-content:${justify};overflow:hidden;overflow-wrap:break-word${t.vertical ? ';writing-mode:vertical-rl' : ''}'>${t.paras.map((p) => paraHtml(p, t, ptPx)).join('')}</div>`
}

function shapeHtml(s: DeckShape, emuPx: number, ptPx: number, pictureUrl: (zipPath: string) => string | null): string {
  const box = [
    'position:absolute',
    `left:${(s.x * emuPx).toFixed(1)}px`,
    `top:${(s.y * emuPx).toFixed(1)}px`,
    `width:${Math.max(1, s.w * emuPx).toFixed(1)}px`,
    `height:${Math.max(s.geom === 'line' ? 0 : 1, s.h * emuPx).toFixed(1)}px`
  ]
  const transforms: string[] = []
  if (s.rot) transforms.push(`rotate(${s.rot}deg)`)
  if (s.flipH) transforms.push('scaleX(-1)')
  if (s.flipV) transforms.push('scaleY(-1)')
  if (transforms.length) box.push(`transform:${transforms.join(' ')}`)
  const isLine = s.geom === 'line' || s.geom.startsWith('straightConnector')
  if (s.geom === 'ellipse') box.push('border-radius:50%')
  if (s.geom === 'roundRect') box.push(`border-radius:${(Math.min(s.w, s.h) * emuPx * 0.16).toFixed(1)}px`)
  if (s.fill && !isLine) box.push(s.fill.startsWith('linear-gradient') ? `background:${s.fill}` : `background-color:${s.fill}`)
  if (s.line) {
    const w = Math.max(1, s.line.width * emuPx)
    if (isLine) box.push(`border-top:${w.toFixed(1)}px solid ${s.line.color}`)
    else box.push(`outline:${w.toFixed(1)}px solid ${s.line.color};outline-offset:-${(w / 2).toFixed(1)}px`)
  }
  let inner = ''
  if (s.picture) {
    const url = pictureUrl(s.picture)
    if (url) inner += `<img src='${esc(url)}' style='position:absolute;inset:0;width:100%;height:100%;object-fit:fill'>`
  }
  if (s.text) inner += textHtml(s.text, emuPx, ptPx)
  if (s.table) {
    const totalW = s.table.rows[0]?.reduce((n, c) => n + c.w, 0) || s.w
    const rows = s.table.rows
      .map(
        (row, ri) =>
          `<tr style='height:${((s.table!.rowHeights[ri] || 0) * emuPx).toFixed(1)}px'>${row
            .map(
              (c) =>
                `<td style='position:relative;width:${((c.w / totalW) * 100).toFixed(2)}%;border:1px solid rgba(0,0,0,0.35);${c.fill && c.fill !== 'none' ? `background:${c.fill};` : ''}vertical-align:top'>${c.text.paras.map((p) => paraHtml(p, c.text, ptPx)).join('')}</td>`
            )
            .join('')}</tr>`
      )
      .join('')
    inner += `<table style='width:100%;height:100%;border-collapse:collapse;table-layout:fixed'>${rows}</table>`
  }
  return `<div style='${box.join(';')}'>${inner}</div>`
}

/** One slide as a positioned block, widthPx wide. */
export function slideBlock(deck: Deck, slide: DeckSlide, widthPx: number, pictureUrl: (zipPath: string) => string | null): string {
  const emuPx = widthPx / deck.width
  const heightPx = Math.round(deck.height * emuPx)
  const ptPx = 12700 * emuPx
  const bgPic = slide.background.picture ? pictureUrl(slide.background.picture) : null
  const bg = slide.background.color.startsWith('linear-gradient') ? `background:${slide.background.color}` : `background-color:${slide.background.color}`
  const shapes = slide.shapes.map((s) => shapeHtml(s, emuPx, ptPx, pictureUrl)).join('\n')
  return `<div class="slide" style="position:relative;width:${widthPx}px;height:${heightPx}px;overflow:hidden;${bg}">
${bgPic ? `<img src='${esc(bgPic)}' style='position:absolute;inset:0;width:100%;height:100%;object-fit:cover'>` : ''}
${shapes}
</div>`
}

/**
 * A web page with one page per slide, ready to print to PDF: Zamar prints it
 * and then draws the PDF pages as pictures, so every slide is sharp at any size.
 */
export function deckHtml(deck: Deck, slides: DeckSlide[], widthPx: number, pictureUrl: (zipPath: string) => string | null): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page { margin: 0 }
html,body{margin:0;padding:0;background:#fff}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.slide{break-after:page;page-break-after:always}
.slide:last-child{break-after:auto;page-break-after:auto}
</style></head><body>
${slides.map((s) => slideBlock(deck, s, widthPx, pictureUrl)).join('\n')}
</body></html>`
}

/** A web page that draws one slide. */
export function slideHtml(deck: Deck, slide: DeckSlide, widthPx: number, pictureUrl: (zipPath: string) => string | null): string {
  return deckHtml(deck, [slide], widthPx, pictureUrl)
}
