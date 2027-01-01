import { createElement, type CSSProperties } from 'react'
import { BLUE, GRAPHITE, RED, SEEN, stopFor } from '@/lib/board/arrows'
import { HEAD_HALF, HEAD_LONG, SHAFT_HALF, TAIL } from '@/lib/board/marks'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'

const COLOR = { played: RED, held: BLUE, other: GRAPHITE } as const
const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export interface StaticArrow {
  from: string
  to: string
  kind: 'played' | 'held' | 'other'
}

interface Props {
  fen: string
  orientation?: 'white' | 'black'
  arrows?: StaticArrow[]
  highlight?: string
  className?: string
  style?: CSSProperties
  label?: string
  coords?: boolean
  heavy?: boolean
}

function parse(fen: string) {
  const out: Array<{ sq: [number, number]; color: string; role: string }> = []
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue }
      out.push({ sq: [f, 7 - r], color: ch === ch.toUpperCase() ? 'white' : 'black', role: NAMES[ch.toLowerCase()] })
      f++
    }
  })
  return out
}

const coord = (s: string, flip: boolean): [number, number] => {
  const f = s.charCodeAt(0) - 97
  const r = Number(s[1]) - 1
  return flip ? [7 - f + 0.5, r + 0.5] : [f + 0.5, 7 - r + 0.5]
}

export function arrowPath(from: string, to: string, flip: boolean, weight = 1) {
  const [x1, y1] = coord(from, flip)
  let [x2, y2] = coord(to, flip)
  const [wide, tall] = [Math.abs(x2 - x1), Math.abs(y2 - y1)]
  const knight = Math.min(wide, tall) === 1 && Math.max(wide, tall) === 2
  const turn: [number, number] | null = knight ? (wide > tall ? [x2, y1] : [x1, y2]) : null
  const way = (ax: number, ay: number, bx: number, by: number) => {
    const d = Math.hypot(bx - ax, by - ay)
    return [(bx - ax) / d, (by - ay) / d]
  }
  const [sx, sy] = way(x1, y1, ...(turn ?? [x2, y2] as [number, number]))
  const [ux, uy] = way(...(turn ?? [x1, y1] as [number, number]), x2, y2)
  const stop = stopFor(Math.hypot(wide, tall))
  ;[x2, y2] = [x2 - ux * stop, y2 - uy * stop]
  const long = HEAD_LONG * weight
  const half = HEAD_HALF * weight
  const neck = long - 0.02
  const f = (...n: number[]) => n.map((v) => v.toFixed(3)).join(' ')
  return {
    shaft: `M ${f(x1 + sx * TAIL, y1 + sy * TAIL)}${turn ? ` L ${f(...turn)}` : ''} L ${f(x2 - ux * neck, y2 - uy * neck)}`,
    width: SHAFT_HALF * 2 * weight,
    head: [
      [x2, y2],
      [x2 - ux * long - uy * half, y2 - uy * long + ux * half],
      [x2 - ux * long + uy * half, y2 - uy * long - ux * half],
    ].map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' '),
  }
}

export default function StaticBoard({ fen, orientation = 'white', arrows = [], highlight, className, style, label, coords, heavy }: Props) {
  const flip = orientation === 'black'
  const pieces = parse(fen)
  const seen: Record<string, number> = {}
  const glow = highlight && coord(highlight, flip)
  const board = createElement(
    'cg-board',
    null,
    glow && <span aria-hidden="true" style={{
      position: 'absolute', width: '12.5%', height: '12.5%',
      left: (glow[0] - .5) * 12.5 + '%', top: (glow[1] - .5) * 12.5 + '%',
      background: 'radial-gradient(circle closest-side, rgba(196,56,62,.34) 72%, rgba(196,56,62,0) 128%)',
    }} />,
    pieces.map(({ sq: [f, r], color, role }) => {
      const x = flip ? 7 - f : f
      const y = flip ? r : 7 - r
      const kind = `${color}-${role}`
      seen[kind] = (seen[kind] ?? 0) + 1
      return createElement('piece', {
        key: `${kind}-${seen[kind]}`,
        className: `${color} ${role}`,
        style: { transform: `translate(${x * 100}%, ${y * 100}%)`, willChange: 'auto' },
      })
    })
  )
  return (
    <div className={className} style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div className="cg-wrap" style={{ width: '100%', aspectRatio: '1 / 1', height: 'auto' }}>
        {createElement('cg-container', null, board)}
        {coords && (
          <svg viewBox="0 0 8 8" data-coords="" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none' }}>
            {Array.from({ length: 8 }, (_, i) => {
              const file = flip ? 'hgfedcba'[i] : 'abcdefgh'[i]
              const rank = flip ? i + 1 : 8 - i
              const fileOnLight = i % 2 === 1
              const rankOnLight = i % 2 === 0
              return (
                <g key={i} style={{ font: '600 0.27px ui-monospace, monospace' }}>
                  <text x={i + 0.92} y={7.92} textAnchor="end" fill={fileOnLight ? 'rgba(90,52,20,.9)' : 'rgba(240,214,170,.92)'}>{file}</text>
                  <text x={0.07} y={i + 0.29} fill={rankOnLight ? 'rgba(90,52,20,.9)' : 'rgba(240,214,170,.92)'}>{rank}</text>
                </g>
              )
            })}
          </svg>
        )}
        <svg viewBox="0 0 8 8" data-marks="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 3, pointerEvents: 'none', overflow: 'visible' }}>
          {arrows.map((a, i) => {
            const p = arrowPath(a.from, a.to, flip, heavy ? 1.3 : 1)
            const color = COLOR[a.kind]
            return (
              <g key={i} data-arrow={a.kind} opacity={SEEN} style={{ ['--i' as string]: i } as CSSProperties}>
                <path d={p.shaft} stroke={color} strokeWidth={p.width} strokeLinecap="butt" strokeLinejoin="miter" fill="none" pathLength={1} />
                <polygon points={p.head} fill={color} />
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
