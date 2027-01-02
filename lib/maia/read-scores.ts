import { REVIEW_SCORE_SELECT, rowToHumanScore } from './score-row'
import type { HumanScore } from './scores'
import { SHOWN_MODEL } from './near-you'

type Rows = PromiseLike<{ data: unknown; error: unknown }> & { eq(column: string, value: unknown): Rows }
export interface ScoreDb { from(table: string): { select(columns: string): Rows } }

export async function readScores(db: ScoreDb, gameId: string, ply?: number): Promise<Map<number, HumanScore>> {
  const scores = new Map<number, HumanScore>()
  try {
    let read = db.from('move_human_scores').select(`${REVIEW_SCORE_SELECT}, moves!inner(ply_number)`)
      .eq('moves.game_id', gameId).eq('model', SHOWN_MODEL)
    if (ply !== undefined) read = read.eq('moves.ply_number', ply)
    const { data, error } = await read
    if (error || !Array.isArray(data)) return scores
    for (const row of data as Array<{ moves?: { ply_number?: unknown } }>) {
      const at = row.moves?.ply_number
      const score = rowToHumanScore(row)
      if (score && typeof at === 'number') scores.set(at, score)
    }
  } catch {  }
  return scores
}
