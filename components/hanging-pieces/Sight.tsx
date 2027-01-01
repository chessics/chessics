import { arrowPoints } from '@/lib/board/arrows'
import type { Sight as Seen } from './boards'
import s from './hanging.module.css'

const at = (square: string): [number, number] => [square.charCodeAt(0) - 96.5, 8.5 - Number(square[1])]
const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function Man({ type, white, className, style }: { type: string; white: boolean; className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden="true" className={`cg-wrap ${s.man} ${className ?? ''}`} style={style} dangerouslySetInnerHTML={{ __html: `<piece class="${white ? 'white' : 'black'} ${NAMES[type]}"></piece>` }} />
}

function Ray({ from, to, white, i }: { from: string; to: string; white: boolean; i: number }) {
  const [x, y] = at(from)
  return <polygon points={arrowPoints({ orig: from, dest: to, brush: 'held', weight: 0.7 }, 'white', 1, true)}
    className={white ? s.taker : s.guard} style={{ ['--i' as string]: i, transformOrigin: `${x}px ${y}px` }} />
}

export default function Sight({ seen, left = [] }: { seen: Seen; left?: Array<{ square: string; type: string; white: boolean }> }) {
  return (
    <div className={s.sight} aria-hidden="true">
      {left.map(l => {
        const [x, y] = at(l.square)
        return <Man key={l.square} type={l.type} white={l.white} className={s.gone} style={{ left: `${(x - .5) * 12.5}%`, top: `${(y - .5) * 12.5}%` }} />
      })}
      <svg viewBox="0 0 8 8">
        {seen.takers.map((from, i) => <Ray key={from} from={from} to={seen.on} white={seen.white} i={i} />)}
        {seen.guards.map((from, i) => <Ray key={from} from={from} to={seen.on} white={!seen.white} i={seen.takers.length + i} />)}
      </svg>
    </div>
  )
}
