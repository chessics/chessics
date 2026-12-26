'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import { Chessground } from 'chessground'
import BoardMarks from '@/components/board/BoardMarks'
import { boardAnimation, slideMs } from '@/lib/motion'
import { enterArrows } from '@/lib/board/arrow-motion'
import { playBoardSound } from '@/lib/board/sound'
import type { PreviousMove } from '@/lib/training/previous-move'
import {
  arrowFromMove,
  boardKey,
  describeSquare,
  initialCursor,
  legalDests,
  LOCKED_MESSAGE,
  type DrawnMove,
  type KeyboardState,
} from '@/lib/training/keyboard-board'

export type DrawnArrow = DrawnMove

interface TrainingBoardProps {
  fen: string
  previousMove?: PreviousMove
  orientation: 'white' | 'black'
  movingSide?: 'white' | 'black'
  arrows: DrawnArrow[]
  selected: number | null
  onDraw: (arrow: DrawnArrow) => void
  onSelectArrow: (index: number) => void
  size: number
  locked?: boolean
  onConfirm?: () => void
  onAnnounce?: (text: string) => void
  fixedArrows?: { from: string; to: string }[]
  introDelay?: number
}

type Dests = Map<Key, Key[]>

const NO_FIXED: { from: string; to: string }[] = []

const useBoardEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const MOVE_ANIMATION_MS = 220
const settleMs = () => slideMs(MOVE_ANIMATION_MS) + 60

const BRUSHES = {
  green: { key: 'green', color: '#15781B', opacity: 0.8, lineWidth: 10 },
  red: { key: 'red', color: '#882020', opacity: 0.8, lineWidth: 10 },
  blue: { key: 'blue', color: '#003088', opacity: 0.8, lineWidth: 10 },
  yellow: { key: 'yellow', color: '#e68f00', opacity: 0.8, lineWidth: 10 },
  pencil: { key: 'pencil', color: '#f3ede2', opacity: 0.6, lineWidth: 8 },
  pencil_chosen: { key: 'pencil_chosen', color: '#f3ede2', opacity: 1, lineWidth: 12 },
  played: { key: 'played', color: '#d6344f', opacity: 0.85, lineWidth: 12 },
}

const CURSOR_SVG =
  '<rect x="3" y="3" width="94" height="94" fill="none" stroke="#1a1512" stroke-width="6"/>' +
  '<rect x="9" y="9" width="82" height="82" fill="none" stroke="#f3ede2" stroke-width="5"/>'

function toShapes(
  arrows: DrawnArrow[],
  selected: number | null,
  cursor: string | null = null,
  fixed: readonly { from: string; to: string }[] = []
): DrawShape[] {
  const shapes: DrawShape[] = fixed.map(a => ({ orig: a.from as Key, dest: a.to as Key, brush: 'played' }))
  shapes.push(...arrows.map((a, i) => ({
    orig: a.from as Key,
    dest: a.to as Key,
    brush: i === selected ? 'pencil_chosen' : 'pencil',
    modifiers: { hilite: true as const },
  })))
  if (cursor) shapes.push({ orig: cursor as Key, customSvg: { html: CURSOR_SVG } })
  return shapes
}

function focusIsVisible(el: Element): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

