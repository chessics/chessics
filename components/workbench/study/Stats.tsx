import { useMemo } from 'react'
import { materialTrack, plyX, timeTrack, trackArea, trackPath } from '@/lib/review/recorder/tracks'
import { materialByPly } from '@/lib/review/material'
import { reviewClock } from '@/lib/review/clock-view'
import { isOwn, moveLabel } from '@/lib/review/moments'
import type { VisibilityClaim } from '@/lib/review/visibility'
import type { Color, GameAnalysis, Move } from '@/lib/supabase/types'
import CapturedTrays from '../review/CapturedTrays'
import VisibilityList from '../review/VisibilityList'

const H = 100

export default function Stats({ moves, pgn, color, analysis, ply, facts, visibility, onShow }: {
  moves: readonly Move[]
  pgn: string | null
  color: Color | null
  analysis: GameAnalysis | null
  ply: number
  facts: Array<[name: string, value: string]>
  visibility: VisibilityClaim[]
  onShow: (ply: number) => void
}) {
  const n = moves.length
  const time = useMemo(() => timeTrack({ pgn, moves, userColor: color }), [pgn, moves, color])
  const material = useMemo(() => materialTrack(materialByPly(moves), n, color), [moves, n, color])
  const longest = useMemo(() => {
    const spent = reviewClock(pgn, moves)?.spent
    if (!spent) return null
    let best: [number, number] | null = null
    spent.forEach((ms, p) => { if (isOwn(p, color) && ms > 0 && (!best || ms > best[1])) best = [p, ms] })
    return best as [number, number] | null
  }, [pgn, moves, color])
  const phases = analysis ? ([['Opening', analysis.opening_accuracy], ['Middlegame', analysis.middlegame_accuracy], ['Endgame', analysis.endgame_accuracy]] as const) : []
  const head = <span className="line-head" style={{ transform: `translateX(${plyX(ply, n)}%)` }} />
  return (
    <div className="stats">
      {analysis?.overall_accuracy != null && (
        <section>
          <h2>Accuracy</h2>
          <p className="stats-note">How close your moves were to the engine’s best ones.</p>
          <dl className="stats-row">
            <div data-lead><dt>Whole game</dt><dd>{analysis.overall_accuracy.toFixed(0)}%</dd></div>
            {phases.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value === null ? '—' : `${value.toFixed(0)}%`}</dd></div>)}
          </dl>
        </section>
      )}
      {time && (
        <section>
          <h2>Time</h2>
          <p className="stats-note">Taller means you thought longer{longest ? `, longest on ${moveLabel(longest[0], moves[longest[0] - 1].san)}` : ''}.</p>
          <div className="stats-plot" aria-hidden>
            <svg viewBox={`0 0 ${n} ${H}`} preserveAspectRatio="none">
              {time.points.map(p => <rect key={p.ply} x={p.ply - 1.2} width={1.4} y={H - Math.max(2, p.value * H)} height={Math.max(2, p.value * H)} />)}
            </svg>{head}
          </div>
        </section>
      )}
      {material && (
        <section>
          <h2>Material</h2>
          <p className="stats-note">Above the line, you had more.</p>
          <div className="stats-plot" aria-hidden>
            <svg viewBox={`0 0 ${n} ${H}`} preserveAspectRatio="none">
              <path className="line-area" d={trackArea(material.points, H, true)} />
              <path className="line-level" d={`M0 ${H / 2} H${n}`} />
              <path className="line-path" d={trackPath(material.points, H, true)} />
            </svg>{head}
          </div>
          {ply > 0 && <CapturedTrays moves={moves} ply={ply} userColor={color} />}
        </section>
      )}
      {visibility.length > 0 && (
        <section>
          <h2>Missed moves at this rating</h2>
          <VisibilityList claims={visibility} inTray onShow={onShow} />
        </section>
      )}
      <section>
        <h2>Game</h2>
        <dl className="stats-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      </section>
    </div>
  )
}
