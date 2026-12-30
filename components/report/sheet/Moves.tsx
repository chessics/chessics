'use client'

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { PlayedBoard, Slice } from '@/lib/report/blunder-report'
import Link from 'next/link'
import { gameOfKey, movedPiece, reviewAt, type MoveColumn } from '@/lib/report/sheet'
import Piece from './Piece'
import { useSeen } from './use-seen'

export default function Moves({ columns, ticks, boards, names, now, lit, pressed, early, reviewLinks, onSlice }: {
  columns: MoveColumn[]
  ticks: { move: number; column: number }[]
  boards: Record<string, PlayedBoard>
  names: ReadonlyMap<string, string | null>
  now: string | null
  lit: ReadonlySet<string> | null
  pressed: string | null
  early: boolean
  reviewLinks: boolean
  onSlice: (slice: Slice, at?: number) => void
}) {
  const plot = useRef<HTMLDivElement>(null)
  const box = useSeen<HTMLDivElement>()
  const all = columns.flatMap((c) => c.slice.keys)
  const [walked, setWalked] = useState<string | null>(null)
  const stop = walked ?? all.find((k) => k === now) ?? all[0]

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = e.target as HTMLElement
    if (!from.matches('.mark')) return
    const stacks = Array.from(plot.current!.children, (c) => Array.from(c.querySelectorAll<HTMLElement>('.mark'))).filter((s) => s.length > 0)
    const x = stacks.findIndex((s) => s.includes(from))
    const y = stacks[x]!.indexOf(from)
    const beside = (i: number) => stacks[i]?.[Math.min(y, stacks[i]!.length - 1)]
    const to = { ArrowUp: stacks[x]![y + 1], ArrowDown: stacks[x]![y - 1], ArrowLeft: beside(x - 1), ArrowRight: beside(x + 1), Home: stacks[0]![0], End: beside(stacks.length - 1) }[e.key]
    if (!e.key.startsWith('Arrow') && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    to?.focus()
  }

  const drawn = useRef<string | null>(null)
  const onDraw = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return
    const box = e.currentTarget.getBoundingClientRect()
    const c = columns[Math.floor(((e.clientX - box.left) / box.width) * columns.length)]
    if (e.type === 'pointerdown') drawn.current = c?.slice.id ?? null
    else if (c && c.slice.n > 0 && drawn.current !== c.slice.id && pressed !== c.slice.id) {
      drawn.current = c.slice.id
      onSlice(c.slice)
    }
  }

  return (
    <div ref={box} className="moves" data-dense={columns.length > 26 ? '' : undefined} style={{ '--cols': columns.length } as CSSProperties}>
      <div ref={plot} className="moves-plot" role="group" aria-label="Each blunder, by move" onKeyDown={onKey} onPointerDown={onDraw} onPointerMove={onDraw} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setWalked(null) }}>
        {early && <div className="moves-early" aria-hidden="true" style={{ gridColumn: `1 / span ${ticks.find((t) => t.move === 10)?.column ?? 10}` }} />}
        {columns.map((c, x) => (
          <div key={c.move} className="moves-col" style={{ '--x': x, gridColumn: x + 1 } as CSSProperties}>
            {c.slice.keys.map((k, y) => {
              const label = boards[k]?.label ?? c.slice.label
              const who = names.get(gameOfKey(k))
              const mark = { className: 'mark', style: { '--y': y } as CSSProperties, 'data-off': lit && !lit.has(k) ? '' : undefined, 'data-lit': pressed && lit?.has(k) ? '' : undefined, 'aria-label': who ? `${label}, against ${who}` : label, tabIndex: k === stop ? 0 : -1, onFocus: () => setWalked(k) }
              if (!boards[k]) return reviewLinks ? <Link key={k} href={reviewAt(k)} prefetch={false} {...mark} /> : <span key={k} {...mark} tabIndex={undefined} role="img" />
              return <button key={k} type="button" {...mark} aria-current={now === k ? 'true' : undefined} onClick={() => onSlice(c.slice, Math.max(0, c.slice.keys.filter((x) => boards[x]).indexOf(k)))}>{<Piece name={movedPiece(boards[k]!.san)} color={boards[k]!.orientation} />}</button>
            })}
            {c.slice.n > 0 && <button type="button" className="moves-hit" tabIndex={-1} aria-hidden="true" onClick={() => onSlice(c.slice)} />}
          </div>
        ))}
      </div>
      <div className="moves-axis" aria-hidden="true">
        {ticks.map((t, i) => <span key={t.move} style={{ gridColumn: `${t.column} / span 1` }}>{i === 0 ? `Move ${t.move}` : t.move}</span>)}
      </div>
    </div>
  )
}