export default function TrainingBoard({
  fen,
  previousMove,
  orientation,
  movingSide: turnColor = orientation,
  arrows,
  selected,
  onDraw,
  onSelectArrow,
  size,
  locked = false,
  onConfirm,
  onAnnounce,
  fixedArrows = NO_FIXED,
  introDelay = 0,
}: TrainingBoardProps) {
  const elRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cgRef = useRef<any>(null)
  const introPending = useRef(false)
  const seen = useRef<DrawnArrow[]>(arrows)

  const latest = useRef({ arrows, selected, onDraw, onSelectArrow, locked, fixedArrows, introDelay })
  latest.current = { arrows, selected, onDraw, onSelectArrow, locked, fixedArrows, introDelay }

  useBoardEffect(() => {
    if (!elRef.current) return
    let cancelled = false
    let frame: number | undefined
    let wait: number | undefined
    const dests = legalDests(fen) as Dests
    const animation = boardAnimation(MOVE_ANIMATION_MS)
    const lastMove = previousMove ? [previousMove.from as Key, previousMove.to as Key] : undefined
    introPending.current = Boolean(previousMove && animation.enabled)

    const snapBack = () => {
      if (cancelled) return
      cgRef.current?.set({
        fen,
        turnColor,
        lastMove,
        movable: { color: latest.current.locked ? undefined : turnColor, dests },
      })
    }

    const build = () => {
      if (cancelled || !elRef.current) return
      cgRef.current?.destroy()
      cgRef.current = Chessground(elRef.current, {
        fen: introPending.current ? previousMove?.fen : fen,
        lastMove: introPending.current ? undefined : lastMove,
        orientation,
        turnColor,
        coordinates: true,
        movable: {
          free: false,
          color: latest.current.locked || introPending.current ? undefined : turnColor,
          dests,
          showDests: true,
          events: {
            after: (orig: Key, dest: Key) => {
              latest.current.onDraw(arrowFromMove(fen, orig, dest))
              playBoardSound('move')
              snapBack()
              setTimeout(snapBack, settleMs())
            },
          },
        },
        premovable: { enabled: false },
        draggable: { enabled: true, showGhost: true },
        selectable: { enabled: true },
        animation,
        highlight: { lastMove: Boolean(lastMove), check: true },
        events: {
          select: (key: Key) => {
            const i = latest.current.arrows.findIndex(a => a.to === key)
            if (i >= 0) latest.current.onSelectArrow(i)
          },
        },
        drawable: {
          enabled: false,
          visible: true,
          brushes: BRUSHES,
          autoShapes: toShapes(latest.current.arrows, latest.current.selected, null, latest.current.fixedArrows),
        },
      })
      if (introPending.current) {
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            const play = () => {
              if (cancelled) return
              introPending.current = false
              snapBack()
            }
            if (latest.current.introDelay) wait = window.setTimeout(play, latest.current.introDelay)
            else play()
          })
        })
      }
    }
    build()

    return () => {
      cancelled = true
      if (frame !== undefined) cancelAnimationFrame(frame)
      window.clearTimeout(wait)
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [fen, orientation, turnColor, previousMove])

  const kb = useRef<KeyboardState | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  useEffect(() => {
    kb.current = null
    setCursor(null)
  }, [fen, orientation, turnColor])

  const shownCursor = locked ? null : cursor
  useEffect(() => {
    cgRef.current?.setAutoShapes(toShapes(arrows, selected, shownCursor, fixedArrows))
    const before = seen.current
    seen.current = arrows
    const added = arrows.filter(a => !before.some(b => b.from === a.from && b.to === a.to))
    if (added.length && elRef.current) {
      enterArrows(elRef.current, added.map(a => ({ orig: a.from, dest: a.to, enter: 'draw' as const })), { duration: 200 })
    }
  }, [arrows, selected, shownCursor, fixedArrows])

  useEffect(() => {
    cgRef.current?.set({ movable: { color: locked || introPending.current ? undefined : turnColor } })
  }, [locked, turnColor])

  const cgSelect = (square: string | null) => {
    const cg = cgRef.current
    if (!cg || cg.state.selected === square) return
    cg.selectSquare(null)
    if (square) cg.selectSquare(square as Key)
  }

  const keyState = (): KeyboardState => {
    kb.current ??= { cursor: initialCursor(fen, turnColor, arrows), picked: null }
    return kb.current
  }

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !focusIsVisible(e.currentTarget)) return
    const state = keyState()
    setCursor(state.cursor)
    onAnnounce?.(locked ? LOCKED_MESSAGE : describeSquare({ fen, orientation, movingSide: turnColor, locked }, state))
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
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (introPending.current && ['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    const chosen = selected === null ? null : arrows[selected]
    if (e.key === 'Enter' && !e.repeat && !locked && onConfirm && chosen && keyState().picked === null && keyState().cursor === chosen.to) {
      e.preventDefault()
      e.stopPropagation()
      onConfirm()
      return
    }
    const out = boardKey(keyState(), e.key, { fen, orientation, movingSide: turnColor, locked })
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
    }
    if (out.say) onAnnounce?.(out.draw && onConfirm ? `${out.say} Enter again to commit.` : out.say)
  }

  return (
    <div
      ref={boxRef}
      tabIndex={0}
      role="application"
      aria-label="Board. Use the arrow keys to choose a square, Enter to pick up a piece, and Enter again to draw your move."
      data-keyboard-board=""
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}
    >
      <div
        ref={elRef}
        style={{ width: size, height: size, position: 'relative', flexShrink: 0 }}
        role="group"
        aria-label={
          locked
            ? 'Training board. Pick a reason first, then drag a piece to draw a candidate move.'
            : 'Training board. Drag a piece to draw a candidate move.'
        }
        data-locked={locked ? 'true' : undefined}
      />
      <BoardMarks box={boxRef} fen={fen} orientation={orientation} />
    </div>
  )
}
