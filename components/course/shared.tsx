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
  quick = false,
  onReady,
}: {
  fen: string
  color: 'white' | 'black'
  shapes?: BoardShape[]
  lastMove?: { from: string; to: string } | null
  lift?: boolean
  label: string
  coordinates?: boolean
  quick?: boolean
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
        quick={quick}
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

export function stripColumns(n: number, least: number): number {
  const fill = (c: number) => (n % c || c) / c
  let best = least
  for (let c = least + 1; n >= least && c <= Math.round((least * 4) / 3); c++) if (fill(c) > fill(best)) best = c
  return best
}

export function GamesStrip({ timeline }: { timeline: Array<0 | 1 | 2> }) {
  const count = (v: 0 | 1 | 2) => timeline.filter(t => t === v).length
  const kinds = ([['is-loss', 'It happened, and you lost', 2], ['is-hit', 'It happened, and you didn’t lose', 1], ['is-none', 'It didn’t happen', 0]] as const).filter(([, , v]) => count(v))
  return (
    <>
      <p className="course-sr">One square is one game, oldest first.</p>
      <ul className="ch-key">
        {kinds.map(([name, says, v]) => (
          <li key={name}>
            <i className={name} aria-hidden="true" />
            <span>
              {says}: <b>{plural(count(v), 'game')}</b>
            </span>
          </li>
        ))}
      </ul>
      <div className="course-games" aria-hidden="true" style={{ ['--cols' as string]: stripColumns(timeline.length, 27), ['--cols-narrow' as string]: stripColumns(timeline.length, 15) }}>
        {timeline.map((v, i) => (
          <i key={i} style={v ? { ['--i' as string]: i / timeline.length } : undefined} className={v ? `hit${v === 2 ? ' loss' : ''}` : undefined} />
        ))}
      </div>
      <p className="ch-order" aria-hidden="true">
        <span>Oldest game</span>
        <span>Newest</span>
      </p>
    </>
  )
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
