'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import ResultBadge, { RESULT_BADGE } from '@/components/games/library/ResultBadge'
import { loadReplays, useReplay } from '@/components/games/library/replays'
import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import { prefersReducedMotion } from '@/lib/motion'
import { depthOf, firstLine, lineAt, lineHref, lineNear, lineStep, markedIn, moveTicks, nextMarked, reel, story, type Shot, type TimelineGame } from '@/lib/report/timeline'
import { formatTimeControl } from '@/lib/review/time-control'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import Lines from './Lines'
import { useTimeline } from './use-timeline'
import './reports.css'

const REST_MS = 260
const ARRIVE_MS = 1100
const STILL_MS = 2600
const NAMED = 12
const SLOP = 8
const REACH = 14
const NO_SHAPES: BoardShape[] = []

function useStory(game: TimelineGame | null, on: boolean, run: number, wait: number, short: boolean, onEnd: () => void): Shot | null {
  const replay = useReplay(on && game ? game.id : null)
  const [now, setNow] = useState<{ id: string; shot: Shot } | null>(null)
  const end = useRef(onEnd)
  const hold = useRef(wait)
  useEffect(() => { end.current = onEnd; hold.current = wait })
  useEffect(() => {
    setNow(null)
    if (!on || !game) return
    const shots = prefersReducedMotion() ? null : story(game, replay)
    const cut = short ? reel(shots) : shots
    let i = 0
    let timer = setTimeout(function next() {
      const shot = cut?.[i++]
      setNow(shot ? { id: game.id, shot } : null)
      if (shot) timer = setTimeout(next, shot.ms)
      else end.current()
    }, shots ? hold.current : STILL_MS)
    return () => clearTimeout(timer)
  }, [game, on, run, replay, short])
  return now && now.id === game?.id ? now.shot : null
}

type Mode = 'over' | 'rest' | 'still' | 'all'

