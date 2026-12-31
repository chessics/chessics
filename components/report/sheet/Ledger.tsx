'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import ResultBadge from '@/components/games/library/ResultBadge'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import type { ReportGame } from '@/components/report/ReportView'
import type { PlayedBoard, Slice } from '@/lib/report/blunder-report'
import type { Look } from '@/lib/report/sheet'
import Tile from './Tile'

const FIRST = 8
const ALL_UP_TO = 12

export default function Ledger({ games, boards, looks, plies, slice, onAll, reviewLinks, facts, onReview }: {
  games: ReportGame[]
  boards: ReadonlyMap<string, PlayedBoard>
  looks?: ReadonlyMap<string, Look>
  plies: ReadonlyMap<string, number>
  slice: (Slice & { gameIds: ReadonlySet<string> }) | null
  onAll: () => void
  reviewLinks: boolean
  facts: ReactNode
  onReview?: (gameId: string, ply: number | null) => void
}) {
  const timeZone = useDisplayTimeZone()
  const [whole, setWhole] = useState(false)
  const list = slice ? games.filter((g) => slice.gameIds.has(g.id)) : games
  const rows = useRef<HTMLOListElement>(null)
  useEffect(() => { if (whole) rows.current?.children[FIRST]?.querySelector('a')?.focus({ preventScroll: true }) }, [whole])
  const shown = whole || list.length <= ALL_UP_TO ? list : list.slice(0, FIRST)
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone }) : 'Undated')
  const bare = boards.size === 0
  const title = slice ? slice.label : 'Games in this report'
  return (
    <section className="ledger" data-bare={bare ? '' : undefined} aria-labelledby="games-in-batch">
      <header>
        <h2 id="games-in-batch" tabIndex={-1} className="focus-landing">{title}</h2>
        {slice ? <button type="button" className="sheet-link" onClick={onAll}>Show all {games.length} games</button> : facts}
        {slice?.note && <p className="ledger-note">{slice.note}</p>}
        {slice?.link && <Link href={slice.link.href} className="sheet-link">{slice.link.text}</Link>}
      </header>
      <ol ref={rows}>
        {shown.map((g) => {
          const board = boards.get(g.id) ?? null
          const ply = plies.get(g.id)
          const cells = (
            <>
              {!bare && <span className="tile ledger-tile" data-close="" aria-hidden="true"><Tile board={board} look={looks?.get(g.id) ?? null} /></span>}
              <ResultBadge result={g.result} />
              <span className="ledger-who">{g.opponent || 'Unknown opponent'}</span>
              {!bare && <span className="ledger-what">{board ? board.caption ?? board.label : ply ? `Move ${Math.ceil(ply / 2)}` : 'No sudden blunder'}</span>}
              <span className="ledger-day">{day(g.playedAt)}</span>
              <span className="ledger-score">{g.accuracy !== null ? `${g.accuracy}%` : g.evaluated ? '—' : 'Not analyzed'}</span>
            </>
          )
          return (
            <li key={g.id}>
              {reviewLinks
                ? <Link href={`/games/${g.id}/review${ply ? `?chain=${ply}` : ''}`} prefetch={false} className="ledger-row" data-plain={board ? undefined : ''}>{cells}</Link>
                : onReview
                  ? <button type="button" className="ledger-row" data-ask="" data-plain={board ? undefined : ''} onClick={() => onReview(g.id, ply ?? null)}>{cells}<span className="ledger-ask">Review</span></button>
                : <div className="ledger-row" data-plain={board ? undefined : ''}>{cells}</div>}
            </li>
          )
        })}
      </ol>
      {list.length > ALL_UP_TO && !whole && (
        <button type="button" className="ledger-more" onClick={() => setWhole(true)}>Show all {list.length}</button>
      )}
    </section>
  )
}
