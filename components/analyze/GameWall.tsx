'use client'

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import ResultBadge, { RESULT_BADGE } from '@/components/games/library/ResultBadge'
import { loadReplays, useReplay } from '@/components/games/library/replays'
import { MAX_BOARDS, places, step, tileAt, type BatchSize, type FinalBoard, type Place, type WaitingGame } from '@/lib/analyze/wall'
import { boardAt, type GameReplay } from '@/lib/games/replay'
import { prefersReducedMotion } from '@/lib/motion'
import { formatTimeControl } from '@/lib/review/time-control'
import type { Result } from '@/lib/supabase/types'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { usePrefs } from '@/lib/settings/store'
import { loadPieces, paintBoard } from './paint-board'
import { useBoards } from './use-boards'

const REFLOW_MS = 440
const DWELL_MS = 220
const MOVE_MS = 380
const REWIND_MS = 40
const LAST_MOVES = 12
const ARRIVAL_MOVES = 9

function useEnding(replay: GameReplay | null | undefined, on: boolean, count: number): FinalBoard | null {
  const [now, setNow] = useState<{ replay: GameReplay; ply: number } | null>(null)
  useEffect(() => {
    if (!on || !replay || prefersReducedMotion()) return setNow(null)
    const end = replay.sans.length
    const start = Math.max(0, end - count)
    let ply = end
    let back = true
    let timer = setTimeout(function next() {
      ply += back ? -1 : 1
      if (ply < 0 || ply > end) return
      setNow({ replay, ply })
      if (back && ply <= start) {
        back = false
        timer = setTimeout(next, MOVE_MS)
      } else timer = setTimeout(next, back ? REWIND_MS : MOVE_MS)
    }, 0)
    return () => clearTimeout(timer)
  }, [replay, on, count])
  return useMemo(() => (now && now.replay === replay ? boardAt(now.replay, now.ply) : null), [now, replay])
}

function Board({ show, flip, px }: { show: FinalBoard | null | undefined; flip: boolean; px: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const painted = useRef<{ px: number; show: FinalBoard | null }>({ px: 0, show: null })
  const { board, pieces } = usePrefs().prefs
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !show || px <= 0) return
    const paint = () => {
      painted.current = { px, show }
      paintBoard(canvas, show, flip, px)
    }
    if (painted.current.show === show && painted.current.px > px * 1.05) {
      const t = setTimeout(paint, REFLOW_MS)
      return () => clearTimeout(t)
    }
    paint()
    let gone = false
    void loadPieces().then(() => { if (!gone) paint() }, () => undefined)
    return () => { gone = true }
  }, [show, flip, px, board, pieces])
  return <canvas ref={ref} data-ready={show && px > 0 ? '' : undefined} />
}

const GLIDE = 0.36

function useTravel(place: Place, shown: boolean): string {
  const was = useRef({ place, shown, turn: 0, how: 'glide' })
  const w = was.current
  if (w.place !== place || w.shown !== shown) {
    const far = Math.hypot(place.x - w.place.x, place.y - w.place.y) > GLIDE
    const turn = far ? 1 - w.turn : w.turn
    was.current = { place, shown, turn, how: !w.shown ? 'enter' : far && shown ? `over-${turn}` : 'glide' }
  }
  return was.current.how
}

const Tile = memo(function Tile({ i, place, shown, empty, faded, done, show, flip, px }: {
  i: number
  place: Place
  shown: boolean
  empty: boolean
  faded: boolean
  done: boolean
  show: FinalBoard | null | undefined
  flip: boolean
  px: number
}) {
  const travel = useTravel(place, shown)
  return (
    <div
      className="wall-tile"
      data-travel={travel}
      data-out={shown ? undefined : ''}
      data-empty={empty ? '' : undefined}
      data-faded={faded ? '' : undefined}
      data-done={done ? '' : undefined}
      style={{
        '--i': i,
        zIndex: place.side > 0.2 ? 1 : undefined,
        transform: `translate(${(place.x * 100).toFixed(3)}cqw, ${(place.y * 100).toFixed(3)}cqw) scale(${(place.side * 10).toFixed(4)})`,
      } as CSSProperties}
    >
      {!empty && <Board show={show} flip={flip} px={px} />}
    </div>
  )
})

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [])
  return { ref, width }
}

