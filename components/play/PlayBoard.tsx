'use client'

import { useEffect, useRef, useState } from 'react'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import { Chess } from 'chess.js'
import BoardArrows, { type BoardShape } from '@/components/board/BoardArrows'
import BoardMarks from '@/components/board/BoardMarks'
import StillBoard from '@/components/board/StillBoard'
import { playBoardSound, soundBetween } from '@/lib/board/sound'
import PromotionPicker from './PromotionPicker'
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

const MOVE_ANIMATION_MS = 200
const settleMs = () => slideMs(MOVE_ANIMATION_MS) + 60

const CURSOR_SVG =
  '<rect x="3" y="3" width="94" height="94" fill="none" stroke="#1a1512" stroke-width="6"/>' +
  '<rect x="9" y="9" width="82" height="82" fill="none" stroke="#f3ede2" stroke-width="5"/>'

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

const turnOf = (fen: string): 'white' | 'black' => (fen.split(' ')[1] === 'b' ? 'black' : 'white')

interface PlayBoardProps {
  fen: string
  orientation: 'white' | 'black'
  lastMove: [string, string] | null
  canMove: boolean
  size: number | '100%'
  movingSide?: 'white' | 'black'
  onMove: (uci: string) => void
  onAnnounce: (text: string) => void
  scene?: number
  promote?: boolean
  onChoosing?: (open: boolean) => void
  shapes?: readonly BoardShape[]
}

const NO_SHAPES: readonly BoardShape[] = []

export default function PlayBoard({ fen, orientation, lastMove, canMove, size, movingSide = orientation, onMove, onAnnounce, scene, promote = false, onChoosing, shapes = NO_SHAPES }: PlayBoardProps) {
  const elRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cgRef = useRef<any>(null)
  const latest = useRef({ fen, lastMove, canMove, onMove, orientation, movingSide, promote })
  latest.current = { fen, lastMove, canMove, onMove, orientation, movingSide, promote }
  const [ready, setReady] = useState(false)
  const [pawn, setPawn] = useState<{ fen: string; from: string; to: string } | null>(null)
  const choosing = pawn && pawn.fen === fen && canMove ? pawn : null
  const picking = choosing !== null
  useEffect(() => { onChoosing?.(picking) }, [onChoosing, picking])

  const drawnScene = useRef(scene)
  function sync() {
    const cg = cgRef.current
    if (!cg) return
    const s = latest.current
    const jump = drawnScene.current !== scene
    drawnScene.current = scene
    cg.set({ animation: jump ? { enabled: false } : boardAnimation(MOVE_ANIMATION_MS) })
    cg.set({
      fen: s.fen,
      turnColor: turnOf(s.fen),
      lastMove: s.lastMove ? (s.lastMove as Key[]) : undefined,
      check: inCheck(s.fen),
      movable: { color: s.canMove ? s.movingSide : undefined, dests: legalDests(s.fen) as Map<Key, Key[]> },
    })
  }

  useEffect(() => {
    if (!elRef.current) return
    let cancelled = false
    import('chessground').then(({ Chessground }) => {
      if (cancelled || !elRef.current) return
      cgRef.current?.destroy()
      const s = latest.current
      cgRef.current = Chessground(elRef.current, {
        fen: s.fen,
        orientation: s.orientation,
        turnColor: turnOf(s.fen),
        coordinates: true,
        movable: {
          free: false,
          color: s.canMove ? s.movingSide : undefined,
          dests: legalDests(s.fen) as Map<Key, Key[]>,
          showDests: true,
          events: {
            after: (orig: Key, dest: Key) => {
              const now = latest.current
              const made = arrowFromMove(now.fen, orig, dest)
              if (now.promote && made.promotion) {
                setPawn({ fen: now.fen, from: orig, to: dest })
                return
              }
              now.onMove(arrowUci(made))
              setTimeout(sync, 0)
              setTimeout(sync, settleMs())
            },
          },
        },
        premovable: { enabled: false },
        draggable: { enabled: true, showGhost: true },
        selectable: { enabled: true },
        animation: boardAnimation(MOVE_ANIMATION_MS),
        highlight: { lastMove: true, check: true },
        check: inCheck(s.fen),
        lastMove: s.lastMove ? (s.lastMove as Key[]) : undefined,
        drawable: { enabled: false, visible: true },
      })
      setReady(true)
    })
    return () => {
      cancelled = true
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [orientation])

  const heard = useRef(fen)
  useEffect(() => {
    const before = heard.current
    heard.current = fen
    playBoardSound(soundBetween(before, fen))
  }, [fen])
  useEffect(() => {
    sync()
  }, [fen, lastMove, canMove, movingSide, scene]) // eslint-disable-line react-hooks/exhaustive-deps

  const kb = useRef<KeyboardState | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  useEffect(() => {
    if (kb.current) kb.current = { cursor: kb.current.cursor, picked: null }
  }, [fen])
  useEffect(() => {
    const shapes: DrawShape[] = canMove && cursor ? [{ orig: cursor as Key, customSvg: { html: CURSOR_SVG } }] : []
    cgRef.current?.setAutoShapes(shapes)
  }, [cursor, canMove, ready])

  useEffect(() => {
    cgRef.current?.redrawAll()
  }, [size, canMove])

  const choose = (piece: string | null) => {
    const made = choosing
    setPawn(null)
    if (made && piece) onMove(made.from + made.to + piece)
    setTimeout(sync, 0)
    boxRef.current?.focus({ preventScroll: true })
  }

  const ctx = () => ({ fen, orientation, movingSide, locked: !canMove })
  const keyState = (): KeyboardState => {
    kb.current ??= { cursor: initialCursor(fen, orientation), picked: null }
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
      aria-label="Board. Use the arrow keys to choose a square, Enter to pick up a piece, and Enter again to play it."
      data-play-board=""
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}
    >
      {!ready && <StillBoard fen={fen} orientation={orientation} lastMove={lastMove} />}
      <div ref={elRef} style={{ width: size, height: size, position: 'relative' }} role="group" aria-label="Board" />
      {ready && shapes.length > 0 && <BoardArrows shapes={shapes} orientation={orientation} />}
      <BoardMarks box={boxRef} fen={fen} orientation={orientation} />
      {choosing && <PromotionPicker to={choosing.to} side={movingSide} orientation={orientation} onChoose={choose} />}
    </div>
  )
}
