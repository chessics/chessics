import { Chess } from 'chess.js'
import { userCp, type GameResult, type InstanceFacts } from './finding'
import { chainVerdict, type ChainVerdict } from '@/lib/chains/real-chain'
import { boardConfirmsTag } from '@/lib/board/board-tags'

export interface MoveFacts {
  ply_number: number
  san: string
  fen_before: string
  eval_before: number | null
  eval_after: number | null
}

export interface GameFacts {
  id: string
  played_at: string | null
  opponent_username: string | null
  result: GameResult | null
  user_color: 'white' | 'black'
}

export function rootSquares(fen: string, san: string): { from: string; to: string } | null {
  try {
    const move = new Chess(fen).move(san)
    return move ? { from: move.from, to: move.to } : null
  } catch {
    return null
  }
}

export function chainVerdictFor(
  game: Pick<GameFacts, 'user_color'>,
  movesByPly: Map<number, MoveFacts>,
  rootPly: number,
  terminalPly: number | null
): ChainVerdict {
  const root = movesByPly.get(rootPly)
  return chainVerdict({
    rootBeforeCp: userCp(root?.eval_before, game.user_color),
    rootAfterCp: userCp(root?.eval_after, game.user_color),
    terminalBeforeCp: terminalPly === null ? null : userCp(movesByPly.get(terminalPly)?.eval_before, game.user_color),
  })
}

export function notARealChain(
  game: Pick<GameFacts, 'user_color'>,
  movesByPly: Map<number, MoveFacts>,
  rootPly: number,
  terminalPly: number | null
): boolean {
  return chainVerdictFor(game, movesByPly, rootPly, terminalPly) !== 'real'
}

export type StandAloneByTag = Map<string, Set<string>>

export function boardRejects(tag: string, instance: InstanceFacts): boolean {
  return boardConfirmsTag(tag, instance.fenBefore, instance.rootSan) === false
}

export function mergeEvidence(a: StandAloneByTag, b: StandAloneByTag): StandAloneByTag {
  const out: StandAloneByTag = new Map()
  for (const m of [a, b])
    for (const [tag, games] of Array.from(m)) out.set(tag, new Set([...Array.from(out.get(tag) ?? []), ...Array.from(games)]))
  return out
}

export function noteStandAlone(out: StandAloneByTag | undefined, tag: string, gameId: string): void {
  if (!out) return
  const set = out.get(tag) ?? new Set<string>()
  set.add(gameId)
  out.set(tag, set)
}

export function makeInstance(
  game: GameFacts,
  movesByPly: Map<number, MoveFacts>,
  rootPly: number,
  terminalPly: number | null
): InstanceFacts | null {
  const root = movesByPly.get(rootPly)
  if (!root) return null
  if (notARealChain(game, movesByPly, rootPly, terminalPly)) return null
  const terminal = terminalPly === null ? undefined : movesByPly.get(terminalPly)
  const squares = rootSquares(root.fen_before, root.san)
  return {
    gameId: game.id,
    rootPly,
    rootSan: root.san,
    fenBefore: root.fen_before,
    from: squares?.from ?? null,
    to: squares?.to ?? null,
    userColor: game.user_color,
    playedAt: game.played_at,
    opponent: game.opponent_username,
    result: game.result,
    beforeCp: userCp(root.eval_before, game.user_color),
    afterCp: userCp(terminal?.eval_after, game.user_color),
  }
}
