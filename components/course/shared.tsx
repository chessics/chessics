'use client'

import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import type { CourseGame } from '@/lib/course/course'

export const resultWord = (r: CourseGame['result']) => (r === 'loss' ? 'Lost' : r === 'win' ? 'Won' : r === 'draw' ? 'Drew' : 'Played')

export function shortDate(at: string | null): string | null {
  if (!at) return null
  const d = new Date(at)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : null
}

export function caption(b: { moveNumber: string; san?: string; result: CourseGame['result']; opponent: string | null; playedAt: string | null }) {
  const date = shortDate(b.playedAt)
  const against = b.opponent ? ` against ${b.opponent}` : ''
  return (
    <>
      {b.san ? <b>{`${b.moveNumber}${b.san}`}</b> : <b>{`Move ${b.moveNumber.replace(/\.+$/, '')}`}</b>}
      {` · ${resultWord(b.result)}${against}${date ? ` · ${date}` : ''}`}
    </>
  )
}

export function Board({
  fen,
  color,
  shapes = [],
  lastMove = null,
  lift = false,
  label,
  coordinates = true,
}: {
  fen: string
  color: 'white' | 'black'
  shapes?: BoardShape[]
  lastMove?: { from: string; to: string } | null
  lift?: boolean
  label: string
  coordinates?: boolean
}) {
  return (
    <div className={`course-board${lift ? ' course-board-lift' : ''}`} role="img" aria-label={label}>
      <ChessBoard
        fen={fen}
        orientation={color}
        size="100%"
        shapes={shapes}
        lastMove={lastMove ? [lastMove.from, lastMove.to] : null}
        coordinates={coordinates}
        viewOnly
      />
    </div>
  )
}

export function GamesStrip({ timeline, current = -1, id }: { timeline: Array<0 | 1 | 2>; current?: number; id?: string }) {
  return (
    <>
      <div className="course-games" id={id} aria-hidden="true">
        {timeline.map((v, i) => (
          <i key={i} className={[v ? 'hit' : '', v === 2 ? 'loss' : '', i === current ? 'cur' : ''].filter(Boolean).join(' ') || undefined} />
        ))}
      </div>
      <div className="course-legend" aria-hidden="true">
        <span>
          <i className="is-hit" />
          It came up
        </span>
        <span>
          <i className="is-loss" />
          It came up, and you lost
        </span>
        {current >= 0 && (
          <span>
            <i className="is-cur" />
            On the board
          </span>
        )}
      </div>
    </>
  )
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
