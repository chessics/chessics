import type { Color, Result } from '@/lib/supabase/types'
import { toUserEval } from '@/lib/chains/stands-alone'
import { atLeastAboutEqual, isMateStanding, standing, standingClause } from '@/lib/training/reveal'
import { moveNumberOfPly } from './decided-at'
import { BLUNDER_DROP, INACCURACY_DROP } from './judgement'
import type { KeyMomentMove } from './key-moment'
import { winChance } from './win-chance'

interface MissedChance {
  replyPly: number
  moveNumber: number
  sentence: string
}

export function missedChances(
  moves: readonly KeyMomentMove[],
  color: Color | null,
  review?: { result: Result | null }
): MissedChance[] {
  if (!color) return []
  const ordered = [...moves].sort((a, b) => a.ply_number - b.ply_number)
  const chances: MissedChance[] = []
  const replyParity = color === 'white' ? 1 : 0
  for (let i = 1; i < ordered.length; i++) {
    const opponent = ordered[i - 1]
    const reply = ordered[i]
    if (reply.ply_number % 2 !== replyParity || reply.ply_number !== opponent.ply_number + 1) continue

    if (opponent.eval_before === null || reply.eval_before === null || reply.eval_after === null ||
        opponent.eval_after !== reply.eval_before) continue
    const before = toUserEval(opponent.eval_before, color)
    const recovered = toUserEval(reply.eval_before, color)
    const after = toUserEval(reply.eval_after, color)
    if (![before, recovered, after].every(Number.isFinite)) continue
    if (atLeastAboutEqual(before) || !atLeastAboutEqual(recovered) || atLeastAboutEqual(after)) continue
    if (winChance(recovered) - winChance(before) < INACCURACY_DROP) continue
    if (winChance(recovered) - winChance(after) < BLUNDER_DROP) continue

    const had = standing(recovered)
    const left = standing(after)
    const mate = isMateStanding(had) || isMateStanding(left)
    const stillWon = review?.result === 'win' ? ', though you still won' : ''
    chances.push({
      replyPly: reply.ply_number,
      moveNumber: moveNumberOfPly(reply.ply_number),
      sentence: review
        ? mate
          ? `After they played ${opponent.san} ${standingClause(had, 'past')}; after your reply ${reply.san}, ${standingClause(left, 'past')}${stillWon}.`
          : `After they played ${opponent.san} you were ${had}; your reply ${reply.san} left you ${left}${stillWon}.`
        : mate
          ? `${cap(standingClause(had, 'past'))} after they played ${opponent.san}, and ${standingClause(left, 'past')} after you replied ${reply.san}.`
          : `You were ${had} after they played ${opponent.san} and ${left} after you replied ${reply.san}.`,
    })
    if (chances.length === 2) break
  }
  return chances
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