export default function ReportStage({ reportId, count, counted, first, children }: {
  reportId: string
  first?: number | null
  count: number
  counted?: ReadonlySet<string>
  children: ReactNode
}) {
  const review = useRef<HTMLAnchorElement>(null)
  const timeZone = useDisplayTimeZone()
  const { read, retry } = useTimeline(reportId)
  const failed = read === 'failed'
  const timeline = read && read !== 'failed' && read.games.length > 0 ? read : null
  const games = timeline?.games ?? null
  const [picked, setPicked] = useState<number | null>(first ?? null)
  const [mode, setMode] = useState<Mode>('rest')
  const [run, setRun] = useState(0)
  const [mouse, setMouse] = useState(false)
  const playing = mode === 'all'
  const moving = playing || mode === 'rest'

  const at = games ? Math.min(picked ?? firstLine(games), games.length - 1) : 0
  const game = games?.[at] ?? null
  const gameId = game?.id ?? null
  const marked = games ? markedIn(games) : 0

  useEffect(() => {
    if (gameId && moving) void loadReplays([gameId])
  }, [gameId, moving])

  useEffect(() => {
    if (mode !== 'over') return
    const t = setTimeout(() => setMode('rest'), REST_MS)
    return () => clearTimeout(t)
  }, [mode, at])

  const arrived = useRef(false)
  const shot = useStory(game, moving, run, !arrived.current ? ARRIVE_MS : 0, playing, () => {
    if (!playing || !games) return
    const next = nextMarked(games, at, 1)
    if (next === null) setMode('still')
    else setPicked(next)
  })

  useEffect(() => { if (shot) arrived.current = true }, [shot])

  const rested = useRef(0)
  useEffect(() => { if (mode !== 'over') rested.current = at }, [mode, at])

  const entered = useRef(false)
  const pick = (i: number) => {
    arrived.current = true
    const again = entered.current
    entered.current = false
    if (i === at && !playing && !again) return
    setPicked(i)
    setMode('over')
  }
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || mode !== 'over') return
    setPicked(rested.current)
    setMode('still')
  }
  const finger = useRef<{ x: number; y: number; along: boolean } | null>(null)
  const pickUnder = (e: PointerEvent<HTMLElement>) => {
    if (!games) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    pick(e.pointerType === 'mouse' ? lineAt(x, games.length) : lineNear(games, x, (REACH / box.width) * games.length))
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      setMouse(true)
      return pickUnder(e)
    }
    const f = finger.current
    if (!f) return
    if (!f.along) {
      const [dx, dy] = [Math.abs(e.clientX - f.x), Math.abs(e.clientY - f.y)]
      if (dx < SLOP || dx < dy) return
      f.along = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    pickUnder(e)
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!games || e.pointerType === 'mouse') return
    setMouse(false)
    entered.current = true
    finger.current = { x: e.clientX, y: e.clientY, along: false }
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current
    finger.current = null
    if (f && !f.along && Math.hypot(e.clientX - f.x, e.clientY - f.y) < SLOP) pickUnder(e)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!games || !game) return
    if (e.key === 'Enter') return review.current?.click()
    if (e.key === ' ') {
      e.preventDefault()
      return replay()
    }
    const to = lineStep(games, at, e.key)
    if (to === null) return
    e.preventDefault()
    pick(to)
  }
  const stopped = useRef<number | null>(null)
  const playAll = () => {
    if (!games) return
    if (playing) {
      stopped.current = at
      return setMode('still')
    }
    if (stopped.current !== at) setPicked(nextMarked(games, -1, 1))
    stopped.current = null
    setRun((n) => n + 1)
    setMode('all')
  }
  const replay = () => {
    if (playing) return playAll()
    if (shot) return setMode('still')
    setRun((n) => n + 1)
    setMode('rest')
  }
  const stepTo = (by: 1 | -1) => {
    const to = games && nextMarked(games, at, by)
    if (to === null) return
    setPicked(to)
    if (!playing) setMode('over')
  }
  const track = useRef<HTMLDivElement>(null)
  const again = useRef(false)
  const [retried, setRetried] = useState(false)
  const onRetry = () => {
    if (!failed) return
    again.current = true
    setRetried(true)
    retry()
  }
  useEffect(() => {
    if (!games || !again.current) return
    again.current = false
    track.current?.focus({ preventScroll: true })
  }, [games])

  const lost = !games && (failed || retried)

  const m = game?.moment ?? null
  const arrow = shot ? shot.arrow : m?.squares ?? null
  const drawn = !!shot
  const shapes = useMemo<BoardShape[]>(
    () => (arrow ? [{ orig: arrow[0], dest: arrow[1], brush: 'mistake', hilite: true, width: 10, enter: drawn ? 'draw' : undefined }] : NO_SHAPES),
    [arrow, drawn],
  )
  const board = shot?.board ?? m?.board ?? game?.end?.board ?? null
  const last = shot ? shot.last : m ? null : game?.end?.last ?? null

  const depth = games ? depthOf(games) : 0
  const facts = (g: TimelineGame) =>
    [
      g.playedAt && new Date(g.playedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone }),
      formatTimeControl(g.timeControl),
    ].filter(Boolean).join(' · ')
  const caption = (g: TimelineGame) => g.moment?.caption ?? (timeline?.marks === 'sudden' ? 'No sudden blunder in this game.' : 'The end of the game.')
  const named = (g: TimelineGame) => `${g.result ? RESULT_BADGE[g.result].word : 'Game'} against ${g.opponent ?? 'unknown opponent'}`

  return (
    <div className="report-stage" data-one={count === 1 && !lost ? '' : undefined}>
      <div className="report-words">{children}</div>

      <div className="report-board">
        <div className="report-wood" data-drawn={board ? '' : undefined} data-live={games ? '' : undefined} onClick={games ? replay : undefined} role="img" aria-label={game ? `${caption(game)} ${named(game)}.` : 'Loading the games'}>
          {board && <ChessBoard key={gameId} fen={board} orientation={game?.color ?? 'white'} lastMove={last} shapes={shapes} size="100%" coordinates={false} viewOnly quick={shot?.quick} />}
        </div>
      </div>

      <div className="report-game">
        {game ? (
          <>
            <p className="report-caption">{caption(game)}</p>
            <p className="report-facts">
              <ResultBadge result={game.result} />
              <strong>{game.opponent ?? 'Unknown opponent'}</strong>
              <span>{facts(game)}</span>
              <Link ref={review} href={lineHref(game)} prefetch={false} className="report-link">Review</Link>
            </p>
          </>
        ) : null}
      </div>

      <div className="report-chart">
        <div className="report-ticks" aria-hidden="true">
          {games && moveTicks(depth).map((move, k) => (
            <span key={move} style={{ top: `${((move * 2) / depth) * 100}%` }}>{k === 0 ? `Move ${move}` : move}</span>
          ))}
        </div>
        {lost && (
          <div className="report-lost">
            <p role="status" className="report-caption">{failed ? 'The games didn’t load.' : 'Loading the games'}</p>
            <button type="button" className="report-link" aria-disabled={failed ? undefined : true} onClick={onRetry}>Try again</button>
          </div>
        )}
        <div className="report-run" data-live={games ? '' : undefined} onPointerEnter={() => { entered.current = true }} onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { finger.current = null }} onPointerLeave={onLeave}>
          <div
            ref={track}
            className="report-track"
            role="slider"
            tabIndex={games ? 0 : -1}
            aria-label="The games of this report, oldest first"
            aria-valuemin={1}
            aria-valuemax={games?.length ?? count}
            aria-valuenow={at + 1}
            aria-valuetext={game ? `Game ${at + 1} of ${games!.length}. ${named(game)}. ${caption(game)}` : 'Loading'}
            aria-disabled={games ? undefined : true}
            onKeyDown={onKey}
          >
            {!lost && <Lines games={games} count={count} now={games ? at : null} played={shot?.ply ?? m?.ply ?? null} struck={!!shot?.arrow} counted={counted} />}
          </div>
          {games && games.length <= NAMED && (
            <div className="report-names" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
              {games.map((g, i) => <span key={g.id} data-now={i === at ? '' : undefined}>{g.opponent ?? 'Unknown'}</span>)}
            </div>
          )}
          {game && mouse && (
            <Link
              href={lineHref(game)}
              prefetch={false}
              tabIndex={-1}
              aria-hidden="true"
              className="report-hit"
              style={{ left: `${(at / games!.length) * 100}%`, width: `${100 / games!.length}%` }}
            />
          )}
        </div>
      </div>

      <div className="report-key">
        {games && (
          <>
            <p>
              Each line is a game, move 1 at the top.
              {marked === 0 ? '' : timeline!.marks === 'sudden' ? ' The red mark is your first sudden blunder in it.' : ' The red marks are the moves in the headline.'}
            </p>
            {marked > 1 && (
              <div className="report-player">
                <button type="button" className="report-step" aria-label="Previous marked game" aria-disabled={nextMarked(games, at, -1) === null || undefined} onClick={() => stepTo(-1)}>
                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8 1.5 3.5 6 8 10.5" /></svg>
                </button>
                <button type="button" className="report-step" aria-label="Next marked game" aria-disabled={nextMarked(games, at, 1) === null || undefined} onClick={() => stepTo(1)}>
                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 1.5 8.5 6 4 10.5" /></svg>
                </button>
                <button type="button" className="report-play" aria-pressed={playing} onClick={playAll}>
                  <svg viewBox="0 0 12 12" aria-hidden="true">{playing ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2.5 1 11 6l-8.5 5z" />}</svg>
                  {playing ? 'Pause' : `Play all ${marked}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
