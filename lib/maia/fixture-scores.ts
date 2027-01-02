import { sanToUci } from '@/lib/training/position-answer'
import { rowToHumanScore } from '@/lib/maia/score-row'
import type { HumanScore } from '@/lib/maia/scores'

export interface FixtureScoreFile {
  fixtures: Record<string, Array<Record<string, unknown>>>
}

export function fixtureHumanScores(
  file: FixtureScoreFile,
  key: string,
  moves: ReadonlyArray<{ id: string; ply_number: number; fen_before: string; san: string }>,
): HumanScore[] {
  const rows = file?.fixtures?.[key]
  if (!Array.isArray(rows)) return []
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const out: HumanScore[] = []
  for (const r of rows) {
    const { ply, fen_before } = r
    const score = Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'ply' && k !== 'fen_before' && k !== 'played_uci'))
    const move = typeof ply === 'number' ? byPly.get(ply) : undefined
    if (!move || move.fen_before !== fen_before) continue
    if (typeof r.played_uci !== 'string' || sanToUci(move.fen_before, move.san) !== r.played_uci) continue
    const s = rowToHumanScore({ ...score, move_id: move.id })
    if (s) out.push(s)
  }
  return out
}
