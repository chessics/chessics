import { CHAPTERS, provenChapter, type ChapterKey, type ChapterText, type CourseMove } from '../course/course'
import { RECURRING_GAMES, type InstanceFacts } from '../diagnosis/finding'

export interface BoardHabitGroup {
  key: ChapterKey
  chapter: ChapterText
  instances: InstanceFacts[]
}

export interface BoardSplit {
  habits: BoardHabitGroup[]
  remainder: InstanceFacts[]
}

const rowKey = (gameId: string, ply: number) => `${gameId}:${ply}`

export function leadLabel(lead: InstanceFacts, rows: ReadonlyMap<string, CourseMove>): ChapterKey | null {
  const row = rows.get(rowKey(lead.gameId, lead.rootPly))
  if (!row || row.san !== lead.rootSan || row.fen_before !== lead.fenBefore) return null
  const at = (ply: number) => rows.get(rowKey(lead.gameId, ply))
  return provenChapter(row, at(lead.rootPly - 1), at(lead.rootPly + 1), lead.userColor)
}

export function boardSplit(leads: readonly InstanceFacts[], moves: readonly CourseMove[] | null): BoardSplit {
  const rows = new Map<string, CourseMove>()
  for (const m of moves ?? []) rows.set(rowKey(m.game_id, m.ply_number), m)
  const perGame = new Map<string, InstanceFacts>()
  for (const i of leads) {
    const prev = perGame.get(i.gameId)
    if (!prev || i.rootPly < prev.rootPly) perGame.set(i.gameId, i)
  }
  const unique = Array.from(perGame.values())
  const byKey = new Map<ChapterKey, InstanceFacts[]>()
  const labelled = new Set<InstanceFacts>()
  for (const i of unique) {
    const key = moves ? leadLabel(i, rows) : null
    if (!key) continue
    byKey.set(key, [...(byKey.get(key) ?? []), i])
  }
  const order = (k: ChapterKey) => CHAPTERS.findIndex((c) => c.key === k)
  const habits = Array.from(byKey.entries())
    .filter(([, list]) => list.length >= RECURRING_GAMES)
    .sort(([a, x], [b, y]) => y.length - x.length || order(a) - order(b))
    .map(([key, instances]): BoardHabitGroup => {
      instances.forEach((i) => labelled.add(i))
      return { key, chapter: CHAPTERS[order(key)]!, instances }
    })
  return { habits, remainder: unique.filter((i) => !labelled.has(i)) }
}

export function leadPlies(leads: readonly Pick<InstanceFacts, 'gameId' | 'rootPly'>[]): { gameId: string; ply: number }[] {
  return leads.flatMap((i) => [
    { gameId: i.gameId, ply: i.rootPly - 1 },
    { gameId: i.gameId, ply: i.rootPly },
    { gameId: i.gameId, ply: i.rootPly + 1 },
  ])
}
