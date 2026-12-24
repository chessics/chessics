'use client'

import { memo, type CSSProperties } from 'react'
import { depthOf, type TimelineGame } from '@/lib/report/timeline'

export const GHOSTS = [62, 88, 40, 71, 55, 96, 34, 78, 60, 49, 83, 67, 30, 74, 91, 52, 64, 44, 80, 58, 70, 37, 86, 61, 48]

const Line = memo(function Line({ i, depth, ply, now, at, struck, strong }: {
  i: number
  depth: number | null
  ply: number | null
  now: boolean
  at: number | null
  struck: boolean
  strong: boolean
}) {
  return (
    <i
      className="report-line"
      data-now={now ? '' : undefined}
      data-struck={struck ? '' : undefined}
      data-strong={strong ? '' : undefined}
      data-blank={depth === null ? '' : undefined}
      data-long={depth !== null && depth > 1 ? '' : undefined}
      style={{ '--i': i, '--d': Math.min(1, depth ?? 0.5).toFixed(4), '--m': (ply ?? 0).toFixed(4) } as CSSProperties}
    >
      <b />
      {at !== null && <s style={{ transform: `scaleY(${Math.min(1, at).toFixed(4)})` }} />}
      {ply !== null && <em />}
    </i>
  )
})

export default function Lines({ games, count, now = null, played = null, struck = false, counted }: {
  games: readonly TimelineGame[] | null
  count: number
  now?: number | null
  played?: number | null
  struck?: boolean
  counted?: ReadonlySet<string>
}) {
  const depth = games ? depthOf(games) : 1
  const n = games?.length ?? count
  return (
    <div className="report-lines" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${Math.max(1, n)}, minmax(0, 1fr))` }}>
      {Array.from({ length: n }, (_, i) => {
        const g = games?.[i]
        return (
          <Line
            key={i}
            i={i}
            depth={games ? (g?.plies ?? 0) / depth : null}
            ply={g?.moment ? (g.moment.ply - 0.5) / depth : null}
            now={now === i}
            at={now === i && g ? (played ?? g.plies ?? 0) / depth : null}
            struck={struck && now === i}
            strong={!!g && (g.moment !== null || !!counted?.has(g.id))}
          />
        )
      })}
    </div>
  )
}
