'use client'

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import dynamic from 'next/dynamic'
import { Pause, Play } from 'lucide-react'
import ResultBadge, { RESULT_BADGE } from '@/components/games/library/ResultBadge'
import { loadPieces, paintBoard } from '@/components/analyze/paint-board'
import { moveLabel } from '@/lib/games/replay'
import { prefersReducedMotion } from '@/lib/motion'
import { formatTimeControl } from '@/lib/review/time-control'
import { gridOf, type BatchGame } from '@/lib/sync/batch-games'
import { paintTinyBoard, TINY_UNDER } from './tiny-board'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { usePlayback, useReducedMotion } from './use-playback'

const ChessBoard = dynamic(() => import('@/components/workbench/ChessBoard'), { ssr: false })

export type ReadingPhase = 'waiting' | 'reading' | 'comparing' | 'ready'

const SETTLE_MS = 140
const REST_MS = 120
const FLY_MS = 520
const COMPARE_MS = 950
const MIN_TARGET = 24

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
const dpr = () => Math.min(2, window.devicePixelRatio || 1)

const Tile = memo(function Tile({ game, px, ready }: { game: BatchGame | null; px: number; ready: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!ref.current || !game?.final || !ready || px <= 0) return
    const paint = px / dpr() < TINY_UNDER ? paintTinyBoard : paintBoard
    paint(ref.current, game.final, game.color === 'black', px)
  }, [game, px, ready])
  return <canvas ref={ref} data-ready={game?.final && ready && px > 0 ? '' : undefined} />
})

