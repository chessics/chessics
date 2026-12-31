'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Chess } from 'chess.js'
import { scrollBehavior, slideMs } from '@/lib/motion'
import type { PlayedBoard } from '@/lib/report/blunder-report'

const TrainingBoard = dynamic(() => import('@/components/training/TrainingBoard'), { ssr: false })

export interface Mine { from: string; to: string; san: string }

export const mineUci = (m: Mine) => `${m.from}${m.to}${m.san.includes('=') ? 'q' : ''}`

export default function AskBoard({ board, mine, onMine }: { board: PlayedBoard; mine: Mine | null; onMine: (mine: Mine) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const [byKey] = useState(() => typeof document !== 'undefined' && !!document.querySelector('.stage-wood:focus-visible, .stage-ask:focus-visible'))
  useEffect(() => {
    const el = box.current!
    const wood = el.parentElement!
    const top = wood.getBoundingClientRect().top
    if (top < 60 || wood.getBoundingClientRect().bottom > innerHeight) wood.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
    const t = setTimeout(() => setSize(wood.clientWidth), slideMs(380) + 40)
    const watch = new ResizeObserver(() => setSize((s) => (s ? wood.clientWidth : s)))
    watch.observe(wood)
    return () => { clearTimeout(t); watch.disconnect() }
  }, [])
  useEffect(() => {
    if (!byKey) return
    const find = () => {
      const el = box.current?.querySelector<HTMLElement>('[data-keyboard-board]')
      el?.focus({ preventScroll: true })
      return !!el
    }
    const wait = new MutationObserver(() => { if (find()) wait.disconnect() })
    if (!find()) wait.observe(box.current!, { childList: true, subtree: true })
    return () => wait.disconnect()
  }, [byKey])
  return (
    <div ref={box} className="ask-board">
      {size > 0 && (
        <TrainingBoard
          fen={board.fen}
          orientation={board.orientation}
          arrows={mine ? [mine] : []}
          selected={mine ? 0 : null}
          onSelectArrow={() => undefined}
          onDraw={(a) => {
            try {
              onMine({ from: a.from, to: a.to, san: new Chess(board.fen).move({ from: a.from, to: a.to, promotion: 'q' }).san })
            } catch {  }
          }}
          size={size}
        />
      )}
    </div>
  )
}
