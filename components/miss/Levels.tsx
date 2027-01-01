import { POSITIONS, best, sanOf } from './positions'
import s from './miss.module.css'

const p = POSITIONS[0]!
export const SHOWN = { miss: 'h2h3', blunder: 'h5g5' } as const
const y = (chance: number) => 100 - chance

export default function Levels() {
  const top = best(p)[1][1], miss = p.moves[SHOWN.miss]![1], blunder = p.moves[SHOWN.blunder]![1]
  const put = (chance: number) => ({ ['--y' as string]: `${y(chance)}%` })
  return (
    <figure className={s.levels}>
      <figcaption>Your chances in the first position</figcaption>
      <div className={s.plot}>
        <svg viewBox="0 0 74 100" preserveAspectRatio="none" aria-hidden="true">
          <path data-old="" d={`M26 ${y(p.level)}H74`} />
          <path data-answer="blunder" d={`M52 ${y(top)}L74 ${y(blunder)}`} />
          <path data-answer="miss" d={`M52 ${y(top)}L74 ${y(miss)}`} />
          <path data-answer="took" d={`M52 ${y(top)}H74`} />
          <path d={`M0 ${y(p.level)}H26L36 ${y(top)}H52`} />
        </svg>
        <p className={s.start} style={put(p.level)}>Before</p>
        <p className={s.rise} style={put(top)}>Black blunders</p>
        <p className={s.stop} data-answer="took" style={put(top)}><b>The chance</b> {sanOf(p.fen, best(p)[0]).replace('#', '')}, checkmate</p>
        <p className={s.stop} data-answer="miss" style={put(miss)}><b>A miss</b> {sanOf(p.fen, SHOWN.miss)}, back where you were</p>
        <p className={s.stop} data-answer="blunder" style={put(blunder)}><b>A blunder</b> {sanOf(p.fen, SHOWN.blunder)}, the pawn takes your queen</p>
      </div>
    </figure>
  )
}
