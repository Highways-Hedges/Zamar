// Test patterns for setting up the big screen, drawn by the projector page at
// the screen's real resolution (device pixels), so lines are one true pixel.

import { useEffect, useRef, useState } from 'react'
import type { TestPatternId } from '../../shared/v2/backrow'

const NAMES: Record<TestPatternId, string> = {
  grid: 'Focus grid',
  bars: 'Colour bars',
  grey: 'Grey steps',
  edges: 'Edges and 5% safe area',
  circle: 'Circle: should be perfectly round',
  ladder: 'Text-size ladder',
  white: 'White',
  black: 'Black',
  red: 'Red',
  green: 'Green',
  blue: 'Blue'
}

const FONT = '"Inter Variable", Inter, "Segoe UI", Arial, sans-serif'

export function TestPattern({ id }: { id: TestPatternId }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 })
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const W = Math.round(size.w * size.dpr)
    const H = Math.round(size.h * size.dpr)
    c.width = W
    c.height = H
    drawPattern(ctx, id, W, H)
  }, [id, size])
  return <canvas ref={canvas} data-pattern={id} style={{ position: 'fixed', inset: 0, width: size.w, height: size.h, zIndex: 100, background: '#000' }} />
}

function label(ctx: CanvasRenderingContext2D, id: TestPatternId, W: number, H: number, light = false) {
  const u = H / 1080
  const text = `Zamar test pattern · ${NAMES[id]} · ${W} × ${H}`
  ctx.font = `600 ${Math.round(26 * u)}px ${FONT}`
  const w = ctx.measureText(text).width
  const x = (W - w) / 2
  const y = id === 'ladder' ? H - 30 * u : H * 0.5 + (id === 'circle' || id === 'grid' ? 120 * u : 0)
  ctx.fillStyle = light ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.75)'
  ctx.fillRect(x - 16 * u, y - 30 * u, w + 32 * u, 46 * u)
  ctx.fillStyle = light ? '#000' : '#fff'
  ctx.fillText(text, x, y)
}

