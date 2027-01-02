import { REVIEW_SCORE_SELECT, rowToHumanScore } from './score-row'
import type { HumanScore } from './scores'
import { SHOWN_MODEL } from './near-you'

type Rows = PromiseLike<{ data: unknown; error: unknown }> & { eq(column: string, value: unknown): Rows }
export interface ScoreDb { from(table: string): { select(columns: string): Rows } }

export const SCORES_BUDGET_MS = 1500

export async function readScores(db: ScoreDb, gameId: string, ply?: number, budgetMs = SCORES_BUDGET_MS): Promise<Map<number, HumanScore>> {
  const scores = new Map<number, HumanScore>()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    let read = db.from('moves').select(`ply_number, move_human_scores(${REVIEW_SCORE_SELECT})`)
      .eq('game_id', gameId).eq('move_human_scores.model', SHOWN_MODEL)
    if (ply !== undefined) read = read.eq('ply_number', ply)
    const late = new Promise<null>(done => { timer = setTimeout(() => done(null), budgetMs) })
    const answer = await Promise.race([read, late])
    if (!answer || answer.error || !Array.isArray(answer.data)) return scores
    for (const move of answer.data as Array<{ ply_number?: unknown; move_human_scores?: unknown }>) {
      const score = rowToHumanScore([move.move_human_scores].flat()[0])
      if (score && typeof move.ply_number === 'number') scores.set(move.ply_number, score)
    }
  } catch {  } finally { clearTimeout(timer) }
  return scores
}
