import { reviewRecorderEnabled, reviewVisibilityEnabled } from '@/lib/flags'
import { readScores, type ScoreDb } from '@/lib/maia/read-scores'
import { checkLimits, RATE_LIMITS, userKey } from '@/lib/ratelimit'
import { BETTER_MOVE_BUDGET_MS, findBetterMove, ownSlip, type BetterMove } from '@/lib/review/better-move'
import { storedBestMove } from '@/lib/review/load-game-review'
import { sharesNearYou } from '@/lib/review/near-you'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import type { Move } from '@/lib/supabase/types'
import { createGradingEngine, gradingEngineUrl } from '@/lib/training/grading-engine'
import { SESSION_UUID } from '@/lib/training/next-step'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

export async function GET(req: Request, props: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await props.params
  const ply = new URL(req.url).searchParams.get('ply') ?? ''
  const answer = await betterMove(id, /^\d{1,4}$/.test(ply) ? Number(ply) : 0)
  return Response.json(answer, { headers: { 'Cache-Control': 'private, no-store' } })
}

async function readShares(gameId: string, ply: number) {
  try { return await readScores(createServiceClient() as unknown as ScoreDb, gameId, ply) } catch { return null }
}

async function betterMove(gameId: string, ply: number): Promise<BetterMove> {
  const failed = { failed: true } as const
  if (!reviewRecorderEnabled() || !SESSION_UUID.test(gameId) || ply < 1) return failed
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return failed
  const limited = await checkLimits([{ rule: RATE_LIMITS.commit, key: userKey(user.id) }])
  if (!limited.allowed) return failed

  const [game, moves] = await Promise.all([
    supabase.from('games').select('id, user_color').eq('id', gameId).eq('user_id', user.id).maybeSingle(),
    supabase.from('moves').select('ply_number, san, fen_before, fen_after, eval_before, eval_after, classification')
      .eq('game_id', gameId).in('ply_number', [ply - 1, ply]).order('ply_number', { ascending: true }),
  ])
  if (game.error || !game.data || moves.error || !moves.data) return failed
  const slip = ownSlip(moves.data as Move[], ply, game.data.user_color)
  if (!slip) return failed
  const [stored, scores] = await Promise.all([
    storedBestMove(user.id, gameId, slip),
    reviewVisibilityEnabled() ? readShares(gameId, ply) : null,
  ])
  const better = await findBetterMove(slip, stored,
    () => createGradingEngine(gradingEngineUrl(), fetch, Date.now, BETTER_MOVE_BUDGET_MS))
  const near = 'uci' in better && sharesNearYou(slip, scores?.get(ply), better.uci)
  return near ? { ...better, near } : better
}
