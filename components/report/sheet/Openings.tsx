import type { CSSProperties } from 'react'
import Link from 'next/link'
import type { Slice } from '@/lib/report/blunder-report'
import { gameOfKey, gathered, type OpeningRow } from '@/lib/report/sheet'
import type { Points } from './use-pointed'

export default function Openings({ rows, names, now, pressed, lit, first, points, reviewLinks, onSlice }: {
  rows: OpeningRow[]
  names: ReadonlyMap<string, string | null>
  now: string | null
  pressed: string | null
  lit: ReadonlySet<string> | null
  first: ReadonlySet<string> | null
  points: Points
  reviewLinks: boolean
  onSlice: (slice: Slice, at?: string) => void
}) {
  return (
    <div className="openings" style={{ '--most': Math.max(...rows.map((x) => x.games.length)) } as CSSProperties}>
      {rows.map(({ slice, name, side, games }) => {
        const place = gathered(games, (g) => !!first?.has(g.id))
        const words = <><b>{slice.n} <small>of {games.length}</small></b> <span>{name} <small>as {side}</small></span></>
        return (
          <div key={slice.id} className="opening">
            {slice.n > 0
              ? <button type="button" className="opening-words" {...points(slice)} aria-pressed={pressed === slice.id} data-slice={slice.id} onClick={() => onSlice(slice)}>{words}</button>
              : <p className="opening-words">{words}</p>}
            <div className="strip">
              {games.map((g, i) => {
                const here = now !== null && gameOfKey(now) === g.id
                const label = `${g.key ? 'Sudden blunder' : 'No sudden blunder'}${names.get(g.id) ? ` against ${names.get(g.id)}` : ''}${g.result === 'win' ? ', won' : ''}`
                const props = { style: { order: place[i] }, 'aria-label': label, 'data-blunder': g.key ? '' : undefined, 'data-off': lit && !lit.has(g.id) ? '' : undefined, children: g.result === 'win' ? 'W' : null }
                if (g.key) return <button key={g.id} type="button" {...props} tabIndex={-1} aria-current={here ? 'true' : undefined} data-now={here ? '' : undefined} onClick={() => onSlice(slice, g.key!)} />
                return reviewLinks ? <Link key={g.id} href={`/games/${g.id}/review`} prefetch={false} tabIndex={-1} {...props} /> : <span key={g.id} role="img" {...props} />
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
