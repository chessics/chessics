import { revealLines, standing, yourMoveLine, type CommitResult, type RevealKind } from './reveal'
import { MATE_SCORE_CP } from './grading'
import type { ReplayFrame } from './replay'

export function briefLines(kind: RevealKind, r: CommitResult, chosenSan: string | null = null, consequence: string | null = null): string[] {
  const yours = r.grading?.method === 'engine' ? yourMoveLine(kind, r, chosenSan) : null
  return [...(yours ? [yours] : []), ...revealLines(kind, r, chosenSan, consequence).slice(-1)]
}

export function bestMoveAside(kind: RevealKind, r: CommitResult, chosenSan: string | null = null): string | null {
  if (r.eval_cp === null) return null
  if (r.grading?.method === 'engine' && yourMoveLine(kind, r, chosenSan) !== null) return null
  if (r.eval_cp >= MATE_SCORE_CP) return 'forces mate'
  return standing(Math.max(0, r.eval_cp))
}

export function briefReason(lines: readonly string[]): string[] {
  return lines.filter(line => !/couldn't (be checked|check)|wasn't checked/.test(line))
}

export function newStanding(frames: readonly ReplayFrame[], index: number): string | null {
  const now = frames[index]?.ply?.standing ?? null
  for (let i = index - 1; i >= 1; i--) {
    const before = frames[i].ply?.standing
    if (before) return before === now ? null : now
  }
  return now
}

export function selectedAfterRemoval(count: number, selected: number | null, removed: number): number | null {
  const left = count - 1
  if (left < 1) return null
  if (selected === null || selected === removed) return left - 1
  return selected > removed ? selected - 1 : selected
}
