'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import type { LibraryGame } from '@/lib/games/read-accuracy'
import { rowJobLabel, type RowJob } from '@/lib/games/analyze-job'
import AnalysisSteps from './AnalysisSteps'
import ReplayBoard from './ReplayBoard'
import { useReplay } from './replays'

const RESULT_LINE = { win: 'You won the game.', loss: 'You lost the game.', draw: 'The game was drawn.' } as const

export default function SelectedGame({ game, job, problem, queuing, progress, elapsedMs, fresh, onAnalyze }: {
  game: LibraryGame
  job: RowJob | undefined
  problem: string | undefined
  queuing: boolean
  progress: number | null
  elapsedMs: number
  fresh: boolean
  onAnalyze: () => void
}) {
  const replay = useReplay(game.id)
  const running = job?.phase === 'starting' || job?.phase === 'analyzing' ? job : null
  const ready = game.is_analyzed || job?.phase === 'done'
  const busy = queuing || running !== null

  const pressed = useRef(false)
  const link = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (!ready || !pressed.current) return
    pressed.current = false
    if (document.activeElement === document.body) link.current?.focus({ preventScroll: true })
  }, [ready])

  const ending = replay?.ending ?? (game.result ? RESULT_LINE[game.result] : null)
  return (
    <>
      <div className="lib-side-head">
        <h2>
          {game.opponent_username || 'Opponent unknown'}
          {game.opponent_rating_at_time !== null && <span> {game.opponent_rating_at_time}</span>}
        </h2>
        {ending && <p>{ending}</p>}
      </div>
      {replay === null ? (
        <p className="lib-side-none">This game has no moves to show.</p>
      ) : (
        <ReplayBoard replay={replay ?? null} orientation={game.user_color ?? 'white'} waiting={running !== null} />
      )}
      {(running || job?.phase === 'done') && <AnalysisSteps job={running ?? { phase: 'done' }} progress={progress} elapsedMs={elapsedMs} />}
      <div className="lib-side-action" data-busy={running ? '' : undefined} data-ready={fresh ? '' : undefined}>
        {ready ? (
          <Link ref={link} href={`/games/${game.id}/review`} prefetch={false} className="editorial-action">
            Open review
          </Link>
        ) : (
          <button
            type="button"
            className="editorial-action"
            aria-disabled={busy || undefined}
            onFocus={() => (pressed.current = true)}
            onBlur={() => (pressed.current = false)}
            onClick={() => {
              if (!busy) onAnalyze()
            }}
          >
            {queuing ? 'Queuing…' : running ? rowJobLabel(running) : problem ? 'Try again' : 'Analyze this game'}
          </button>
        )}
        {problem && !busy && !ready && <p className="lib-side-problem">{problem}</p>}
      </div>
    </>
  )
}
