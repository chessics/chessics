import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import type { Slice } from '@/lib/report/blunder-report'
import { gameOfKey, gathered, type Ended } from '@/lib/report/sheet'
import type { Points } from './use-pointed'

const WIDE = 25
const NARROW = 13

export default function Strip({ games, keys, ended, won, clean, pressed, now, first, lit, points, reviewLinks, onGame, onSlice, onClean }: {
  games: readonly { id: string }[]
  keys: ReadonlyMap<string, string>
  ended: { made: Ended; clean: Ended } | null
  won?: Slice | null
  clean?: Slice | null
  pressed?: string | null
  now: string | null
  first?: ReadonlySet<string> | null
  lit: ReadonlySet<string> | null
  points?: Points
  reviewLinks?: boolean
  onGame?: (key: string) => void
  onSlice?: (slice: Slice) => void
  onClean?: (slice: Slice) => void
}) {
  const played = new Map(games.map((g, i) => [g.id, i]))
  const wide = games.length <= 12 ? 16 : WIDE
  const cell = (g: { id: string; result?: string }, i: number, above: number, off: boolean, held: number, order: number) => {
    const at = played.get(g.id)!
    const from = (cols: number, place: number, over: number) => [(place % cols) - (i % cols), Math.floor(place / cols) - Math.floor(i / cols) - over]
    const [x, y] = from(wide, at, Math.ceil(above / wide))
    const [nx, ny] = from(NARROW, at, Math.ceil(above / NARROW))
    const [hx, hy] = from(wide, held, 0)
    const [nhx, nhy] = from(NARROW, held, 0)
    const key = keys.get(g.id)
    const props = {
      style: { order, '--at': at / games.length, '--x': x, '--y': y, '--nx': nx, '--ny': ny, '--hx': hx, '--hy': hy, '--nhx': nhx, '--nhy': nhy } as CSSProperties,
      'data-off': lit && !lit.has(g.id) ? '' : undefined,
      'data-blunder': key ? '' : undefined,
      'data-below': off ? '' : undefined,
      'data-won': g.result === 'win' ? '' : undefined,
      children: g.result === 'win' ? 'W' : null,
    }
    if (key && onGame) return <button key={g.id} type="button" tabIndex={-1} {...props} data-now={now && gameOfKey(now) === g.id ? '' : undefined} onClick={() => onGame(key)} />
    if (!key && reviewLinks) return <Link key={g.id} href={`/games/${g.id}/review`} prefetch={false} tabIndex={-1} {...props} />
    return <span key={g.id} {...props} />
  }
  const strip = (list: readonly { id: string; result?: string }[], above = 0, off = false) => {
    const order = new Map(list.map((g) => g.id).sort((a, b) => played.get(a)! - played.get(b)!).map((id, i) => [id, i]))
    const place = gathered(list, (g) => !!first?.has(g.id))
    return <div className="strip" aria-hidden="true">{list.map((g, i) => cell(g, i, above, off, order.get(g.id)!, place[i]!))}</div>
  }
  const style = { '--cols': wide, '--narrow': NARROW } as CSSProperties
  if (!ended) return <div className="record" style={style}>{strip(games)}</div>
  const { made, clean: rest } = ended
  const words = (side: Ended, which: string): ReactNode => <span>Won <b>{side.won} of {which} {side.games.length}</b></span>
  const line = (slice: Slice | null | undefined, press: ((slice: Slice) => void) | undefined, said: ReactNode) => (slice && slice.n > 0 && press
    ? <button type="button" className="record-words" {...points?.(slice)} aria-pressed={pressed === slice.id} data-slice={slice.id} onClick={() => press(slice)}>{said}</button>
    : <p className="record-words">{said}</p>)
  return (
    <div className="record" data-parted="" style={style}>
      {line(won, onSlice, words(made, 'these'))}
      {strip(made.games)}
      {line(clean, onClean, words(rest, 'the other'))}
      {strip(rest.games, made.games.length, true)}
    </div>
  )
}
