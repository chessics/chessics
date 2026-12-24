import type { GroupFacts } from '../diagnosis/finding'

export const BOARD_READ_TAGS: Readonly<Record<string, string>> = {
  king_safety: 'Moved a pawn in front of your castled king',
  pawn_structure_weakness: 'Pawn move that left you a weak pawn',
}

export function namedGroups<G extends Pick<GroupFacts, 'tag' | 'label' | 'recurring'>>(groups: readonly G[], v2: boolean): G[] {
  if (!v2) return [...groups]
  return groups.flatMap((g) => {
    const label = Object.prototype.hasOwnProperty.call(BOARD_READ_TAGS, g.tag) ? BOARD_READ_TAGS[g.tag]! : null
    return label && g.recurring ? [{ ...g, label }] : []
  })
}
