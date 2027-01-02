import { useEffect, useMemo, useRef, useState } from 'react'
import { plyX, positionTrack, positionValue, trackArea, trackPath, valueY, type TrackMove } from '@/lib/review/recorder/tracks'
import { moveLabel } from '@/lib/review/moments'
import type { Color } from '@/lib/supabase/types'
import type { BadgeKind } from './Badge'

export interface LineMark { ply: number; kind: BadgeKind; thread?: boolean }

const H = 100
const REACH = 12
const APART = 14

export function spread(at: number[], gap: number): number[] {
  const out = [...at]
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 1; i < out.length; i++) {
      const short = gap - (out[i] - out[i - 1])
      if (short > 0.01) { out[i - 1] -= short / 2; out[i] += short / 2 }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], i ? out[i - 1] + gap : 0)
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i < out.length - 1 ? out[i + 1] - gap : 100)
  return out
}

export default function GameLine({ moves, color, ply, focus, marks, segment = null, tracing = false, words, onScrub, onSettle, onMark, still = false }: {
  moves: readonly TrackMove[]
  color: Color | null
  ply: number
  focus: number
  marks: LineMark[]
  segment?: { from: number; to: number } | null
  tracing?: boolean
  words: string | null
  onScrub: (ply: number) => void
  onSettle: () => void
  onMark: (ply: number) => void
  still?: boolean
}) {
  const track = useMemo(() => positionTrack(moves, color), [moves, color])
  const box = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; mark: number | null } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [drawn, setDrawn] = useState(still)
  useEffect(() => {
    const id = window.setTimeout(() => setDrawn(true), 1400)
    return () => window.clearTimeout(id)
  }, [])
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [track])
  const n = moves.length
  const places = useMemo(() => {
    const at = marks.map(m => plyX(m.ply, n))
    return width > 0 ? spread(at, APART / width * 100) : at
  }, [marks, n, width])
  if (!track || !color || n === 0) return null

  const y = (at: number) => {
    const cp = moves[at - 1]?.eval_after
    return cp == null ? 50 : valueY(positionValue(cp, color), 100)
  }
  const under = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect()
    const x = clientX - rect.left
    const near = marks.reduce<{ ply: number; d: number } | null>((best, m, i) => {
      const d = Math.abs(places[i] / 100 * rect.width - x)
      return d <= REACH && (!best || d < best.d) ? { ply: m.ply, d } : best
    }, null)
    return { mark: near?.ply ?? null, ply: near?.ply ?? Math.max(0, Math.min(n, Math.round(x / rect.width * n))) }
  }
  const shown = hover !== null && moves[hover - 1] ? hover : null

  return (
    <div className="study-line" data-drawn={drawn || undefined}>
      <div className="line-plot" ref={box} data-tracing={tracing || undefined}>
        <svg viewBox={`0 0 ${n} ${H}`} preserveAspectRatio="none" aria-hidden>
          <path className="line-area" d={trackArea(track.points, H)} />
          <path className="line-level" d={`M0 ${H / 2} H${n}`} />
          <path className="line-path" d={trackPath(track.points, H)} />
          {segment && segment.to > segment.from && (
            <path key={segment.from} className="line-slide" d={trackPath(track.points.filter(p => p.ply >= segment.from - 1 && p.ply <= segment.to), H)} />
          )}
        </svg>
        <span className="line-head" aria-hidden style={{ transform: `translateX(${plyX(ply, n)}%)` }} />
        {marks.map((m, i) => (
          <span key={m.ply} className="line-mark" data-kind={m.kind} data-thread={m.thread || undefined} data-on={m.ply === focus || undefined} aria-hidden
            style={{ left: `${places[i]}%`, top: `${y(m.ply)}%`, '--wait': `${Math.round(m.ply / n * 900)}ms` } as React.CSSProperties} />
        ))}
        {shown !== null && (
          <span className="line-hover" aria-hidden style={{ left: `${plyX(shown, n)}%` }}>
            <span style={{ transform: `translateX(-${plyX(shown, n)}%)` }}>{moveLabel(shown, moves[shown - 1].san)}</span>
          </span>
        )}
        <input type="range" min={0} max={n} value={ply} aria-label="Move through the game"
          aria-valuetext={[ply ? moveLabel(ply, moves[ply - 1].san) : 'Starting position', words].filter(Boolean).join('. ')}
          onPointerDown={e => { press.current = { x: e.clientX, mark: under(e.clientX).mark } }}
          onPointerMove={e => { if (e.pointerType === 'mouse') setHover(press.current ? null : under(e.clientX).ply) }}
          onPointerLeave={() => setHover(null)}
          onPointerUp={e => {
            const start = press.current
            press.current = null
            if (start?.mark != null && Math.abs(e.clientX - start.x) < 4) onMark(start.mark)
            else onSettle()
          }}
          onChange={e => { if (press.current?.mark == null || e.currentTarget.valueAsNumber !== ply) onScrub(e.currentTarget.valueAsNumber) }}
          onKeyDown={e => e.stopPropagation()} />
      </div>
    </div>
  )
}
