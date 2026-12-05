import { Chess } from 'chess.js'
import { eligibility, type CounterfactualInput, type Ineligible } from './counterfactual'
import type { Platform } from './human-scores'

export interface ReplayPosition {
  game_id: string
  root_ply: number
  fen: string
  best_move: string | null
  root_move_san: string
  games: { platform: Platform; user_color: 'white' | 'black' | null; user_rating_at_time: number | null; opponent_rating_at_time: number | null } | null
}

export interface ReplayMove {
  id: string
  game_id: string
  ply_number: number
  fen_before: string
  san: string
}

export function realReplayInput(position: ReplayPosition, move?: ReplayMove): CounterfactualInput | Ineligible | 'missing_or_changed_move' | 'other_side' {
  if (!move || move.game_id !== position.game_id || move.ply_number !== position.root_ply ||
      move.fen_before !== position.fen || move.san !== position.root_move_san) return 'missing_or_changed_move'
  const game = position.games
  if (!game?.user_color || !game.user_rating_at_time || !game.opponent_rating_at_time) return 'no_rating'
  const white = game.user_color === 'white'
  let played: string
  try {
    const board = new Chess(position.fen)
    if (board.turn() !== (white ? 'w' : 'b')) return 'other_side'
    played = board.move(move.san).lan
  } catch {
    return 'illegal_move'
  }
  const input: CounterfactualInput = {
    key: move.id, fen: position.fen, root_ply: position.root_ply, held_uci: position.best_move, played_uci: played,
    rating_white: white ? game.user_rating_at_time : game.opponent_rating_at_time,
    rating_black: white ? game.opponent_rating_at_time : game.user_rating_at_time,
    platform: game.platform, rating_source: 'game_record',
  }
  return eligibility(input) ?? input
}
