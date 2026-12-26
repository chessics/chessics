'use client'

import { useEffect, useRef, useState } from 'react'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import { Chess } from 'chess.js'
import BoardMarks from '@/components/board/BoardMarks'
import { playBoardSound, soundBetween } from '@/lib/board/sound'
import { boardAnimation, slideMs } from '@/lib/motion'
import {
  arrowFromMove,
  arrowUci,
  boardKey,
  describeSquare,
  initialCursor,
  legalDests,
  type KeyboardState,
} from '@/lib/training/keyboard-board'
import { rejects, type PlayState } from '@/lib/puzzles/play'

const MOVE_ANIMATION_MS = 200
const settleMs = () => slideMs(MOVE_ANIMATION_MS) + 60

const CURSOR_SVG =
  '<rect x="3" y="3" width="94" height="94" fill="none" stroke="#1a1512" stroke-width="6"/>' +
  '<rect x="9" y="9" width="82" height="82" fill="none" stroke="#f3ede2" stroke-width="5"/>'

export function markedSquares(lit: string | null, wrong: string | null): Map<string, string> {
  const out = new Map<string, string>()
  if (wrong) out.set(wrong, 'puzzle-wrong')
  if (lit) out.set(lit, 'puzzle-lit')
  return out
}

function shapes(cursor: string | null): DrawShape[] {
  const out: DrawShape[] = []
  if (cursor) out.push({ orig: cursor as Key, customSvg: { html: CURSOR_SVG } })
  return out
}

function inCheck(fen: string): boolean {
  try {
    return new Chess(fen).inCheck()
  } catch {
    return false
  }
}

function focusIsVisible(el: Element): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

interface PuzzleBoardProps {
  state: PlayState
  size: number
  wrong: string | null
  onMove: (uci: string) => void
  onAnnounce: (text: string) => void
}

export default function PuzzleBoard({ state, size, wrong, onMove, onAnnounce }: PuzzleBoardProps) {
  const elRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cgRef = useRef<any>(null)
  const orientation = state.puzzle.side
  const canMove = state.status === 'solving'

  const [cursor, setCursor] = useState<string | null>(null)
  const cursorNow = useRef(cursor)
  cursorNow.current = cursor
  const latest = useRef({ state, wrong, onMove })
  latest.current = { state, wrong, onMove }

  useEffect(() => {
    if (!elRef.current) return
    let cancelled = false
    import('chessground').then(({ Chessground }) => {
      if (cancelled || !elRef.current) return
      cgRef.current?.destroy()
      const s = latest.current.state
      cgRef.current = Chessground(elRef.current, {
        fen: s.fen,
        orientation: s.puzzle.side,
        turnColor: s.puzzle.side,
        coordinates: true,
        movable: {
          free: false,
          color: s.status === 'solving' ? s.puzzle.side : undefined,
          dests: legalDests(s.fen) as Map<Key, Key[]>,
          showDests: true,
          events: {
            after: (orig: Key, dest: Key) => {
              const now = latest.current.state
              const uci = arrowUci(arrowFromMove(now.fen, orig, dest))
              latest.current.onMove(uci)
              if (rejects(now, uci)) {
                setTimeout(() => sync(), 0)
                setTimeout(() => sync(), settleMs())
              }
            },
          },
        },
        premovable: { enabled: false },
        draggable: { enabled: true, showGhost: true },
        selectable: { enabled: true },
        animation: boardAnimation(MOVE_ANIMATION_MS),
        highlight: { lastMove: true, check: true },
        check: inCheck(s.fen),
        drawable: { enabled: false, visible: true, autoShapes: shapes(s.status === 'solving' ? cursorNow.current : null) },
      })
    })
    return () => {
      cancelled = true
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [state.puzzle.id])

  function sync() {
    const cg = cgRef.current
    if (!cg) return
    const { state: s, wrong } = latest.current
    const turn = s.fen.split(' ')[1] === 'b' ? 'black' : 'white'
    cg.set({
      fen: s.fen,
      turnColor: turn,
      lastMove: s.lastMove ? (s.lastMove as Key[]) : undefined,
      check: inCheck(s.fen),
      highlight: { custom: markedSquares(s.lit, wrong) as Map<Key, string> },
      movable: { color: s.status === 'solving' ? s.puzzle.side : undefined, dests: legalDests(s.fen) as Map<Key, Key[]> },
    })
  }
  const heard = useRef(state.fen)
  useEffect(() => {
    const before = heard.current
    heard.current = state.fen
    playBoardSound(soundBetween(before, state.fen))
  }, [state.fen])
  useEffect(() => {
    sync()
  }, [state.fen, state.lastMove, state.status, state.missed, state.lit, wrong, canMove, orientation])

  useEffect(() => {
    cgRef.current?.redrawAll()
  }, [size])

  const kb = useRef<KeyboardState | null>(null)
  useEffect(() => {
    kb.current = null
    const root = elRef.current?.parentElement
    const here = root && document.activeElement === root && focusIsVisible(root)
    setCursor(here ? keyState().cursor : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.puzzle.id])

  useEffect(() => {
    cgRef.current?.setAutoShapes(shapes(canMove ? cursor : null))
  }, [cursor, canMove])

  const ctx = () => ({ fen: state.fen, orientation, locked: !canMove })
  const keyState = (): KeyboardState => {
    kb.current ??= { cursor: initialCursor(state.fen, orientation), picked: null }
    return kb.current
  }
  const cgSelect = (square: string | null) => {
    const cg = cgRef.current
    if (!cg || cg.state.selected === square) return
    cg.selectSquare(null)
    if (square) cg.selectSquare(square as Key)
  }

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !focusIsVisible(e.currentTarget)) return
    const st = keyState()
    setCursor(st.cursor)
    if (canMove) onAnnounce(describeSquare(ctx(), st))
  }
  const onBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    setCursor(null)
    if (kb.current?.picked) {
      kb.current = { ...kb.current, picked: null }
      cgSelect(null)
    }
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !canMove) return
    const out = boardKey(keyState(), e.key, ctx())
    if (!out.handled) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) return
    kb.current = out.state
    setCursor(out.state.cursor)
    if (out.select !== undefined) cgSelect(out.select)
    if (out.draw) {
      cgSelect(out.draw.from)
      cgRef.current?.selectSquare(out.draw.to as Key)
      return
    }
    if (out.say) onAnnounce(out.say)
  }

  return (
    <div
      ref={boxRef}
      tabIndex={0}
      role="application"
      aria-label="Puzzle board. Use the arrow keys to choose a square, Enter to pick up a piece, and Enter again to play it."
      data-puzzle-board=""
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onPointerDownCapture={() => cgRef.current?.state.dom.bounds.clear()}
      style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}
    >
      <div ref={elRef} style={{ width: size, height: size, position: 'relative' }} role="group" aria-label="Puzzle board" />
      <BoardMarks box={boxRef} fen={state.fen} orientation={state.puzzle.side} />
    </div>
  )
}
