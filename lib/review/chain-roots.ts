import { blunderStandsAlone, toUserEval } from '@/lib/chains/stands-alone'
import { chainVerdict, type ChainVerdict } from '@/lib/chains/real-chain'
import type { Color } from '@/lib/supabase/types'

export interface ChainTerminal {
  terminal_blunder_ply: number
}

export interface MoveEvalBefore {
  ply_number: number
  eval_before: number | null
}

export function chainStandsAlone(
  chain: ChainTerminal,
  moves: readonly MoveEvalBefore[],
  userColor: Color | null,
): boolean {
  if (userColor !== 'white' && userColor !== 'black') return false
  const before = moves.find(m => m.ply_number === chain.terminal_blunder_ply)?.eval_before
  if (typeof before !== 'number' || !Number.isFinite(before)) return false
  return blunderStandsAlone(toUserEval(before, userColor))
}

export interface ChainEnds {
  root_move_ply: number
  terminal_blunder_ply: number
}

export interface MoveEvals {
  ply_number: number
  eval_before: number | null
  eval_after: number | null
}

export function reviewChainVerdict(chain: ChainEnds, moves: readonly MoveEvals[], userColor: Color | null): ChainVerdict {
  if (userColor !== 'white' && userColor !== 'black') return 'real'
  const at = (ply: number) => moves.find(m => m.ply_number === ply)
  const user = (cp: number | null | undefined) =>
    typeof cp === 'number' && Number.isFinite(cp) ? toUserEval(cp, userColor) : null
  const root = at(chain.root_move_ply)
  return chainVerdict({
    rootBeforeCp: user(root?.eval_before),
    rootAfterCp: user(root?.eval_after),
    terminalBeforeCp: user(at(chain.terminal_blunder_ply)?.eval_before),
  })
}

export function standAloneExplanation(san: string, ply: number): string {
  return `${san} at move ${Math.ceil(ply / 2)} was a blunder on its own.`
}

export function chainAtRoot<C extends { id: string; root_move_ply: number; terminal_blunder_ply: number }>(
  chains: readonly C[],
  rootPly: number,
  standAloneIds: ReadonlySet<string>,
): C | null {
  const at = chains.filter(c => c.root_move_ply === rootPly)
  const rank = (c: C) => (standAloneIds.has(c.id) ? 1 : 0)
  return [...at].sort((a, b) => rank(a) - rank(b) || a.terminal_blunder_ply - b.terminal_blunder_ply)[0] ?? null
}