export default function ReadingBoards({ games, total, done, phase, resting }: {
  games: BatchGame[] | null
  total: number
  done: number
  phase: ReadingPhase
  resting: boolean
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const large = useRef<HTMLDivElement>(null)
  const tiles = useRef<(HTMLButtonElement | null)[]>([])
  const reduced = useReducedMotion()
  const timeZone = useDisplayTimeZone()
  const { cols, rows } = gridOf(total)

  const [pieces, setPieces] = useState(false)
  useEffect(() => void loadPieces().then(() => setPieces(true), () => {}), [])

  const [cell, setCell] = useState(0)
  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setCell(tiles.current[0]?.offsetWidth ?? 0))
    watch.observe(el)
    return () => watch.disconnect()
  }, [total])

  const now = phase === 'waiting' ? 0 : phase === 'reading' ? Math.min(done, total - 1) : null
  const [picked, setPicked] = useState<number | null>(null)
  const [compared, setCompared] = useState(0)
  useEffect(() => {
    if (phase !== 'comparing' || reduced || resting) return
    const t = setInterval(() => setCompared((i) => (i + 1) % total), COMPARE_MS)
    return () => clearInterval(t)
  }, [phase, total, reduced, resting])

  const shown = picked ?? now ?? compared
  const game = games?.[shown] ?? null

  const [paused, setPaused] = useState<boolean | null>(null)
  const [override, setOverride] = useState(false)
  useEffect(() => { if (!resting) setOverride(false) }, [resting])
  const playing = !(paused ?? reduced) && (!resting || override)
  const comparing = picked === null && now === null
  const back = useCallback(() => setPicked(null), [])
  const show = usePlayback(game, { playing, still: comparing || (reduced && paused === null), onEnd: picked === null ? undefined : back })

  const was = useRef({ now, picked })
  useBrowserLayoutEffect(() => {
    const read = was.current.now
    if (read === null || read === now || (now !== null && now !== read + 1)) return
    const tile = tiles.current[read]
    const board = large.current
    const base = wrap.current
    const g = games?.[read]
    if (!g?.final || !pieces || !tile || !board || !base || was.current.picked !== null || prefersReducedMotion()) {
      tile?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
      if (was.current.picked === null) board?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })
      return
    }
    const from = board.getBoundingClientRect()
    const to = tile.getBoundingClientRect()
    const at = base.getBoundingClientRect()
    if (from.width === 0) return
    const ghost = document.createElement('canvas')
    ghost.className = 'reading-ghost'
    paintBoard(ghost, g.final, g.color === 'black', from.width * dpr())
    Object.assign(ghost.style, { left: `${from.left - at.left}px`, top: `${from.top - at.top}px`, width: `${from.width}px`, height: `${from.height}px` })
    base.append(ghost)
    const wait = SETTLE_MS + REST_MS
    const all = wait + FLY_MS
    const flights = [
      ghost.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SETTLE_MS, easing: 'ease-out' }),
      ghost.animate(
        [{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})` }],
        { duration: FLY_MS, delay: wait, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' },
      ),
      tile.animate([{ opacity: 0 }, { opacity: 0 }], { duration: all }),
    ]
    const land = () => ghost.remove()
    flights[1].onfinish = land
    flights[1].oncancel = land
    return () => flights.forEach((f) => f.cancel())
  }, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  useBrowserLayoutEffect(() => { was.current = { now, picked } })

  useEffect(() => {
    if (phase === 'ready' && prefersReducedMotion()) wrap.current?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
  }, [phase])

  const pressable = games !== null && cell >= MIN_TARGET
  const [focusable, setFocusable] = useState(0)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]
    const from = tiles.current.indexOf(e.target as HTMLButtonElement)
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? total - 1 : by === undefined ? null : from + by
    if (from < 0 || to === null) return
    e.preventDefault()
    tiles.current[to]?.focus()
  }

  const [peek, setPeek] = useState<number | null>(null)
  const peeked = peek !== null && peek !== shown ? games?.[peek] ?? null : null
  const told = peeked ?? game
  const watching = picked !== null

  const named = (g: BatchGame | null, i: number) =>
    g ? `Game ${i + 1}, ${g.result ? RESULT_BADGE[g.result].word.toLowerCase() : 'game'} against ${g.opponent ?? 'unknown opponent'}` : `Game ${i + 1}`
  const date = told?.playedAt && new Date(told.playedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone })
  const clock = told && formatTimeControl(told.timeControl)
  const px = cell > 0 ? cell * (typeof window === 'undefined' ? 1 : dpr()) : 0

  return (
    <section className="reading" aria-label="Your games">
      <div ref={wrap} className="reading-boards" data-one={total === 1 ? '' : undefined} style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
        <div ref={large} className="reading-large board-placeholder" aria-hidden="true">
          <ChessBoard
            key={comparing ? 'compare' : shown}
            fen={show.board}
            lastMove={show.last}
            orientation={game?.color ?? 'white'}
            size="100%"
            coordinates={false}
            viewOnly
          />
        </div>
        {total > 1 && (
          <div
            className="reading-grid"
            role="group"
            aria-label="Watch another game"
            data-phase={phase}
            data-watching={watching ? '' : undefined}
            onKeyDown={onKey}
            onPointerLeave={() => setPeek(null)}
            onBlur={() => setPeek(null)}
          >
            {Array.from({ length: total }, (_, i) => {
              const g = games?.[i] ?? null
              const state = i === now ? 'now' : now === null || i < now ? 'read' : 'next'
              return (
                <button
                  key={i}
                  ref={(el) => { tiles.current[i] = el }}
                  type="button"
                  className="reading-tile"
                  style={{ '--i': i, '--at': ((i % cols) + Math.floor(i / cols)) / Math.max(1, cols + rows - 2) } as CSSProperties}
                  data-state={state}
                  data-shown={(picked !== null || comparing) && i === shown && phase !== 'ready' ? '' : undefined}
                  disabled={!pressable}
                  tabIndex={i === focusable ? 0 : -1}
                  aria-label={named(g, i)}
                  aria-pressed={i === shown}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPeek(i) }}
                  onFocus={(e) => {
                    setFocusable(i)
                    if (e.currentTarget.matches(':focus-visible')) setPeek(i)
                  }}
                  onClick={() => {
                    setPicked(i === now ? null : i)
                    if (paused) setPaused(false)
                    setOverride(true)
                  }}
                >
                  <Tile game={g} px={px} ready={pieces} />
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="reading-caption" data-empty={told ? undefined : ''}>
        {told && (
          <>
            <ResultBadge result={told.result} />
            <p>
              <strong>{told.opponent ?? 'Unknown opponent'}</strong>
              <span>
                {date}
                {clock && <span className="reading-clock">{date ? ', ' : ''}{clock}</span>}
              </span>
            </p>
            {watching ? (
              <button type="button" className="reading-back" onClick={() => {
                tiles.current[now ?? shown]?.focus({ preventScroll: true })
                back()
              }}>
                {now === null ? 'Back' : `Back to game ${now + 1}`}
              </button>
            ) : (
              !peeked && !comparing && (
                <span className="reading-move" aria-hidden="true">
                  {show.ended ? told.ending : show.san ? moveLabel(show.san, show.ply) : ''}
                </span>
              )
            )}
            {!comparing && (
              <button
                type="button"
                className="reading-pause"
                aria-label={playing ? 'Pause the game' : 'Play the game'}
                onClick={() => {
                  if (playing) return setPaused(true)
                  setPaused(false)
                  setOverride(true)
                }}
              >
                {playing ? <Pause size={16} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={16} fill="currentColor" strokeWidth={0} aria-hidden />}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
