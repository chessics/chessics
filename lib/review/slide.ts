import type { Color, MoveClassification } from '@/lib/supabase/types'
import { STABLE_CP, toUserEval } from '@/lib/chains/stands-alone'
import { reviewChainVerdict } from './chain-roots'
import { isFault } from './grades'

export interface Slide { root: number; end: number }

interface SlideMove {
  ply_number: number
  eval_before: number | null
  eval_after: number | null
  classification: MoveClassification | null
  miss?: boolean
}

interface SlideChain { root_move_ply: number; terminal_blunder_ply: number }

const own = (ply: number, color: Color) => ply % 2 === (color === 'white' ? 1 : 0)

export function reviewSlides(chains: readonly SlideChain[], moves: readonly SlideMove[], color: Color | null,
  engineChoices: ReadonlySet<number> = new Set()): Slide[] {
  if (color !== 'white' && color !== 'black') return []
  const at = new Map(moves.map(m => [m.ply_number, m]))
  const user = (cp: number | null | undefined) => typeof cp === 'number' && Number.isFinite(cp) ? toUserEval(cp, color) : null
  const earliest = new Map<number, SlideChain>()
  for (const c of [...chains].sort((a, b) => a.root_move_ply - b.root_move_ply || a.terminal_blunder_ply - b.terminal_blunder_ply)) {
    if (!earliest.has(c.root_move_ply)) earliest.set(c.root_move_ply, c)
  }
  const out: Slide[] = []
  earliest.forEach(c => {
    const root = c.root_move_ply
    const end = c.terminal_blunder_ply
    if (!own(root, color) || !own(end, color) || end <= root || engineChoices.has(root)) return
    if (reviewChainVerdict(c, moves, color) !== 'real') return
    if (!isFault(at.get(root)?.classification) || !isFault(at.get(end)?.classification)) return
    if (at.get(root)?.miss) return
    const before = user(at.get(root)?.eval_before)
    if (before === null || before < STABLE_CP) return
    for (let ply = root; ply <= end; ply++) {
      const after = user(at.get(ply)?.eval_after)
      if (after === null || after >= STABLE_CP) return
    }
    out.push({ root, end })
  })
  return out
}
