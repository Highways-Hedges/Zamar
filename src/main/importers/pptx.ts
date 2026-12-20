// PowerPoint (.pptx) reader. A .pptx is a zip of XML files, so Zamar reads it
// itself with no other software. It gives two things:
//  - the words of every slide in reading order (for "use the words"), and
//  - a simple model of each slide (positions, text, pictures, colours) that
//    Zamar can draw when no presentation program is installed.

import { unzipSync } from 'fflate'
import { child, children, descendants, parseXmlTree, resolveZipPath, decodeText, type XNode } from './common'

const EMU_PER_PT = 12700

export interface DeckRun {
  text: string
  /** Points. */
  size?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  color?: string
  font?: string
}

export interface DeckPara {
  runs: DeckRun[]
  align: 'left' | 'center' | 'right' | 'justify'
  level: number
  bullet: boolean
}

export interface DeckText {
  paras: DeckPara[]
  anchor: 'top' | 'middle' | 'bottom'
  /** Shrink factor from PowerPoint's "shrink text on overflow" (1 = none). */
  fontScale: number
  /** Default text size and colour for runs without their own. */
  size: number
  color: string
  font?: string
  /** Inner margins in EMU: left, top, right, bottom. */
  inset: [number, number, number, number]
  vertical: boolean
}

export interface DeckShape {
  /** Position and size in EMU. */
  x: number
  y: number
  w: number
  h: number
  rot: number
  flipH: boolean
  flipV: boolean
  geom: string
  fill?: string
  line?: { color: string; width: number }
  /** Path of a picture inside the zip. */
  picture?: string
  text?: DeckText
  /** A table: rows of cell texts. */
  table?: { rows: { text: DeckText; fill?: string; w: number }[][]; rowHeights: number[] }
  placeholder?: string
}

export interface DeckSlide {
  number: number
  hidden: boolean
  background: { color: string; picture?: string }
  shapes: DeckShape[]
  /** Words of the slide in reading order, one entry per paragraph (empty paragraphs dropped). */
  lines: string[]
  /** Lines of each text box, title first, then top to bottom. */
  blocks: { lines: string[]; placeholder?: string }[]
  notes: string
}

export interface Deck {
  /** Slide size in EMU. */
  width: number
  height: number
  title: string
  slides: DeckSlide[]
  files: Record<string, Uint8Array>
}

type Rels = Map<string, { target: string; type: string }>

interface Ctx {
  files: Record<string, Uint8Array>
  xml(path: string): XNode | undefined
  rels(path: string): Rels
  theme: Record<string, string>
  fonts: { major: string; minor: string }
}

function readRels(files: Record<string, Uint8Array>, path: string): Rels {
  const parts = path.split('/')
  const name = parts.pop()!
  const relPath = [...parts, '_rels', name + '.rels'].join('/')
  const map: Rels = new Map()
  const data = files[relPath]
  if (!data) return map
  for (const r of children(parseXmlTree(decodeText(data)), 'Relationship')) {
    if (r.attrs.TargetMode === 'External') continue
    map.set(r.attrs.Id, { target: resolveZipPath(path, r.attrs.Target), type: r.attrs.Type?.split('/').pop() ?? '' })
  }
  return map
}

function relOfType(rels: Rels, type: string): string | undefined {
  for (const r of rels.values()) if (r.type === type) return r.target
  return undefined
}

// ---------------------------------------------------------------- colours

const PRESET: Record<string, string> = {
  black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00',
  gray: '808080', grey: '808080', darkGray: 'A9A9A9', lightGray: 'D3D3D3', orange: 'FFA500', navy: '000080'
}

/** Colour scheme names as a slide uses them, mapped to the theme's own names. */
const CLR_MAP: Record<string, string> = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const f = (t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]
}

