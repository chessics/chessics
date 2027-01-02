import { useEffect, useRef } from 'react'
import { moveListKey, tabStopPly } from '@/lib/review/move-list-keys'
import { moveLabel } from '@/lib/review/moments'
import type { Color, Move } from '@/lib/supabase/types'
import type { MoveMark } from '@/lib/review/moments'
import { LitProse, type LitSquares } from '@/components/board/lit-squares'
import Badge from './Badge'
import MoveName from './MoveName'
import BetterButton, { type Better } from './BetterButton'

export type { MoveMark as SheetMark } from '@/lib/review/moments'

export default function MoveSheet({ moves, color, ply, marks, onPick, onStep, playHref, onPlay, better = null, lit }: {
  moves: readonly Move[]
  color: Color | null
  ply: number
  marks: ReadonlyMap<number, MoveMark>
  onPick: (ply: number) => void
  onStep: (ply: number) => void
  playHref: string | null
  onPlay?: (e: React.MouseEvent) => void
  better?: Better | null
  lit: LitSquares
}) {
  const list = useRef<HTMLDivElement>(null)
  const stop = tabStopPly(ply, moves.length)
  useEffect(() => {
    const box = list.current
    const cell = box?.querySelector<HTMLButtonElement>(`[data-ply="${stop}"]`)
    if (!box || !cell) return
    if (box.contains(document.activeElement)) cell.focus({ preventScroll: true })
    const top = cell.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (top < 0 || top + cell.offsetHeight > box.clientHeight) box.scrollTop += top - (box.clientHeight - cell.offsetHeight) / 2
  }, [stop])

  const rows: Array<[number, Move | null, Move | null]> = []
  for (const m of moves) {
    const num = Math.ceil(m.ply_number / 2)
    if (m.ply_number % 2 || !rows.length) rows.push([num, m.ply_number % 2 ? m : null, m.ply_number % 2 ? null : m])
    else rows[rows.length - 1][2] = m
  }
  const cell = (m: Move | null) => {
    if (!m) return <span />
    const mark = marks.get(m.ply_number)
    return (
      <button type="button" data-ply={m.ply_number} tabIndex={m.ply_number === stop ? 0 : -1}
        aria-current={m.ply_number === ply ? 'step' : undefined} onClick={() => onPick(m.ply_number)}>
        {m.san}
        {mark && <><Badge kind={mark.kind} thread={mark.thread} className={mark.theirs ? 'badge-theirs' : ''} /><span className="sr-only">, {mark.word}</span></>}
      </button>
    )
  }
  const now = moves[ply - 1]
  return (
    <div className="sheet">
      <div className="sheet-now">
        {better?.state === 'shown' && better.sentence ? <p className="sheet-better" aria-live="polite"><LitProse text={better.sentence} lit={lit} /></p>
        : <p aria-live="polite">{now ? <MoveName name={moveLabel(ply, now.san)} /> : 'Starting position'}
          {marks.has(ply) && <span className="sheet-word" data-kind={marks.get(ply)!.theirs ? undefined : marks.get(ply)!.kind}>{marks.get(ply)!.word}</span>}</p>}
        {better && now && <BetterButton better={better} san={now.san} ask="Better move" />}
        {playHref && better?.state !== 'shown' && <a href={playHref} onClick={onPlay} data-testid="take-over">Play from here</a>}
      </div>
      <div className="sheet-sides" aria-hidden><span /><span>White{color === 'white' && ' (you)'}</span><span>Black{color === 'black' && ' (you)'}</span></div>
      <div ref={list} className="sheet-moves" role="group"
        aria-label="Moves. Use the arrow keys to step through them, Home and End for the start and the end."
        onKeyDown={e => {
          if (e.altKey || e.ctrlKey || e.metaKey) return
          const next = moveListKey(e.key, ply, moves.length)
          if (next === null) return
          e.preventDefault()
          e.stopPropagation()
          onStep(next)
        }}>
        {moves.length === 0 && <p>No moves loaded.</p>}
        {rows.map(([num, white, black]) => <div key={num} className="sheet-row"><span>{num}</span>{cell(white)}{cell(black)}</div>)}
      </div>
    </div>
  )
}
