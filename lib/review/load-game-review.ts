import { createServiceClient } from '@/lib/supabase/service'
import { ownedPositions } from '@/lib/training/positions-db'
import type { createClient } from '@/lib/supabase/server'
import type { GameReviewProps, ChainWithNodes } from '@/components/workbench/GameReviewClient'
import type { Game, Move, GameAnalysis, CausalChain, CausalChainNode } from '@/lib/supabase/types'
import { livePlayEnabled } from '@/lib/play/engine'
import { reviewEvalGraphEnabled, reviewMoveWhyEnabled, reviewSlideBoardsEnabled, reviewTryFirstEnabled, reviewTheirReplyEnabled, reviewVisibilityEnabled, reviewRecorderEnabled } from '@/lib/flags'
import { readScores, type ScoreDb } from '@/lib/maia/read-scores'
import { missesNearYou } from '@/lib/review/near-you'

export const ANALYSIS_WITH_CHAINS = '*, causal_chains(*, causal_chain_nodes(*))'

type AnalysisWithChains = GameAnalysis & {
  causal_chains?: (CausalChain & { causal_chain_nodes?: CausalChainNode[] | null })[] | null
}

export function splitAnalysis(row: AnalysisWithChains | null): { analysis: GameAnalysis | null; causalChains: ChainWithNodes[] } {
  if (!row) return { analysis: null, causalChains: [] }
  const { causal_chains: chains, ...analysis } = row
  const causalChains = [...(chains ?? [])]
    .sort((a, b) => a.root_move_ply - b.root_move_ply || a.terminal_blunder_ply - b.terminal_blunder_ply
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ causal_chain_nodes: nodes, ...chain }) => ({
      ...chain,
      nodes: [...(nodes ?? [])].sort((a, b) => a.order_index - b.order_index),
    }))
  return { analysis, causalChains }
}

export async function storedBestMove(
  userId: string, gameId: string, move: Pick<Move, 'ply_number' | 'fen_before'>,
): Promise<string | null> {
  try {
    const [receipt, position] = await Promise.all([
      createServiceClient().from('move_best_moves').select('best_move')
        .eq('game_id', gameId).eq('ply_number', move.ply_number).maybeSingle(),
      ownedPositions<{ best_move: string | null }>(userId, 'best_move')
        .eq('game_id', gameId).eq('root_ply', move.ply_number).eq('fen', move.fen_before).maybeSingle(),
    ])
    return receipt.data?.best_move ?? position.data?.best_move ?? null
  } catch {
    return null
  }
}

export async function loadGameReview(
  supabase: Awaited<ReturnType<typeof createClient>>, gameId: string, userId: string,
  verified?: PromiseLike<unknown>,
): Promise<GameReviewProps | null> {
  const visible = reviewVisibilityEnabled()
  const [gameResult, movesResult, analysisResult, scores] = await Promise.all([
    supabase
      .from('games')
      .select('*')
      .eq('id', gameId)
      .eq('user_id', userId)
      .single(),

    supabase
      .from('moves')
      .select('*')
      .eq('game_id', gameId)
      .order('ply_number', { ascending: true }),

    supabase
      .from('game_analyses')
      .select(ANALYSIS_WITH_CHAINS)
      .eq('game_id', gameId)
      .maybeSingle(),

    visible ? readScores(supabase as unknown as ScoreDb, gameId) : null,
  ])

  const { data: game, error: gameError } = gameResult
  if (gameError || !game) return null

  const gated = reviewTryFirstEnabled() || reviewTheirReplyEnabled()
  if (gated && (movesResult.error || analysisResult.error)) throw new Error('Could not load the game review')

  const moves = (movesResult.data ?? []) as Move[]
  const { analysis, causalChains } = splitAnalysis(analysisResult.data as AnalysisWithChains | null)

  await verified

  return {
    ...(scores ? { nearYou: missesNearYou(moves, (game as Game).user_color, scores) } : {}),
    game: game as Game, moves, analysis, causalChains,
    showMoveWhy: reviewMoveWhyEnabled(),
    showEvalGraph: reviewEvalGraphEnabled(),
    showSlideBoards: reviewSlideBoardsEnabled(),
    showRecorder: reviewRecorderEnabled(),
    takeOver: game.user_id === userId && livePlayEnabled() ? 'live' : null,
  }
}
