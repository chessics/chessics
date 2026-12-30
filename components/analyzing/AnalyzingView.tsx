'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { isPassingKey } from './passing-key'
import PanelBoundary from './PanelBoundary'
import PuzzleOpener from './PuzzleOpener'
import ReadingBoards, { type ReadingPhase } from './ReadingBoards'
import Steps from './Steps'
import type { BatchGame } from '@/lib/sync/batch-games'
import { INITIAL_ESTIMATE, type AnalysisWait } from '@/lib/sync/progress'
import './analyzing.css'

const PuzzlePanel = dynamic(() => import('./PuzzlePanel'), {
  ssr: false,
  loading: () => <PuzzleSpace />,
})

function PuzzleSpace() {
  return (
    <div className="puzzle-panel puzzle-space" aria-hidden="true">
      <div className="puzzle-head"><h2>A puzzle while you wait</h2></div>
      <div className="puzzle-loading board-placeholder" />
      <div className="puzzle-foot" />
    </div>
  )
}

export type StageStatus = 'pending' | 'active' | 'complete'

export interface AnalyzingViewProps {
  platform: string
  batchSize: number
  gamesDone: number
  games: BatchGame[] | null
  stages: StageStatus[]
  wait: AnalysisWait | null
  readyHref: string | null
  puzzles: boolean
  alreadyRunning?: boolean
  reused?: number
  onTouched?: () => void
}

function platformLabel(platform: string): string {
  if (platform === 'chess.com') return 'Chess.com'
  if (platform === 'lichess') return 'Lichess'
  return platform
}

export function puzzleTouchProps(showing: boolean, onTouched?: () => void) {
  if (!showing || !onTouched) return {}
  return {
    onPointerDownCapture: onTouched,
    onKeyDownCapture: (e: { key: string }) => { if (!isPassingKey(e.key)) onTouched() },
  }
}

export const PUZZLE_OPEN_MIN_WIDTH = 640

export default function AnalyzingView({
  platform,
  batchSize,
  gamesDone,
  games,
  stages,
  wait,
  readyHref,
  puzzles,
  alreadyRunning = false,
  reused = 0,
  onTouched,
}: AnalyzingViewProps) {
  const [wide, setWide] = useState(false)
  const [opened, setOpened] = useState(false)
  const [solving, setSolving] = useState(false)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return setWide(true)
    const mq = window.matchMedia(`(min-width: ${PUZZLE_OPEN_MIN_WIDTH}px)`)
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener?.('change', update)
    return () => mq.removeEventListener?.('change', update)
  }, [])

  const finished = stages[3] === 'complete'
  const reading = stages[1] === 'active'
  const phase: ReadingPhase = finished ? 'ready' : reading ? 'reading' : stages[1] === 'complete' ? 'comparing' : 'waiting'
  const { message, estimate } = finished
    ? { message: 'Your report is ready.', estimate: null }
    : wait ?? { message: `Getting your games from ${platformLabel(platform)}.`, estimate: INITIAL_ESTIMATE }

  const tabTitle = finished ? 'Your report is ready' : reading ? `${gamesDone}/${batchSize} Reading your games` : 'Reading your games'
  useEffect(() => {
    document.title = tabTitle
  }, [tabTitle])

  const showPuzzle = puzzles && (wide || opened)

  return (
    <main className="wait-page">
      <a href="/" className="font-logo wait-logo">
        chess<span>ics</span>
      </a>
      <div className={puzzles ? 'analyzing-layout' : 'analyzing-layout analyzing-layout--single'}>
        <div className="wait-reading">
          <header>
            <h1>{finished ? 'Your report is ready' : alreadyRunning ? 'One report at a time' : 'Reading your games'}</h1>
            {alreadyRunning && (
              <p className="wait-running">
                {finished
                  ? <>You can <a href="/analyze">start your new one</a> now.</>
                  : `Your ${batchSize}-game report is still running. You\u00a0can start your new one when it’s done.`}
              </p>
            )}
            <div className="wait-status">
              <div role="status" aria-atomic="true" className={finished ? 'sr-only' : undefined}>
                <p>{message}</p>
                {estimate && <p>{estimate}</p>}
              </div>
              {finished && <p>{reused > 0 ? `All ${batchSize + reused} games are in it.` : batchSize === 1 ? 'The game is checked.' : `All ${batchSize} games are checked.`}</p>}
              {!finished && reused > 0 && <p className="wait-reused">{`Your other ${reused === 1 ? 'game is' : `${reused} games are`} already analyzed.`}</p>}
            </div>
          </header>

          <ReadingBoards games={games} total={batchSize} done={gamesDone} phase={phase} resting={solving} />

          <Steps stages={stages} share={batchSize > 0 ? gamesDone / batchSize : 0} />

          <p className="wait-note" data-over={finished ? '' : undefined}>You can switch tabs. This one will say when your report is ready.</p>
          {readyHref && (
            <div className="wait-ready">
              <p>Your report is ready</p>
              {solving && <p>You can finish this puzzle first.</p>}
              <a href={readyHref} className="editorial-action" data-testid="report-ready">
                Open your report
              </a>
            </div>
          )}
        </div>

        {puzzles && (
          <div className="analyzing-puzzle min-w-0" {...puzzleTouchProps(showPuzzle, onTouched)}>
            {!wide && !opened && <PuzzleSpace />}
            {!wide && !opened && (
              <PuzzleOpener
                onOpen={() => {
                  setOpened(true)
                  onTouched?.()
                }}
              />
            )}
            {showPuzzle && (
              <PanelBoundary>
                <PuzzlePanel onWorking={setSolving} arrive={opened} ready={readyHref !== null} />
              </PanelBoundary>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
