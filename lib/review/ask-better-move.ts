import type { AskBetterMove, BetterMove } from './better-move'

export function askBetterMoveAt(url: string): AskBetterMove {
  return async ply => {
    try {
      const res = await fetch(`${url}?ply=${ply}`, { cache: 'no-store' })
      const body = await res.json() as BetterMove
      return res.ok && ('uci' in body || 'none' in body) ? body : { failed: true }
    } catch {
      return { failed: true }
    }
  }
}
