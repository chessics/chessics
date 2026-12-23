'use client'

import { useEffect, useMemo, useState } from 'react'
import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import { prefersReducedMotion } from '@/lib/motion'

const START = '6k1/1q3ppp/8/8/8/1P6/5PPP/3R2K1 w - - 0 1'
const TRY = '6k1/1q1R1ppp/8/8/8/1P6/5PPP/6K1 w - - 0 1'
const FOUND = '3R2k1/1q3ppp/8/8/8/1P6/5PPP/6K1 w - - 0 1'

const first = (brush: string): BoardShape => ({ orig: 'd1', dest: 'd7', brush, width: 8, hilite: true, enter: 'draw' })
const second = (brush: string, enter: 'draw' | 'ink'): BoardShape => ({ orig: 'd1', dest: 'd8', brush, width: 12, hilite: true, enter })

const BEATS: { at: number; fen: string; shapes: BoardShape[]; step: number }[] = [
  { at: 0, fen: START, shapes: [], step: 0 },
  { at: 1300, fen: TRY, shapes: [], step: 1 },
  { at: 1750, fen: START, shapes: [first('unchecked')], step: 1 },
  { at: 2700, fen: FOUND, shapes: [first('thread')], step: 1 },
  { at: 3150, fen: START, shapes: [first('thread'), second('unchecked', 'draw')], step: 1 },
  { at: 4400, fen: START, shapes: [second('held', 'ink')], step: 2 },
]

interface IntroBoardProps {
  size: number
  onStep?: (step: number | null) => void
}

export default function IntroBoard({ size, onStep }: IntroBoardProps) {
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    if (prefersReducedMotion()) {
      setBeat(BEATS.length - 1)
      return
    }
    const timers = BEATS.map((b, i) =>
      setTimeout(() => {
        setBeat(i)
        onStep?.(b.step)
      }, b.at)
    )
    timers.push(setTimeout(() => onStep?.(null), BEATS[BEATS.length - 1].at + 1800))
    return () => timers.forEach(clearTimeout)
  }, [onStep])

  const { fen, shapes } = useMemo(() => BEATS[beat], [beat])
  return (
    <div className="intro-board" aria-hidden>
      <ChessBoard fen={fen} shapes={shapes} size={size} viewOnly />
    </div>
  )
}
