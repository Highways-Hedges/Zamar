// Joined screens on the big-screen page: this window draws the whole wide picture
// and shows only its own part, fades its overlaps, and keeps its video in step
// with the other windows. See src/shared/later/span-tiles.ts for the arithmetic.

import { useEffect, type CSSProperties, type ReactNode } from 'react'
import type { ProjectorFrame } from '../../shared/types'
import { mediaUrl } from '../../shared/media'
import { blendGradient, clockPosition, needsSeek, overlapBands, ownArea, viewTransform, type MediaClock, type SpanTileView } from '../../shared/later/span-tiles'

/** Nudge every copy of the video on screen to the shared clock, so all the screens stay in step. */
export function useVideoClock(clock: MediaClock | null | undefined): void {
  useEffect(() => {
    if (!clock) return
    const src = mediaUrl(clock.file)
    const align = () => {
      for (const v of Array.from(document.querySelectorAll('video'))) {
        if (!v.src.startsWith(src) || v.readyState < 1) continue
        const target = clockPosition(clock, Date.now(), v.duration, v.loop)
        if (needsSeek(v.currentTime, target, v.duration, v.loop)) v.currentTime = target
      }
    }
    align()
    const id = setInterval(align, 500)
    return () => clearInterval(id)
  }, [clock])
}

interface Props {
  frame: ProjectorFrame
  tile: SpanTileView
  win: { width: number; height: number }
  /** The wide picture itself, drawn at the canvas size with the words in `tile.words`. */
  children: ReactNode
}

/** One window's part of the joined picture. */
export function SpanPicture({ tile, win, children }: Props) {
  const sx = win.width / tile.view.width
  const sy = win.height / tile.view.height
  const canvas: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: tile.canvas.width,
    height: tile.canvas.height,
    transformOrigin: '0 0',
    transform: viewTransform(tile.view, win)
  }
  // The part only this projector lights, in window pixels (for the black lift).
  const own = ownArea({ x: 0, y: 0, width: tile.view.width, height: tile.view.height }, tile.edges)
  const lift = Math.round(tile.blackLift)
  return (
    <div style={{ position: 'relative', width: win.width, height: win.height, overflow: 'hidden', background: '#000' }}>
      <div style={canvas}>{tile.lineup ? <LineUp tile={tile} /> : children}</div>
      {/* Raise the black outside the overlaps, so a dark picture has no lighter band. */}
      {lift > 0 && !tile.lineup ? (
        <div
          style={{
            position: 'absolute',
            left: own.x * sx,
            top: own.y * sy,
            width: own.width * sx,
            height: own.height * sy,
            background: `rgb(${lift},${lift},${lift})`,
            mixBlendMode: 'lighten',
            pointerEvents: 'none'
          }}
        />
      ) : null}
      {/* Fade towards each edge this screen shares with a neighbour. The line-up picture shows the overlaps unfaded. */}
      {tile.lineup
        ? null
        : tile.edges.map((e) => {
            const across = e.side === 'left' || e.side === 'right'
            const size = e.size * (across ? sx : sy)
            const style: CSSProperties = {
              position: 'absolute',
              [e.side]: 0,
              ...(across ? { top: 0, bottom: 0, width: size } : { left: 0, right: 0, height: size }),
              background: blendGradient(e.side, tile.gamma),
              pointerEvents: 'none'
            }
            return <div key={e.side} style={style} />
          })}
    </div>
  )
}

const COLOURS = ['#FF5A5A', '#4FC3F7', '#7FD49B', '#F7C77A']

/** The line-up picture: a grid, centre lines, each screen's number and the overlaps marked. */
export function LineUp({ tile }: { tile: SpanTileView }) {
  const { canvas, tiles } = tile
  const step = Math.max(40, Math.round(canvas.height / 9))
  const lines: ReactNode[] = []
  for (let x = 0, i = 0; x <= canvas.width; x += step, i++) lines.push(<line key={`x${i}`} x1={x} y1={0} x2={x} y2={canvas.height} stroke={i % 4 ? '#555' : '#999'} strokeWidth={i % 4 ? 2 : 4} />)
  for (let y = 0, i = 0; y <= canvas.height; y += step, i++) lines.push(<line key={`y${i}`} x1={0} y1={y} x2={canvas.width} y2={y} stroke={i % 4 ? '#555' : '#999'} strokeWidth={i % 4 ? 2 : 4} />)
  const cx = canvas.width / 2
  const cy = canvas.height / 2
  const r = Math.min(canvas.width, canvas.height) * 0.42
  const bands = overlapBands(tiles)
  const label = Math.round(canvas.height / (tiles.length === 4 ? 14 : 10))
  return (
    <svg width={canvas.width} height={canvas.height} viewBox={`0 0 ${canvas.width} ${canvas.height}`} style={{ display: 'block', background: '#111' }}>
      {lines}
      {bands.map((b, i) => (
        <g key={`b${i}`}>
          <rect x={b.x} y={b.y} width={b.width} height={b.height} fill="rgba(247,199,122,0.28)" stroke="#F7C77A" strokeWidth={4} strokeDasharray="16 10" />
          <text x={b.x + b.width / 2} y={b.y + b.height / 2} fill="#F7C77A" fontSize={label * 0.4} fontFamily="sans-serif" textAnchor="middle" dominantBaseline="middle" transform={b.height > b.width ? `rotate(-90 ${b.x + b.width / 2} ${b.y + b.height / 2})` : undefined}>
            {`${Math.round(b.height > b.width ? b.width : b.height)} px`}
          </text>
        </g>
      ))}
      {tiles.map((t, i) => (
        <g key={`t${i}`}>
          <rect x={t.x + 6} y={t.y + 6} width={t.width - 12} height={t.height - 12} fill="none" stroke={COLOURS[i % 4]} strokeWidth={10} />
          <line x1={t.x + t.width / 2} y1={t.y + t.height / 2 - 60} x2={t.x + t.width / 2} y2={t.y + t.height / 2 + 60} stroke={COLOURS[i % 4]} strokeWidth={6} />
          <line x1={t.x + t.width / 2 - 60} y1={t.y + t.height / 2} x2={t.x + t.width / 2 + 60} y2={t.y + t.height / 2} stroke={COLOURS[i % 4]} strokeWidth={6} />
          <text x={t.x + t.width / 2} y={t.y + t.height / 2 - label * 0.9} fill={COLOURS[i % 4]} fontSize={label} fontWeight={700} fontFamily="sans-serif" textAnchor="middle">
            {i + 1}
          </text>
          <text x={t.x + t.width / 2} y={t.y + t.height / 2 + label * 1.3} fill="#ddd" fontSize={label * 0.35} fontFamily="sans-serif" textAnchor="middle">
            {`${t.width} × ${t.height}`}
          </text>
        </g>
      ))}
      {/* The whole picture's centre lines and a circle: a squashed circle means a wrong size or shape. */}
      <line x1={cx} y1={0} x2={cx} y2={canvas.height} stroke="#fff" strokeWidth={4} />
      <line x1={0} y1={cy} x2={canvas.width} y2={cy} stroke="#fff" strokeWidth={4} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#fff" strokeWidth={4} />
      <rect x={2} y={2} width={canvas.width - 4} height={canvas.height - 4} fill="none" stroke="#fff" strokeWidth={4} />
    </svg>
  )
}
