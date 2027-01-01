import { PLACES, RUN } from '@/lib/insights/count'
import { EDGE, HUB, placeOf, RIM, RINGS, spot, turnOf } from './layout'

const KINDS = ['#efe6d4', '#a9713b', '#15100c'] as const
const at = (turn: number, r: number) => spot(turn, r).map((v) => v.toFixed(2)).join(' ')
const piece = (from: number, to: number, inner: number, outer: number) =>
  `M${at(turnOf(from), inner)}L${at(turnOf(from), outer)}A${outer} ${outer} 0 0 1 ${at(turnOf(to), outer)}L${at(turnOf(to), inner)}A${inner} ${inner} 0 0 0 ${at(turnOf(from), inner)}Z`

export default function Flat({ pawns, from, lifted = false }: { pawns: readonly (readonly number[])[]; from: number | null; lifted?: boolean }) {
  const size = RIM + .3
  const dim = (h: number) => (lifted && from !== null && (h - from + 24) % 24 >= RUN ? .5 : 1)
  return (
    <svg viewBox={`${-size} ${-size} ${2 * size} ${2 * size}`} aria-hidden="true">
      <circle r={RIM} fill="#3d2419" />
      {RINGS.flatMap((ring, i) => Array.from({ length: 24 * ring.across }, (_, c) => (
        <path key={`${i}-${c}`} d={piece(c / ring.across, (c + 1) / ring.across, ring.from, ring.to)} fill={(i + c) % 2 ? '#c89b66' : '#7f4f28'} opacity={dim(Math.floor(c / ring.across))} />
      )))}
      <circle r={HUB} fill="#5a3323" />
      {from !== null && <path d={piece(from, from + 3, EDGE - .3, EDGE)} fill="#efe6d4" />}
      {Array.from({ length: 8 }, (_, i) => i * 3).map((h) => {
        const [x, y] = spot(turnOf(h), (EDGE + RIM) / 2)
        return <text key={h} x={x} y={y} dy=".34em" textAnchor="middle" fontSize="1.15" fill="#f3dfb6">{h === 0 ? 'Midnight' : h === 12 ? 'Noon' : h === 6 ? '6 AM' : h === 18 ? '6 PM' : h % 12}</text>
      })}
      {pawns.flatMap((hour, h) => hour.slice(0, PLACES).map((kind, i) => {
        const [cx, cy] = placeOf(h, i)
        return <circle key={`${h}-${i}`} cx={cx} cy={cy} r=".42" fill={KINDS[kind]} stroke="#1f130d" strokeWidth=".06" opacity={dim(h)} />
      }))}
    </svg>
  )
}
