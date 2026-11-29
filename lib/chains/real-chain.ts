import { STABLE_CP } from './stands-alone'

export const BLUNDER_CP = 200
export const LOST_CP = -300
export const MATE_SCORE_CP = 9000
export const STILL_WINNING_CP = 500

export type ChainVerdict = 'real' | 'stands_alone' | 'root_blunder' | 'already_lost'

export interface ChainEvals {
  rootBeforeCp: number | null
  rootAfterCp: number | null
  terminalBeforeCp: number | null
}

const known = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)

export function rootLossCp(beforeCp: number | null, afterCp: number | null): number | null {
  if (!known(beforeCp) || !known(afterCp)) return null
  if (beforeCp >= MATE_SCORE_CP && afterCp >= STILL_WINNING_CP) return 0
  return beforeCp - afterCp
}

export function chainVerdict(e: ChainEvals): ChainVerdict {
  if (known(e.terminalBeforeCp) && e.terminalBeforeCp >= STABLE_CP) return 'stands_alone'
  if (known(e.rootBeforeCp) && e.rootBeforeCp <= LOST_CP) return 'already_lost'
  const loss = rootLossCp(e.rootBeforeCp, e.rootAfterCp)
  if (loss !== null && loss > BLUNDER_CP) return 'root_blunder'
  if (known(e.terminalBeforeCp) && e.terminalBeforeCp <= LOST_CP) return 'already_lost'
  return 'real'
}

export function isRealChain(e: ChainEvals): boolean {
  return chainVerdict(e) === 'real'
}
