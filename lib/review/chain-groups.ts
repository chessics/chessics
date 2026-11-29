import { moveNumberOfPly } from './decided-at'

export interface GroupableChain {
  id: string
  root_move_ply: number
  root_move_san: string
  terminal_blunder_ply: number
  terminal_blunder_san: string
  nodes: readonly { move_ply: number; move_san: string }[]
}

export interface GroupMove {
  ply: number
  san: string
  moveNumber: number
}

export type ChainGroup =
  | {
      kind: 'chain'
      key: string
      root: GroupMove
      middle: GroupMove[]
      blunders: (GroupMove & { chainId: string })[]
      chainIds: string[]
    }
  | {
      kind: 'alone'
      key: string
      blunder: GroupMove & { chainId: string }
      chainIds: string[]
    }

const at = (ply: number, san: string): GroupMove => ({ ply, san, moveNumber: moveNumberOfPly(ply) })

export interface NotRealChains {
  rootBlunder?: ReadonlySet<string>
  alreadyLost?: ReadonlySet<string>
}

export function groupChains(
  chains: readonly GroupableChain[],
  standAloneIds: ReadonlySet<string>,
  notReal: NotRealChains = {},
): ChainGroup[] {
  const rootBlunder = notReal.rootBlunder ?? new Set<string>()
  const alreadyLost = notReal.alreadyLost ?? new Set<string>()
  const byRoot = new Map<number, GroupableChain[]>()
  const alone = new Map<number, { ply: number; san: string; list: GroupableChain[] }>()
  for (const c of chains) {
    if (alreadyLost.has(c.id)) continue
    if (standAloneIds.has(c.id) || rootBlunder.has(c.id)) {
      const atRoot = !standAloneIds.has(c.id)
      const ply = atRoot ? c.root_move_ply : c.terminal_blunder_ply
      const san = atRoot ? c.root_move_san : c.terminal_blunder_san
      const entry = alone.get(ply) ?? { ply, san, list: [] }
      entry.list.push(c)
      alone.set(ply, entry)
      continue
    }
    byRoot.set(c.root_move_ply, [...(byRoot.get(c.root_move_ply) ?? []), c])
  }

  const groups: (ChainGroup & { firstPly: number })[] = []

  const firstAt = new Map<number, GroupableChain>()
  for (const [rootPly, list] of Array.from(byRoot.entries())) {
    firstAt.set(rootPly, [...list].sort((a, b) => a.terminal_blunder_ply - b.terminal_blunder_ply)[0])
  }

  for (const [rootPly, list] of Array.from(byRoot.entries())) {
    const first = firstAt.get(rootPly)!
    const middle = new Map<number, GroupMove>()
    for (const c of list) {
      for (const n of c.nodes) {
        if (n.move_ply > rootPly && n.move_ply < first.terminal_blunder_ply) middle.set(n.move_ply, at(n.move_ply, n.move_san))
      }
    }
    const blunders = [{ ...at(first.terminal_blunder_ply, first.terminal_blunder_san), chainId: first.id }]
    groups.push({
      kind: 'chain',
      key: `root-${rootPly}`,
      root: at(rootPly, list[0].root_move_san),
      middle: Array.from(middle.values()).sort((a, b) => a.ply - b.ply),
      blunders,
      chainIds: list.map(c => c.id),
      firstPly: rootPly,
    })
  }

  for (const { ply, san, list } of Array.from(alone.values())) {
    if (byRoot.has(ply) || Array.from(firstAt.values()).some(c => c.terminal_blunder_ply === ply)) continue
    groups.push({
      kind: 'alone',
      key: `alone-${ply}`,
      blunder: { ...at(ply, san), chainId: list[0].id },
      chainIds: list.map(c => c.id),
      firstPly: ply,
    })
  }

  return groups
    .sort((a, b) => a.firstPly - b.firstPly)
    .map(g => {
      const out: ChainGroup & { firstPly?: number } = { ...g }
      delete out.firstPly
      return out
    })
}

export function groupSentence(g: ChainGroup): string {
  if (g.kind === 'alone') return `${g.blunder.san} at move ${g.blunder.moveNumber} was a blunder on its own.`
  const b = g.blunders[0]
  return `${g.root.san} at move ${g.root.moveNumber} led to the blunder ${b.san} at move ${b.moveNumber}.`
}

export function middleLabel(count: number): string {
  return `${count} ${count === 1 ? 'move' : 'moves'} in between`
}