export function drawPattern(ctx: CanvasRenderingContext2D, id: TestPatternId, W: number, H: number): void {
  const u = H / 1080
  ctx.textBaseline = 'alphabetic'
  ctx.lineWidth = 1
  const solid = { white: '#FFFFFF', black: '#000000', red: '#FF0000', green: '#00FF00', blue: '#0000FF' } as Record<string, string>
  if (solid[id]) {
    ctx.fillStyle = solid[id]
    ctx.fillRect(0, 0, W, H)
    label(ctx, id, W, H, id === 'black' || id === 'blue' || id === 'red')
    return
  }
  switch (id) {
    case 'grid': {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#FFF'
      const step = Math.round(H / 18)
      ctx.beginPath()
      for (let x = 0.5; x < W; x += step) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
      }
      for (let y = 0.5; y < H; y += step) {
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
      }
      ctx.moveTo(W - 0.5, 0)
      ctx.lineTo(W - 0.5, H)
      ctx.moveTo(0, H - 0.5)
      ctx.lineTo(W, H - 0.5)
      ctx.stroke()
      // Patches of one-pixel stripes: sharp focus shows clean lines, poor focus shows grey.
      const patch = Math.round(step * 2)
      const spots = [
        [W / 2, H / 2],
        [step * 2.5, step * 2.5],
        [W - step * 2.5, step * 2.5],
        [step * 2.5, H - step * 2.5],
        [W - step * 2.5, H - step * 2.5]
      ]
      for (const [cx, cy] of spots) {
        const x0 = Math.round(cx - patch / 2)
        const y0 = Math.round(cy - patch / 2)
        ctx.fillStyle = '#000'
        ctx.fillRect(x0, y0, patch, patch)
        ctx.fillStyle = '#FFF'
        for (let i = 0; i < patch / 2; i += 2) ctx.fillRect(x0 + i, y0, 1, patch / 2)
        for (let i = 0; i < patch / 2; i += 2) ctx.fillRect(x0 + patch / 2, y0 + i, patch / 2, 1)
        for (let i = 0; i < patch / 2; i += 4) ctx.fillRect(x0 + i, y0 + patch / 2, 2, patch / 2)
        for (let i = 0; i < patch / 2; i += 4) ctx.fillRect(x0 + patch / 2, y0 + patch / 2 + i, patch / 2, 2)
      }
      label(ctx, id, W, H)
      return
    }
    case 'bars': {
      const top = ['#C0C0C0', '#C0C000', '#00C0C0', '#00C000', '#C000C0', '#C00000', '#0000C0']
      const bw = W / top.length
      top.forEach((c, i) => {
        ctx.fillStyle = c
        ctx.fillRect(Math.round(i * bw), 0, Math.ceil(bw), Math.round(H * 0.67))
      })
      const full = ['#FFFFFF', '#FFFF00', '#00FFFF', '#00FF00', '#FF00FF', '#FF0000', '#0000FF']
      full.forEach((c, i) => {
        ctx.fillStyle = c
        ctx.fillRect(Math.round(i * bw), Math.round(H * 0.67), Math.ceil(bw), Math.round(H * 0.08))
      })
      const g = ctx.createLinearGradient(0, 0, W, 0)
      g.addColorStop(0, '#000')
      g.addColorStop(1, '#FFF')
      ctx.fillStyle = g
      ctx.fillRect(0, Math.round(H * 0.75), W, H - Math.round(H * 0.75))
      label(ctx, id, W, H)
      return
    }
    case 'grey': {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      const rows: [number[], number, string][] = [
        [[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 0, '0–100%'],
        [[0, 2, 4, 6, 8, 10, 12, 14], 1, 'Dark steps: each should look different (brightness)'],
        [[86, 88, 90, 92, 94, 96, 98, 100], 2, 'Light steps: each should look different (contrast)']
      ]
      const rh = H / 3
      ctx.font = `600 ${Math.round(22 * u)}px ${FONT}`
      for (const [steps, r, title] of rows) {
        const sw = W / steps.length
        steps.forEach((p, i) => {
          const v = Math.round((p / 100) * 255)
          ctx.fillStyle = `rgb(${v},${v},${v})`
          ctx.fillRect(Math.round(i * sw), Math.round(r * rh), Math.ceil(sw), Math.ceil(rh))
          ctx.fillStyle = p > 50 ? '#000' : '#888'
          ctx.fillText(`${p}%`, i * sw + 12 * u, r * rh + rh - 14 * u)
        })
        ctx.fillStyle = r === 2 ? '#000' : '#AAA'
        ctx.fillText(title, 14 * u, r * rh + 34 * u)
      }
      label(ctx, id, W, H)
      return
    }
    case 'edges': {
      ctx.fillStyle = '#202530'
      ctx.fillRect(0, 0, W, H)
      // A one-pixel border on the very edge.
      ctx.strokeStyle = '#FFF'
      ctx.strokeRect(0.5, 0.5, W - 1, H - 1)
      // 5% safe area.
      ctx.setLineDash([Math.round(16 * u), Math.round(10 * u)])
      ctx.strokeStyle = '#F2A33A'
      ctx.lineWidth = Math.max(2, Math.round(3 * u))
      ctx.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9)
      ctx.setLineDash([])
      ctx.fillStyle = '#F2A33A'
      ctx.font = `600 ${Math.round(24 * u)}px ${FONT}`
      ctx.fillText('5% safe area: keep words inside', W * 0.05 + 12 * u, H * 0.05 + 34 * u)
      // Arrows whose tips touch each corner.
      const len = 150 * u
      const corners: [number, number, number, number][] = [
        [0, 0, 1, 1],
        [W, 0, -1, 1],
        [0, H, 1, -1],
        [W, H, -1, -1]
      ]
      ctx.fillStyle = '#FF4D4D'
      for (const [x, y, dx, dy] of corners) {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + dx * len, y + dy * len * 0.35)
        ctx.lineTo(x + dx * len * 0.62, y + dy * len * 0.62)
        ctx.lineTo(x + dx * len * 0.35, y + dy * len)
        ctx.closePath()
        ctx.fill()
      }
      // Arrows to the middle of each side.
      const mids: [number, number, number, number][] = [
        [W / 2, 0, 0, 1],
        [W / 2, H, 0, -1],
        [0, H / 2, 1, 0],
        [W, H / 2, -1, 0]
      ]
      for (const [x, y, dx, dy] of mids) {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + dx * 70 * u + dy * 40 * u, y + dy * 70 * u + dx * 40 * u)
        ctx.lineTo(x + dx * 70 * u - dy * 40 * u, y + dy * 70 * u - dx * 40 * u)
        ctx.closePath()
        ctx.fill()
      }
      ctx.fillStyle = '#FFF'
      ctx.font = `600 ${Math.round(34 * u)}px ${FONT}`
      const lines = ['Can you see the tip of every red arrow', 'and the thin white line around the edge?', 'If not, the screen is cutting off the edges (turn off "overscan").']
      lines.forEach((l, i) => {
        const w = ctx.measureText(l).width
        ctx.fillText(l, (W - w) / 2, H * 0.32 + i * 50 * u)
      })
      label(ctx, id, W, H)
      return
    }
    case 'circle': {
      ctx.fillStyle = '#30343C'
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#FFF'
      ctx.lineWidth = Math.max(2, Math.round(4 * u))
      const r = H * 0.46
      ctx.beginPath()
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(W / 2 - r, H / 2)
      ctx.lineTo(W / 2 + r, H / 2)
      ctx.moveTo(W / 2, H / 2 - r)
      ctx.lineTo(W / 2, H / 2 + r)
      ctx.stroke()
      // A square around it: all four sides should be the same length.
      ctx.lineWidth = Math.max(1, Math.round(2 * u))
      ctx.strokeStyle = '#8AB4F8'
      ctx.strokeRect(W / 2 - r, H / 2 - r, r * 2, r * 2)
      const sr = H * 0.1
      for (const [x, y] of [
        [sr * 1.3, sr * 1.3],
        [W - sr * 1.3, sr * 1.3],
        [sr * 1.3, H - sr * 1.3],
        [W - sr * 1.3, H - sr * 1.3]
      ]) {
        ctx.beginPath()
        ctx.arc(x, y, sr, 0, Math.PI * 2)
        ctx.stroke()
      }
      label(ctx, id, W, H)
      return
    }
    case 'ladder': {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#FFF'
      // Sizes as in Settings (on a 1080-line screen), biggest first.
      const sizes = [120, 96, 84, 72, 60, 48, 40, 32, 26, 20]
      let y = 40 * u
      for (const s of sizes) {
        const px = s * u
        y += px * 1.08
        if (y > H - 10 * u) break
        ctx.font = `600 ${Math.round(px)}px ${FONT}`
        ctx.fillText(`${s}  Amazing grace, how sweet`, 60 * u, y)
      }
      label(ctx, id, W, H)
      return
    }
  }
}
