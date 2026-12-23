'use client'

import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import type { CourseGame } from '@/lib/course/course'

export const resultWord = (r: CourseGame['result']) => (r === 'loss' ? 'Lost' : r === 'win' ? 'Won' : r === 'draw' ? 'Drew' : 'Played')

export function shortDate(at: string | null): string | null {
  if (!at) return null
  const d = new Date(at)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : null
}

export function Board({
  fen,
  color,
  shapes = [],
  lastMove = null,
  lift = false,
  label,
  coordinates = true,
  onReady,
}: {
  fen: string
  color: 'white' | 'black'
  shapes?: BoardShape[]
  lastMove?: { from: string; to: string } | null
  lift?: boolean
  label: string
  coordinates?: boolean
  onReady?: () => void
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
        onReady={onReady}
        viewOnly
      />
    </div>
  )
}

export const Plays = () => (
  <svg className="course-plays" viewBox="0 0 8 9" aria-hidden="true">
    <path d="M0 0 L8 4.5 L0 9 Z" />
  </svg>
)

export function stripColumns(n: number): number {
  const fill = (c: number) => (n % c || c) / c
  return n < 12 ? 12 : [14, 15, 13, 16, 12].reduce((best, c) => (fill(c) > fill(best) ? c : best))
}

export function GamesStrip({ timeline, current = -1, id }: { timeline: Array<0 | 1 | 2>; current?: number; id?: string }) {
  return (
    <>
      <div className="course-games" id={id} aria-hidden="true" style={{ ['--cols' as string]: stripColumns(timeline.length) }}>
        {timeline.map((v, i) => (
          <i key={i} style={v ? { ['--i' as string]: i / timeline.length } : undefined} className={[v ? 'hit' : '', v === 2 ? 'loss' : '', i === current ? 'cur' : ''].filter(Boolean).join(' ') || undefined} />
        ))}
      </div>
      <div className="course-legend" aria-hidden="true">
        <span>One square is one game, oldest first</span>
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
