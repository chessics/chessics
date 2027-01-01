import type { Answer } from '@/lib/review/chance'
import { arrowPoints } from '@/lib/board/arrows'
import { cornerOf } from '@/lib/board/marks'
import { best, ends, type Position } from './positions'
import s from './miss.module.css'

function Arrow({ uci, answer }: { uci: string; answer: Answer }) {
  const [from, to] = ends(uci)
  const [x, y] = cornerOf(from, 'white')
  return <polygon data-answer={answer} data-move={uci} style={{ transformOrigin: `${x + 0.5}px ${y + 0.5}px` }}
    points={arrowPoints({ orig: from, dest: to, brush: 'held', weight: answer === 'took' ? 1 : 0.7 }, 'white')} />
}

export default function Opened({ p, mine }: { p: Position; mine: string }) {
  return (
    <svg className={s.opened} viewBox="0 0 8 8" aria-hidden="true">
      <Arrow uci={mine} answer={p.moves[mine]![0]} />
      <Arrow uci={best(p)[0]} answer="took" />
    </svg>
  )
}
