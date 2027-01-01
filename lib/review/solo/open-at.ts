import type { GameReviewProps } from '@/components/workbench/GameReviewClient'
import { isSerious, withGrades } from '../grades'
import { keyMoment } from '../key-moment'
import { isOwn, keyPlies, verdict } from '../moments'
import { reviewSlides } from '../slide'
import { winChance } from '../win-chance'

export function openAt({ game, moves: stored, causalChains, engineChoices }: Pick<GameReviewProps, 'game' | 'moves' | 'causalChains' | 'engineChoices'>): number | null {
  const color = game.user_color
  const choices = new Set(engineChoices ?? [])
  const moves = withGrades(stored, choices)
  const moment = keyMoment({ recorder: true, result: game.result, userColor: color, chains: causalChains, moves, pgn: game.pgn })
  const keys = keyPlies(moves, color, moment, reviewSlides(causalChains, moves, color, choices))
  if (game.result === 'win') {
    const sign = color === 'white' ? 1 : -1
    const cost = (ply: number) => winChance(sign * (moves[ply - 1].eval_before ?? 0)) - winChance(sign * (moves[ply - 1].eval_after ?? 0))
    const slips = keys.filter(ply => isOwn(ply, color) && (isSerious(moves[ply - 1].classification) || moves[ply - 1].miss))
    if (slips.length) return slips.reduce((most, ply) => cost(ply) > cost(most) ? ply : most)
  }
  return verdict({ moves, color, result: game.result, pgn: game.pgn, moment })?.ply ?? keys[0] ?? null
}
