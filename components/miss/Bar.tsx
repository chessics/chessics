import { best, gone, type Position } from './positions'
import s from './miss.module.css'

interface Props {
  p: Position
  before: boolean
  mine: string | null
}
export default function Bar({ p, before, mine }: Props) {
  const top = best(p)[1][1], had = p.level
  const [answer, chance] = mine ? p.moves[mine]! : [null, before ? had : top]
  const lost = answer === 'blunder'
  const share = (from: number, to: number) => ({ ['--a' as string]: from / 100, ['--b' as string]: to / 100 })
  const blue = !answer ? 'Black gave you this' : answer === 'took' ? 'You took this' : answer === 'miss' && !gone(p, mine!) ? 'You gave back most' : 'You gave this back'
  return (
    <div className={s.level} data-on={!before || undefined} data-answer={answer ?? undefined}>
      <p className={s.chances}>Your chances</p>
      <div className={s.bar} aria-hidden="true">
        {!before && <i data-part="gift" style={share(lost ? had : Math.min(had, chance), top)} />}
        {lost && <i data-part="lost" style={share(chance, had)} />}
        <b data-part="had" style={{ ...share(0, had), ['--v' as string]: Math.min(1, chance / had) }} />
        <b data-part="gift" style={{ ...share(had, top), ['--v' as string]: Math.max(0, (chance - had) / (top - had)) }} />
      </div>
      <p data-part={lost ? 'lost' : 'had'} style={lost ? share(chance, had) : share(0, had)}>{lost ? 'You lost this too' : answer ? 'You still have this' : 'You\u00a0had\u00a0this'}</p>
      <p data-part="gift" style={share(answer === 'miss' ? Math.max(had, chance) : had, top)}>{blue}</p>
    </div>
  )
}
