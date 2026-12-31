'use client'

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import { inPlayOrder, uniqueStripGames } from '@/lib/report/game-strip'
import { headlineDoor } from '@/lib/report/sheet'
import { ANALYZE_MORE_ID, MORE_GAMES_HINT } from '@/lib/diagnosis/verdict'
import { scrollBehavior } from '@/lib/motion'
import { trainReportHref } from '@/lib/training/report-scope'
import type { ReportGame } from '@/components/report/ReportView'
import type { Slice } from '@/lib/report/blunder-report'
import Headline from './Headline'
import Ledger from './Ledger'
import Strip from './Strip'
import './sheet.css'

const NO_BOARDS = new Map<string, never>()

export default function PlainSheet({ id, meta, headline, line, needsMoreGames, tail, games, affected, facts, children, guest, onReview }: {
  id: string
  meta: ReactNode
  headline: string | null
  line?: string | null
  needsMoreGames: boolean
  tail: string | null
  games: ReportGame[]
  affected: readonly string[]
  facts: ReactNode
  children?: ReactNode
  guest?: boolean
  onReview?: (gameId: string, ply: number | null) => void
}) {
  const [counted, setCounted] = useState(false)
  const newest = useMemo(() => inPlayOrder(uniqueStripGames(games)).reverse(), [games])
  const door = headline && affected.length > 0 ? headlineDoor(headline) : null
  const slice: (Slice & { gameIds: ReadonlySet<string> }) | null = counted && door
    ? { id: 'headline', label: door.door, n: affected.length, keys: [], rule: headline!, note: null, link: null, gameIds: new Set(affected) }
    : null
  const press = () => {
    setCounted((c) => !c)
    if (!counted) requestAnimationFrame(() => document.getElementById('games-in-batch')?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }))
  }
  return (
    <div className="sheet sheet-plain">
      <div className="sheet-head">
        {meta}
        {headline && <Headline text={headline} pressed={counted} onPress={door ? press : null} />}
        {line && <p className="sheet-line" data-headline-line>{line}</p>}
        {affected.length > 0 && <Strip games={newest.slice().reverse()} keys={new Map(affected.map((id) => [id, id]))} ended={null} now={null} lit={null} />}
        {tail && <p className="sheet-tail">{tail}</p>}
        {!guest && <div className="sheet-actions">
          <Link href={trainReportHref(id)} className="editorial-action">Train positions from this report</Link>
          <a href={`#${ANALYZE_MORE_ID}`} className="sheet-link">{needsMoreGames ? MORE_GAMES_HINT : 'Analyze more games'}</a>
        </div>}
      </div>
      <div className="sheet-rest">
        {children}
        <Ledger key={counted ? 'counted' : 'all'} games={newest} boards={NO_BOARDS} plies={NO_BOARDS} slice={slice} onAll={press} reviewLinks={!guest} onReview={onReview} facts={facts} />
      </div>
    </div>
  )
}
