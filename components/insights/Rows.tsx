import { share, total } from '@/lib/insights/count'
import type { Row } from '@/lib/insights/words'
import s from './insights.module.css'

const RESULTS: [string, string, string] = ['Won', 'Drawn', 'Lost']

function Bars({ row }: { row: Row }) {
  const names = row.parts ?? RESULTS
  return (
    <div>
      {row.parts && <p className={s.key} aria-hidden="true">{names.map((name, i) => <span key={name} data-kind={`way${i}`}>{name}</span>)}</p>}
      <ul className={s.bars}>
        {row.bars.map((b) => {
          const all = total(b.parts), of = (i: number) => Math.round((100 * b.parts[i]!) / all)
          const words = (i: number) => (row.parts ? (of(i) > 10 ? `${of(i)}%` : '') : i === 1 || of(i) < 24 ? '' : i === 0 ? `${share(b.parts)}% won` : `${of(2)}% lost`)
          return (
            <li key={b.name}>
              <span className={s.name}>{b.name}</span>
              <span className={s.bar} role="img" aria-label={`${all} games: ${names.map((name, i) => `${b.parts[i]} ${name.toLowerCase()}`).join(', ')}`}>
                {b.parts.map((n, i) => n > 0 && <i key={i} data-kind={row.parts ? `way${i}` : i} style={{ flexGrow: n }}>{words(i)}</i>)}
              </span>
              <span className={s.games}>{all.toLocaleString('en-US')}<span> games</span></span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function range(row: Row) {
  const luck = row.luck ? ', could be luck' : ''
  if (row.short) return row.short + luck
  if (row.parts) return row.title + luck
  const all = row.bars.map((b) => share(b.parts)), low = Math.min(...all), high = Math.max(...all)
  return low === high ? `${low}% won in each` : `${low}% to ${high}% won${luck}`
}

export default function Rows({ rows }: { rows: readonly Row[] }) {
  const none = !rows.some((r) => r.clear), shut = rows.filter((r) => !r.clear)
  return (
    <div className={s.rows}>
      {rows.filter((r) => r.clear).map((row) => (
        <section key={row.key} className={s.row} data-row={row.key}>
          <h3>{row.title}</h3>
          <Bars row={row} />
        </section>
      ))}
      {shut.length > 0 && (
        <section className={s.row} data-row="shut">
          <h3>{none ? 'Nothing else stands out' : 'Also counted'}</h3>
          <div>
            {shut.map((row) => (
              <details key={row.key} className={s.shut} data-shut={row.key}>
                <summary><b>{row.what}</b> <span>{range(row)}</span></summary>
                <Bars row={row} />
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