export default function GameWall({ games, size, starting, settled, mark, onAnalyze }: {
  games: readonly WaitingGame[]
  size: BatchSize
  starting: boolean
  settled: boolean
  mark: Result | null
  onAnalyze: (game: WaitingGame) => Promise<string | null>
}) {
  const { ref, width } = useWidth()
  const timeZone = useDisplayTimeZone()
  const boards = useBoards(games, size)
  const [ready, setReady] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [kept, setKept] = useState(false)
  const [keyed, setKeyed] = useState(false)
  const [sending, setSending] = useState(false)
  const [refused, setRefused] = useState<{ id: string; why: string } | null>(null)
  const [dwelt, setDwelt] = useState(false)
  useEffect(() => void loadPieces().then(() => setReady(true), () => {}), [])

  const [laid, setLaid] = useState<{ size: BatchSize; at: Place[] }>(() => ({ size, at: [...places(size), ...places(100).slice(size)] }))
  if (laid.size !== size) {
    const next = places(size)
    setLaid({ size, at: laid.at.map((p, i) => next[i] ?? p) })
  }

  const count = Math.min(size, games.length)
  const mixed = games.slice(0, count).some((g) => !g.analyzed)
  const at = activeId === null || starting ? -1 : games.findIndex((g) => g.id === activeId)
  const active = at >= 0 && at < count ? at : null
  const lifted = active === null ? null : games[active]
  const liftedId = lifted?.id ?? null
  useEffect(() => {
    setDwelt(false)
    if (!liftedId) return
    const t = setTimeout(() => {
      setDwelt(true)
      void loadReplays([liftedId])
    }, DWELL_MS)
    return () => clearTimeout(t)
  }, [liftedId])
  const ending = useEnding(useReplay(liftedId), dwelt, LAST_MOVES)

  const newestId = settled ? games[0]?.id ?? null : null
  useEffect(() => {
    if (newestId && !prefersReducedMotion()) void loadReplays([newestId])
  }, [newestId])
  const arrival = useEnding(useReplay(newestId), ready && settled && boards.has(newestId ?? ''), ARRIVAL_MOVES)

  const close = () => {
    if (sending) return
    setActiveId(null)
    setKept(false)
  }
  useEffect(() => {
    if (activeId === null) return
    const away = (e: globalThis.PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return
      if (sending) return
      setActiveId(null)
      setKept(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [activeId, ref, sending])

  const under = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = tileAt(size, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    return i !== null && i < count ? games[i].id : null
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || kept) return
    setKeyed(false)
    setActiveId(under(e))
  }
  const onPress = (e: MouseEvent<HTMLDivElement>) => {
    const id = under(e)
    if (sending) return
    setKeyed(false)
    if (id === null || (kept && id === activeId)) return close()
    setActiveId(id)
    setKept(true)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (sending) return
    if (e.key === 'Escape' && activeId !== null) {
      e.stopPropagation()
      if (kept) ref.current?.focus()
      return kept ? setKept(false) : close()
    }
    if (e.target !== e.currentTarget) return
    if ((e.key === 'Enter' || e.key === ' ') && lifted) {
      e.preventDefault()
      return setKept(true)
    }
    if (!/^(Arrow|Home$|End$)/.test(e.key)) return
    e.preventDefault()
    setKeyed(true)
    setKept(false)
    setActiveId(games[active === null ? 0 : Math.min(count - 1, step(size, active, e.key))]?.id ?? null)
  }
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (kept && keyed) button.current?.focus({ preventScroll: true })
  }, [kept, keyed])

  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)
  const words = (g: WaitingGame) =>
    [
      g.playedAt && new Date(g.playedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone }),
      formatTimeControl(g.timeControl),
    ].filter(Boolean).join(' · ')
  const named = (g: WaitingGame) => `${g.result ? RESULT_BADGE[g.result].word : 'Game'} against ${g.opponent ?? 'unknown opponent'}`

  const why = kept && refused && refused.id === liftedId ? refused.why : null

  const card = useMemo(() => {
    if (active === null || width === 0) return null
    const p = laid.at[active]
    const side = Math.max(p.side * width, Math.min(232, width * 0.62))
    const pad = 8
    const w = side + pad * 2
    const h = side + pad + 46 + (kept ? 52 : 0) + (why ? 44 : 0)
    const clamp = (v: number, max: number) => Math.max(-pad, Math.min(max + pad, v))
    return {
      side,
      style: {
        width: w,
        transform: `translate(${clamp((p.x + p.side / 2) * width - w / 2, width - w)}px, ${clamp((p.y + p.side / 2) * width - side / 2 - pad, width - h)}px)`,
      },
    }
  }, [active, laid, width, kept, why])

  return (
    <div
      ref={ref}
      className="wall"
      role={count > 0 ? 'application' : 'group'}
      tabIndex={count > 0 ? 0 : undefined}
      aria-label={count > 0 ? 'The games in this batch, newest first. Arrow keys move between them, Enter picks one.' : 'No games to show yet'}
      data-starting={starting ? '' : undefined}
      data-live={count > 0 ? '' : undefined}
      onPointerMove={onMove}
      onPointerLeave={() => { if (!kept) close() }}
      onClick={onPress}
      onKeyDown={onKey}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}
    >
      <div className="wall-tiles" aria-hidden="true">
        {Array.from({ length: MAX_BOARDS }, (_, i) => {
          const g = games[i]
          const place = laid.at[i]
          return (
            <Tile
              key={g?.id ?? `empty-${i}`}
              i={i}
              place={place}
              shown={i < size}
              empty={!g}
              faded={mark !== null && g?.result !== mark}
              done={mixed && mark === null && !!g?.analyzed}
              show={!ready || !g ? null : (i === 0 && arrival) || boards.get(g.id)}
              flip={g?.color === 'black'}
              px={place.side * width * dpr}
            />
          )
        })}
      </div>
      {lifted && card && (
        <div
          className="wall-lift"
          data-keyed={keyed ? '' : undefined}
          data-kept={kept ? '' : undefined}
          style={card.style}
          role="group"
          aria-label={named(lifted)}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="wall-lift-board" aria-hidden="true">
            <Board key={lifted.id} show={ready ? ending ?? boards.get(lifted.id) : null} flip={lifted.color === 'black'} px={card.side * dpr} />
          </div>
          <div className="wall-lift-words" aria-hidden="true">
            <ResultBadge result={lifted.result} />
            <strong>{lifted.opponent ?? 'Unknown opponent'}</strong>
            <span>{words(lifted)}</span>
          </div>
          {kept && (
            <>
              <button
                ref={button}
                type="button"
                className="editorial-secondary"
                aria-disabled={sending || undefined}
                aria-describedby={why ? 'wall-refused' : undefined}
                onClick={async () => {
                  if (sending) return
                  setSending(true)
                  setRefused(null)
                  const said = await onAnalyze(lifted)
                  if (said === null) return
                  setRefused({ id: lifted.id, why: said })
                  setSending(false)
                }}
              >
                {lifted.analyzed ? 'Open its review' : sending ? 'Starting…' : 'Analyze only this game'}
              </button>
              {why && <p id="wall-refused" role="alert" className="wall-refused">{why}</p>}
            </>
          )}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {lifted && keyed ? `${named(lifted)}, ${words(lifted)}` : ''}
      </p>
    </div>
  )
}