/** Read a colour element (srgbClr, schemeClr, sysClr, prstClr) with its tint, shade and brightness changes. */
export function readColor(n: XNode | undefined, theme: Record<string, string>, placeholderColor?: string): string | undefined {
  if (!n) return undefined
  const c = n.children.find((x) => ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr'].includes(x.name))
  if (!c) return undefined
  let hex: string | undefined
  if (c.name === 'srgbClr') hex = c.attrs.val
  else if (c.name === 'sysClr') hex = c.attrs.lastClr ?? (c.attrs.val === 'window' ? 'FFFFFF' : '000000')
  else if (c.name === 'prstClr') hex = PRESET[c.attrs.val]
  else if (c.name === 'scrgbClr') {
    const p = (k: string) => Math.round((Number(c.attrs[k]) / 100000) * 255)
    hex = [p('r'), p('g'), p('b')].map((v) => v.toString(16).padStart(2, '0')).join('')
  } else if (c.name === 'schemeClr') {
    if (c.attrs.val === 'phClr') hex = placeholderColor?.replace('#', '')
    else hex = theme[c.attrs.val] ?? theme[CLR_MAP[c.attrs.val] ?? '']
  }
  if (!hex || !/^[0-9a-f]{6}/i.test(hex)) return undefined
  let rgb = hexToRgb(hex)
  let alpha = 1
  for (const m of c.children) {
    const v = Number(m.attrs.val) / 100000
    if (!Number.isFinite(v)) continue
    if (m.name === 'lumMod' || m.name === 'lumOff') {
      const hsl = rgbToHsl(rgb)
      hsl[2] = m.name === 'lumMod' ? hsl[2] * v : Math.min(1, hsl[2] + v)
      rgb = hslToRgb(hsl)
    } else if (m.name === 'tint') rgb = rgb.map((x) => x + (255 - x) * (1 - v)) as typeof rgb
    else if (m.name === 'shade') rgb = rgb.map((x) => x * v) as typeof rgb
    else if (m.name === 'alpha') alpha = v
  }
  const out = '#' + rgb.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase()
  return alpha < 1 ? `rgba(${rgb.map((x) => Math.round(x)).join(',')},${alpha.toFixed(2)})` : out
}

/** A fill: solid colour, or the first colour of a gradient. "none" for noFill. */
function readFill(props: XNode | undefined, theme: Record<string, string>): string | undefined {
  if (!props) return undefined
  if (child(props, 'noFill')) return 'none'
  const solid = child(props, 'solidFill')
  if (solid) return readColor(solid, theme)
  const grad = child(props, 'gradFill')
  if (grad) {
    const stops = descendants(grad, 'gs')
    const colors = stops.map((s) => readColor(s, theme)).filter(Boolean)
    if (colors.length >= 2) return `linear-gradient(180deg, ${colors.join(', ')})`
    return colors[0]
  }
  return undefined
}

// ---------------------------------------------------------------- text

interface TextDefaults {
  size?: number
  color?: string
  bold?: boolean
  font?: string
  align?: DeckPara['align']
  anchor?: DeckText['anchor']
  bullet?: boolean
}

const ALIGN: Record<string, DeckPara['align']> = { l: 'left', ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }

function levelDefaults(list: XNode | undefined, level: number, ctx: Ctx): TextDefaults {
  const p = child(list, `lvl${level + 1}pPr`)
  if (!p) return {}
  const d = child(p, 'defRPr')
  return {
    size: d?.attrs.sz ? Number(d.attrs.sz) / 100 : undefined,
    color: readColor(child(d, 'solidFill'), ctx.theme),
    bold: d?.attrs.b === '1' ? true : undefined,
    font: fontName(child(d, 'latin')?.attrs.typeface, ctx),
    align: p.attrs.algn ? ALIGN[p.attrs.algn] : undefined,
    bullet: child(p, 'buNone') ? false : child(p, 'buChar') || child(p, 'buAutoNum') ? true : undefined
  }
}

function fontName(face: string | undefined, ctx: Ctx): string | undefined {
  if (!face) return undefined
  if (face === '+mj-lt') return ctx.fonts.major
  if (face === '+mn-lt') return ctx.fonts.minor
  return face
}

function merge(...layers: TextDefaults[]): TextDefaults {
  const out: TextDefaults = {}
  for (const l of layers) for (const [k, v] of Object.entries(l)) if (v !== undefined) (out as Record<string, unknown>)[k] = v
  return out
}

function readText(body: XNode, inherited: (level: number) => TextDefaults, ctx: Ctx): DeckText {
  const bodyPr = child(body, 'bodyPr')
  const lst = child(body, 'lstStyle')
  const anchor = bodyPr?.attrs.anchor === 'ctr' ? 'middle' : bodyPr?.attrs.anchor === 'b' ? 'bottom' : 'top'
  const fit = child(bodyPr, 'normAutofit')
  const fontScale = fit?.attrs.fontScale ? Number(fit.attrs.fontScale) / 100000 : 1
  const ins = (k: string, d: number) => (bodyPr?.attrs[k] ? Number(bodyPr.attrs[k]) : d)
  const base = merge(inherited(0), levelDefaults(lst, 0, ctx))
  const paras: DeckPara[] = []
  for (const p of children(body, 'p')) {
    const pPr = child(p, 'pPr')
    const level = Number(pPr?.attrs.lvl ?? 0)
    const pDef = child(pPr, 'defRPr')
    const defs = merge(inherited(level), levelDefaults(lst, level, ctx), {
      size: pDef?.attrs.sz ? Number(pDef.attrs.sz) / 100 : undefined,
      color: readColor(child(pDef, 'solidFill'), ctx.theme),
      bold: pDef?.attrs.b ? pDef.attrs.b === '1' : undefined,
      font: fontName(child(pDef, 'latin')?.attrs.typeface, ctx)
    })
    const runs: DeckRun[] = []
    for (const r of p.children) {
      if (r.name === 'br') {
        runs.push({ text: '\n' })
        continue
      }
      if (r.name !== 'r' && r.name !== 'fld') continue
      const rPr = child(r, 'rPr')
      const t = child(r, 't')?.text ?? ''
      runs.push({
        text: t,
        size: rPr?.attrs.sz ? Number(rPr.attrs.sz) / 100 : defs.size,
        bold: rPr?.attrs.b ? rPr.attrs.b === '1' : defs.bold,
        italic: rPr?.attrs.i === '1' || undefined,
        underline: rPr?.attrs.u && rPr.attrs.u !== 'none' ? true : undefined,
        color: readColor(child(rPr, 'solidFill'), ctx.theme) ?? defs.color,
        font: fontName(child(rPr, 'latin')?.attrs.typeface, ctx) ?? defs.font
      })
    }
    const bullet = child(pPr, 'buNone') ? false : child(pPr, 'buChar') || child(pPr, 'buAutoNum') ? true : !!defs.bullet
    paras.push({ runs, align: (pPr?.attrs.algn && ALIGN[pPr.attrs.algn]) || defs.align || 'left', level, bullet })
  }
  return {
    paras,
    anchor: (base.anchor ?? anchor) as DeckText['anchor'],
    fontScale,
    size: base.size ?? 18,
    color: base.color ?? '#000000',
    font: base.font,
    inset: [ins('lIns', 91440), ins('tIns', 45720), ins('rIns', 91440), ins('bIns', 45720)],
    vertical: !!bodyPr?.attrs.vert && bodyPr.attrs.vert !== 'horz'
  }
}

export function paraText(p: DeckPara): string {
  return p.runs
    .map((r) => r.text)
    .join('')
    .replace(/[\t\u00a0 ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .trim()
}

// ---------------------------------------------------------------- placeholders and layouts

interface PlaceholderInfo {
  xfrm?: XNode
  body?: XNode
  spPr?: XNode
}

function phKey(ph: XNode | undefined): { type: string; idx: string } | null {
  if (!ph) return null
  return { type: ph.attrs.type ?? 'body', idx: ph.attrs.idx ?? '' }
}

function phFamily(type: string): 'title' | 'body' | 'other' {
  if (type === 'title' || type === 'ctrTitle') return 'title'
  if (['body', 'subTitle', 'obj', 'tbl', 'chart', 'dgm', 'media', 'clipArt', 'pic'].includes(type)) return 'body'
  return 'other'
}

function findPlaceholder(tree: XNode | undefined, key: { type: string; idx: string }): PlaceholderInfo | undefined {
  if (!tree) return undefined
  const sps = descendants(child(tree, 'cSld/spTree'), 'sp')
  let byType: XNode | undefined
  for (const sp of sps) {
    const k = phKey(child(sp, 'nvSpPr/nvPr/ph'))
    if (!k) continue
    if (key.idx && k.idx === key.idx && (k.type === key.type || phFamily(k.type) === phFamily(key.type))) {
      byType = sp
      break
    }
    if (!byType && (k.type === key.type || (phFamily(k.type) === phFamily(key.type) && phFamily(key.type) !== 'other'))) byType = sp
  }
  if (!byType) return undefined
  return { xfrm: child(byType, 'spPr/xfrm'), body: child(byType, 'txBody'), spPr: child(byType, 'spPr') }
}

interface Layer {
  path: string
  tree: XNode
  rels: Rels
}

// ---------------------------------------------------------------- shapes

interface Transform {
  /** Map child coordinates to slide coordinates. */
  map(x: number, y: number, w: number, h: number): [number, number, number, number]
}

const IDENTITY: Transform = { map: (x, y, w, h) => [x, y, w, h] }

function readXfrm(x: XNode | undefined): { x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean } | null {
  const off = child(x, 'off')
  const ext = child(x, 'ext')
  if (!x || !off || !ext) return null
  return {
    x: Number(off.attrs.x) || 0,
    y: Number(off.attrs.y) || 0,
    w: Number(ext.attrs.cx) || 0,
    h: Number(ext.attrs.cy) || 0,
    rot: (Number(x.attrs.rot) || 0) / 60000,
    flipH: x.attrs.flipH === '1',
    flipV: x.attrs.flipV === '1'
  }
}

function shapesOf(
  tree: XNode,
  layer: Layer,
  layout: Layer | undefined,
  master: Layer | undefined,
  ctx: Ctx,
  forSlide: boolean
): DeckShape[] {
  const out: DeckShape[] = []
  const masterStyles = child(master?.tree, 'txStyles')
  const walk = (parent: XNode, tf: Transform) => {
    for (const n of parent.children) {
      if (n.name === 'grpSp') {
        const gx = child(n, 'grpSpPr/xfrm')
        const off = readXfrm(gx)
        const chOff = child(gx, 'chOff')
        const chExt = child(gx, 'chExt')
        if (off && chOff && chExt) {
          const cx = Number(chOff.attrs.x) || 0
          const cy = Number(chOff.attrs.y) || 0
          const sx = off.w / (Number(chExt.attrs.cx) || off.w || 1)
          const sy = off.h / (Number(chExt.attrs.cy) || off.h || 1)
          const inner: Transform = {
            map: (x, y, w, h) => tf.map(off.x + (x - cx) * sx, off.y + (y - cy) * sy, w * sx, h * sy)
          }
          walk(n, inner)
        } else walk(n, tf)
        continue
      }
      if (n.name === 'AlternateContent') {
        const pick = child(n, 'Fallback') ?? child(n, 'Choice')
        if (pick) walk(pick, tf)
        continue
      }
      if (n.name === 'sp' || n.name === 'cxnSp') {
        const ph = phKey(child(n, 'nvSpPr/nvPr/ph'))
        // Placeholders on layouts and masters are prompts ("Click to add title"), never drawn.
        if (ph && !forSlide) continue
        const spPr = child(n, 'spPr')
        let xf = readXfrm(child(spPr, 'xfrm'))
        let inheritedBody: XNode[] = []
        let inheritedSpPr: XNode[] = []
        if (ph) {
          const fromLayout = findPlaceholder(layout?.tree, ph)
          const fromMaster = findPlaceholder(master?.tree, ph)
          if (!xf) xf = readXfrm(fromLayout?.xfrm) ?? readXfrm(fromMaster?.xfrm)
          inheritedBody = [fromMaster?.body, fromLayout?.body].filter((b): b is XNode => !!b)
          inheritedSpPr = [fromMaster?.spPr, fromLayout?.spPr].filter((b): b is XNode => !!b)
        }
        if (!xf) continue
        const [x, y, w, h] = tf.map(xf.x, xf.y, xf.w, xf.h)
        const shape: DeckShape = {
          x, y, w, h,
          rot: xf.rot,
          flipH: xf.flipH,
          flipV: xf.flipV,
          geom: child(spPr, 'prstGeom')?.attrs.prst ?? (child(spPr, 'custGeom') ? 'custom' : 'rect'),
          placeholder: ph?.type
        }
        const style = child(n, 'style')
        let fill = readFill(spPr, ctx.theme)
        for (const s of inheritedSpPr) fill = fill ?? readFill(s, ctx.theme)
        if (fill === undefined && style) fill = readColor(child(style, 'fillRef'), ctx.theme)
        if (fill && fill !== 'none') shape.fill = fill
        const ln = child(spPr, 'ln')
        if (ln && !child(ln, 'noFill')) {
          const color = readColor(child(ln, 'solidFill'), ctx.theme) ?? (style ? readColor(child(style, 'lnRef'), ctx.theme) : undefined)
          if (color) shape.line = { color, width: Number(ln.attrs.w) || 12700 }
        } else if (!ln && style && n.name === 'cxnSp') {
          const color = readColor(child(style, 'lnRef'), ctx.theme)
          if (color) shape.line = { color, width: 12700 }
        }
        const blip = child(spPr, 'blipFill/blip')
        if (blip) shape.picture = layer.rels.get(blip.attrs['r:embed'])?.target
        const body = child(n, 'txBody')
        if (body) {
          const family = ph ? phFamily(ph.type) : 'other'
          const styleList = family === 'title' ? child(masterStyles, 'titleStyle') : family === 'body' ? child(masterStyles, 'bodyStyle') : child(masterStyles, 'otherStyle')
          const fontRef = style ? readColor(child(style, 'fontRef'), ctx.theme) : undefined
          const inherited = (level: number) =>
            merge(
              { color: fontRef },
              levelDefaults(styleList, level, ctx),
              ...inheritedBody.map((b) => merge(levelDefaults(child(b, 'lstStyle'), level, ctx), anchorOf(b)))
            )
          shape.text = readText(body, inherited, ctx)
          if (family === 'title' && !shape.text.font) shape.text.font = ctx.fonts.major
          if (!shape.text.font) shape.text.font = ctx.fonts.minor
        }
        out.push(shape)
        continue
      }
      if (n.name === 'pic') {
        const xf = readXfrm(child(n, 'spPr/xfrm'))
        const blip = child(n, 'blipFill/blip')
        const target = blip ? layer.rels.get(blip.attrs['r:embed'])?.target : undefined
        if (!xf || !target) continue
        const [x, y, w, h] = tf.map(xf.x, xf.y, xf.w, xf.h)
        out.push({ x, y, w, h, rot: xf.rot, flipH: xf.flipH, flipV: xf.flipV, geom: 'rect', picture: target })
        continue
      }
      if (n.name === 'graphicFrame') {
        const xf = readXfrm(child(n, 'xfrm'))
        const tbl = descendants(n, 'tbl')[0]
        if (!xf || !tbl) continue
        const [x, y, w, h] = tf.map(xf.x, xf.y, xf.w, xf.h)
        const widths = children(child(tbl, 'tblGrid'), 'gridCol').map((g) => Number(g.attrs.w) || 0)
        const rows = children(tbl, 'tr').map((tr) =>
          children(tr, 'tc').map((tc, i) => {
            const body = child(tc, 'txBody')
            const text = body ? readText(body, (level) => levelDefaults(child(masterStyles, 'otherStyle'), level, ctx), ctx) : readText({ name: 'txBody', attrs: {}, children: [], text: '' }, () => ({}), ctx)
            return { text, fill: readFill(child(tc, 'tcPr'), ctx.theme), w: widths[i] ?? 0 }
          })
        )
        out.push({ x, y, w, h, rot: 0, flipH: false, flipV: false, geom: 'rect', table: { rows, rowHeights: children(tbl, 'tr').map((tr) => Number(tr.attrs.h) || 0) } })
      }
    }
  }
  const spTree = child(tree, 'cSld/spTree')
  if (spTree) walk(spTree, IDENTITY)
  return out
}

function anchorOf(body: XNode): TextDefaults {
  const a = child(body, 'bodyPr')?.attrs.anchor
  return { anchor: a === 'ctr' ? 'middle' : a === 'b' ? 'bottom' : a === 't' ? 'top' : undefined }
}

function background(layers: (Layer | undefined)[], ctx: Ctx): { color: string; picture?: string } {
  for (const l of layers) {
    const bg = child(l?.tree, 'cSld/bg')
    if (!l || !bg) continue
    const pr = child(bg, 'bgPr')
    if (pr) {
      const blip = child(pr, 'blipFill/blip')
      const fill = readFill(pr, ctx.theme)
      if (blip) return { color: fill && fill !== 'none' ? fill : '#000000', picture: l.rels.get(blip.attrs['r:embed'])?.target }
      if (fill && fill !== 'none') return { color: fill }
    }
    const ref = child(bg, 'bgRef')
    if (ref) {
      const c = readColor(ref, ctx.theme)
      if (c) return { color: c }
    }
  }
  return { color: '#' + (ctx.theme.bg1 ?? ctx.theme.lt1 ?? 'FFFFFF') }
}

// ---------------------------------------------------------------- the deck

export function readPptx(data: Uint8Array): Deck {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(data)
  } catch {
    throw new Error('This file could not be opened. It may be an old .ppt file or damaged.')
  }
  if (!files['ppt/presentation.xml']) throw new Error('This is not a PowerPoint (.pptx) file.')
  const cache = new Map<string, XNode | undefined>()
  const relCache = new Map<string, Rels>()
  const ctx: Ctx = {
    files,
    xml(path) {
      if (!cache.has(path)) cache.set(path, files[path] ? parseXmlTree(decodeText(files[path])) : undefined)
      return cache.get(path)
    },
    rels(path) {
      if (!relCache.has(path)) relCache.set(path, readRels(files, path))
      return relCache.get(path)!
    },
    theme: {},
    fonts: { major: 'Calibri Light', minor: 'Calibri' }
  }
  const pres = ctx.xml('ppt/presentation.xml')!
  const presRels = ctx.rels('ppt/presentation.xml')
  const size = child(pres, 'sldSz')
  const width = Number(size?.attrs.cx) || 12192000
  const height = Number(size?.attrs.cy) || 6858000

  const firstMaster = relOfType(presRels, 'slideMaster')
  const themePath = firstMaster ? relOfType(ctx.rels(firstMaster), 'theme') : relOfType(presRels, 'theme')
  const theme = themePath ? ctx.xml(themePath) : undefined
  const scheme = descendants(theme, 'clrScheme')[0]
  for (const c of scheme?.children ?? []) {
    const hex = readColor(c, {})
    if (hex) ctx.theme[c.name] = hex.replace('#', '')
  }
  const fontScheme = descendants(theme, 'fontScheme')[0]
  const major = child(fontScheme, 'majorFont/latin')?.attrs.typeface
  const minor = child(fontScheme, 'minorFont/latin')?.attrs.typeface
  if (major) ctx.fonts.major = major
  if (minor) ctx.fonts.minor = minor

  const core = files['docProps/core.xml'] ? parseXmlTree(decodeText(files['docProps/core.xml'])) : undefined
  const title = (child(core, 'title')?.text ?? '').trim()

  const slides: DeckSlide[] = []
  const ids = children(child(pres, 'sldIdLst'), 'sldId')
  ids.forEach((sid, i) => {
    const path = presRels.get(sid.attrs['r:id'])?.target
    const tree = path ? ctx.xml(path) : undefined
    if (!path || !tree) return
    const rels = ctx.rels(path)
    const layoutPath = relOfType(rels, 'slideLayout')
    const masterPath = layoutPath ? relOfType(ctx.rels(layoutPath), 'slideMaster') : undefined
    const layer: Layer = { path, tree, rels }
    const layout: Layer | undefined = layoutPath && ctx.xml(layoutPath) ? { path: layoutPath, tree: ctx.xml(layoutPath)!, rels: ctx.rels(layoutPath) } : undefined
    const master: Layer | undefined = masterPath && ctx.xml(masterPath) ? { path: masterPath, tree: ctx.xml(masterPath)!, rels: ctx.rels(masterPath) } : undefined

    // The colour map on the master can swap light and dark; apply it for this slide.
    const clrMap = child(master?.tree, 'clrMap')
    const savedTheme = ctx.theme
    if (clrMap) {
      const mapped: Record<string, string> = { ...savedTheme }
      for (const [k, v] of Object.entries(clrMap.attrs)) if (savedTheme[v]) mapped[k] = savedTheme[v]
      ctx.theme = mapped
    }

    const shapes: DeckShape[] = []
    const showMaster = (t: XNode | undefined) => t?.attrs.showMasterSp !== '0'
    if (master && showMaster(tree) && showMaster(layout?.tree)) shapes.push(...shapesOf(master.tree, master, undefined, undefined, ctx, false))
    if (layout && showMaster(tree)) shapes.push(...shapesOf(layout.tree, layout, undefined, master, ctx, false))
    const own = shapesOf(tree, layer, layout, master, ctx, true)
    shapes.push(...own)
    const bg = background([layer, layout, master], ctx)

    // Words in reading order: title first, then top to bottom, left to right.
    const blocks = own
      .filter((s) => s.text || s.table)
      .map((s) => ({
        s,
        lines: s.text
          ? s.text.paras.flatMap((p) => paraText(p).split('\n')).filter((l) => l.trim())
          : s.table!.rows.map((r) => r.map((c) => c.text.paras.map(paraText).join(' ').trim()).filter(Boolean).join(' · ')).filter(Boolean)
      }))
      .filter((b) => b.lines.length && !/^(sldNum|dt|ftr)$/.test(b.s.placeholder ?? ''))
      .sort((a, b) => {
        const ta = a.s.placeholder && phFamily(a.s.placeholder) === 'title' ? 0 : 1
        const tb = b.s.placeholder && phFamily(b.s.placeholder) === 'title' ? 0 : 1
        if (ta !== tb) return ta - tb
        if (Math.abs(a.s.y - b.s.y) > height * 0.04) return a.s.y - b.s.y
        return a.s.x - b.s.x
      })

    let notes = ''
    const notesPath = relOfType(rels, 'notesSlide')
    const notesTree = notesPath ? ctx.xml(notesPath) : undefined
    if (notesTree) {
      for (const sp of descendants(notesTree, 'sp')) {
        const k = phKey(child(sp, 'nvSpPr/nvPr/ph'))
        if (k?.type !== 'body') continue
        notes = children(child(sp, 'txBody'), 'p')
          .map((p) => descendants(p, 't').map((t) => t.text).join(''))
          .join('\n')
          .trim()
      }
    }
    ctx.theme = savedTheme

    slides.push({
      number: i + 1,
      hidden: tree.attrs.show === '0',
      background: bg,
      shapes,
      lines: blocks.flatMap((b) => b.lines),
      blocks: blocks.map((b) => ({ lines: b.lines, placeholder: b.s.placeholder })),
      notes
    })
  })
  if (!slides.length) throw new Error('This PowerPoint file has no slides.')
  return { width, height, title, slides, files }
}

export const EMU = { perPt: EMU_PER_PT }
