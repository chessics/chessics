import type { Answer } from '@/lib/review/chance'
import { best, ends, type Position } from './positions'
import s from './miss.module.css'

const at = (square: string): [number, number] => [square.charCodeAt(0) - 96.5, 8.5 - Number(square[1])]
const f = (n: number) => n.toFixed(3)
function Arrow({ uci, answer }: { uci: string; answer: Answer }) {
  const [[x0, y0], [x1, y1]] = ends(uci).map(at) as [[number, number], [number, number]]
  const far = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / far, uy = (y1 - y0) / far
  const [half, wing, head] = answer === 'took' ? [.1, .29, .44] : [.065, .21, .32]
  const p = (along: number, across = 0) => `${f(x0 + ux * along - uy * across)} ${f(y0 + uy * along + ux * across)}`
  const tip = far - .1, neck = tip - head
  return <path data-answer={answer} data-move={uci} style={{ transformOrigin: `${x0}px ${y0}px` }}
    d={`M${p(.34, -half)}L${p(neck, -half)}L${p(neck, -wing)}L${p(tip)}L${p(neck, wing)}L${p(neck, half)}L${p(.34, half)}Z`} />
}

export default function Opened({ p, mine }: { p: Position; mine: string }) {
  return (
    <svg className={s.opened} viewBox="0 0 8 8" aria-hidden="true">
      <Arrow uci={mine} answer={p.moves[mine]![0]} />
      <Arrow uci={best(p)[0]} answer="took" />
    </svg>
  )
}
