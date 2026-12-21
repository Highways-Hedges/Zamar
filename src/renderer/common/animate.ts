// Puts a transition's or effect's CSS for one moment onto an element.

import type { LayerStyle, TransitionFrame } from '../../shared/transitions'

export function applyStyle(el: HTMLElement, s: LayerStyle): void {
  const st = el.style
  st.opacity = s.opacity === undefined ? '' : String(Math.max(0, Math.min(1, s.opacity)))
  st.transform = s.transform ?? ''
  st.transformOrigin = s.transformOrigin ?? ''
  st.clipPath = s.clipPath ?? ''
  let mask = s.mask && s.mask !== 'none' ? s.mask : ''
  // Inverted: lay the mask over a solid one and keep only where exactly one of them covers.
  if (mask && s.maskInverted) mask = `${mask}, linear-gradient(#000, #000)`
  st.setProperty('-webkit-mask', mask)
  st.setProperty('mask', mask)
  st.setProperty('-webkit-mask-composite', mask && s.maskInverted ? 'xor' : '')
  st.setProperty('mask-composite', mask && s.maskInverted ? 'exclude' : '')
  st.filter = s.filter ?? ''
  st.backfaceVisibility = s.hideBack ? 'hidden' : ''
  restyle(el, s)
}

// Restyling effects (colour, underline, bold...) touch properties a piece may
// already have set inline, such as the band behind lower-third words; keep those
// and put them back when the effect lets go.
const RESTYLE = { color: 'color', background: 'background', textStroke: '-webkit-text-stroke', fontWeight: 'font-weight' } as const
const own = new WeakMap<HTMLElement, Partial<Record<keyof typeof RESTYLE, string>>>()

function restyle(el: HTMLElement, s: LayerStyle): void {
  let saved = own.get(el)
  for (const k of Object.keys(RESTYLE) as (keyof typeof RESTYLE)[]) {
    const v = s[k]
    const css = RESTYLE[k]
    if (v !== undefined && v !== '') {
      if (!saved) own.set(el, (saved = {}))
      if (!(k in saved)) saved[k] = el.style.getPropertyValue(css)
      el.style.setProperty(css, String(v))
    } else if (saved && k in saved) {
      el.style.setProperty(css, saved[k] ?? '')
      delete saved[k]
    }
  }
}

export function clearStyle(el: HTMLElement): void {
  applyStyle(el, {})
  el.style.visibility = ''
  el.style.zIndex = ''
  el.style.willChange = ''
}

const untouched = (s: LayerStyle) => s.opacity === undefined && !s.transform && !s.clipPath && (!s.mask || s.mask === 'none')

/**
 * Words have nothing behind them, so old words left in place would show through
 * the new ones. Where a transition leaves one side alone (because on a full
 * picture the other side simply covers it), give that side a matching exit or entrance.
 */
export function forSeeThrough(f: TransitionFrame, t: number): TransitionFrame {
  let { out, in: inn } = f
  if (untouched(out)) {
    if (t >= 1) out = { opacity: 0 }
    else if (inn.mask && inn.mask !== 'none') out = { mask: inn.mask, maskInverted: true }
    else if (!untouched(inn)) out = { opacity: Math.max(0, 1 - t * 2) }
  } else if (untouched(inn) && t < 1) {
    inn = { opacity: Math.min(1, Math.max(0, t * 2 - 0.4)) }
  }
  return out === f.out && inn === f.in ? f : { ...f, out, in: inn }
}
