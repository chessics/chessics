'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { CaptureOption } from '@/lib/course/landing-grade'
import type { ReviewCell, ReviewHit, ReviewView } from '@/lib/course/review-view'
import { scrollBehavior } from '@/lib/motion'
import { FindStation, TakenStation } from './Capture'
import type { Side } from './Station'
import './review.css'

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
const other = (c: Side): Side => (c === 'white' ? 'black' : 'white')

export default function ReviewStudy({ view, back = '/course' }: { view: ReviewView; back?: string }) {
  const [at, setAt] = useState(0)
  const [found, setFound] = useState<Record<number, CaptureOption | undefined>>({})
  const [touched, setTouched] = useState(false)
  const [round, setRound] = useState(0)
  const [taken, setTaken] = useState<readonly number[]>([])
  const open = (i: number) => {
    setAt(i)
    setTouched(true)
    setRound(r => r + 1)
    setFound(f => ({ ...f, [i]: undefined }))
  }
  const hit = view.hits[at]
  const next = nextSlip(at, view.hits.length, taken)
  const games = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (round) games.current?.nextElementSibling?.querySelector('.ls-board')?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }, [round])
  if (!hit) return <NoSlip cells={view.cells} back={back} />
  return (
    <>
      <ol ref={games} className={`rv-games${view.cells.every(c => c.notes.every(n => n === 'None')) ? ' is-short' : ''}`}>
        {view.cells.map(cell => (
          <Cell key={cell.game} cell={cell} hits={view.hits} at={at} taken={taken} onOpen={open} />
        ))}
      </ol>
      <Slip
        key={`${at}-${round}`}
        hit={hit}
        found={found[at]}
        focus={touched}
        onFound={option => {
          setTouched(true)
          setFound(f => ({ ...f, [at]: option }))
          setTaken(t => (t.includes(at) ? t : [...t, at]))
        }}
        onAgain={() => open(at)}
        next={next === null ? null : () => open(next)}
        only={view.hits.length === 1}
        back={back}
      />
    </>
  )
}

export function nextSlip(at: number, count: number, taken: readonly number[]): number | null {
  for (let i = 1; i < count; i++) if (!taken.includes((at + i) % count)) return (at + i) % count
  return null
}

export function NoSlip({ cells, back }: { cells: ReviewCell[]; back: string }) {
  const moves = cells.reduce((n, c) => n + c.moves, 0)
  const open = cells.some(c => c.open)
  return (
    <div className="rv-clear">
      <ol>
        {cells.map(c => (
          <li key={c.game} className={c.moves ? undefined : 'is-empty'}>
            <h3>
              Game {c.game}
              {c.day ? <span>{c.day}</span> : null}
            </h3>
            {c.moves ? (
              <div className="rv-marks" aria-hidden="true">
                {Array.from({ length: c.moves }, (_, i) => (
                  <i key={i} className={i >= c.moves - c.open ? 'is-open' : undefined} />
                ))}
              </div>
            ) : null}
            {c.notes.map(note => (
              <p key={note}>{note === 'None' ? count(c.moves, 'move') : c.open ? `${count(c.moves, 'move')}, ${note}` : note}</p>
            ))}
          </li>
        ))}
      </ol>
      {moves ? (
        <p className="rv-key">
          {open
            ? 'A mark is a knight, bishop, rook or queen move, and an open one is a move not counted.'
            : 'Every mark is a knight, bishop, rook or queen move, and none is a slip.'}
        </p>
      ) : null}
      <Link className="course-btn course-btn-primary" data-main href={back}>
        Back to your path
      </Link>
    </div>
  )
}

function Cell({ cell, hits, at, taken, onOpen }: { cell: ReviewCell; hits: ReviewHit[]; at: number; taken: readonly number[]; onOpen: (i: number) => void }) {
  return (
    <li className={cell.hits.length ? 'is-hit' : undefined}>
      <h3>
        Game {cell.game}
        {cell.day ? <span>{cell.day}</span> : null}
      </h3>
      {cell.hits.map(i => (
        <button key={i} type="button" className={taken.includes(i) ? 'is-taken' : undefined} aria-pressed={hits.length > 1 ? i === at : undefined} onClick={() => onOpen(i)}>
          {hits[i].played.replace(/[^.]+$/, '')}
          <wbr />
          {hits[i].played.match(/[^.]+$/)}
          {taken.includes(i) ? <span className="course-sr">, taken</span> : null}
        </button>
      ))}
      {cell.notes.map(note => (
        <p key={note}>{note}</p>
      ))}
    </li>
  )
}

export function Slip({ hit, found, focus, onFound, onAgain, next, only = true, back }: { hit: ReviewHit; found?: CaptureOption; focus: boolean; onFound: (o: CaptureOption) => void; onAgain: () => void; next: (() => void) | null;  only?: boolean; back: string }) {
  const { task } = hit
  const them: Side = task.fen.split(' ')[1] === 'w' ? 'white' : 'black'
  const name = them === 'white' ? 'White' : 'Black'
  if (!found) {
    return (
      <FindStation
        level="h2"
        task={task}
        orientation={them}
        title={`Take the ${task.piece}.`}
        eyebrow={`Game ${hit.game}, after your ${hit.played}. Now you are ${name}.`}
        focusKey={focus ? 'find' : null}
        lastMove={null}
        onFound={onFound}
      />
    )
  }
  const line = hit.lines[found.san]
  return (
    <TakenStation
      level="h2"
      task={task}
      option={found}
      line={line?.sans}
      orientation={them}
      title={`Your ${task.piece} is gone.`}
      eyebrow={`Game ${hit.game}, playing ${other(them) === 'white' ? 'White' : 'Black'}${next ? '' : only ? ': the only slip found' : ': the last slip found'}.`}
      focusKey="taken"
      actions={
        <>
          {next ? (
            <button className="course-btn course-btn-primary" data-main onClick={next}>
              Next one
            </button>
          ) : (
            <Link className="course-btn course-btn-primary" data-main href={back}>
              Back to your path
            </Link>
          )}
          <button className="course-btn course-btn-quiet ls-again" onClick={onAgain}>
            Try it again
          </button>
        </>
      }
    >
      <p className="ls-say">
        You played <b className="rv-played">{hit.played}</b>, and they could play <b className="rv-line">{line?.text ?? found.san}</b>.
      </p>
    </TakenStation>
  )
}
