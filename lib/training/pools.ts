import { visibilityBand } from '../maia/scores'

const preferredTeachingBand = 'usually_found'

export interface PoolSplit<T> {
  training: T[]
  neither: T[]
  legacy: T[]
}

export function poolLabel(id: string, pHeld: ReadonlyMap<string, number>, read: ReadonlySet<string>): 'training' | 'neither' | 'legacy' {
  if (!read.has(id)) return 'legacy'
  return pHeld.has(id) ? 'training' : 'neither'
}

export function splitPools<T extends { id: string }>(
  fresh: T[], pHeld: ReadonlyMap<string, number>, read: ReadonlySet<string>,
): PoolSplit<T> {
  const split: PoolSplit<T> = { training: [], neither: [], legacy: [] }
  for (const item of fresh) split[poolLabel(item.id, pHeld, read)].push(item)
  return split
}

export function servedNew<T extends { id: string; game_id: string; tag: string | null; clear_answer?: boolean }>(
  fresh: T[], pHeld: ReadonlyMap<string, number>, read: ReadonlySet<string>, repeatedGames: ReadonlySet<string>,
): T[] {
  const groups = new Map<string, { index: number; preferred: T[]; other: T[] }>()
  const slots = fresh.map(item => {
    const game = repeatedGames.has(item.game_id) ? item.game_id : null
    const key = JSON.stringify([item.tag, game, !!item.clear_answer])
    const group = groups.get(key) ?? { index: 0, preferred: [], other: [] }
    const preferred = read.has(item.id) && visibilityBand(pHeld.get(item.id) ?? null) === preferredTeachingBand
    if (preferred) group.preferred.push(item)
    else group.other.push(item)
    groups.set(key, group)
    return group
  })
  return slots.map(group => {
    const i = group.index++
    return i < group.preferred.length ? group.preferred[i] : group.other[i - group.preferred.length]
  })
}
