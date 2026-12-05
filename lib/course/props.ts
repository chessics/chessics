import type { ChapterSummary, Course, CourseGame } from './course'
import { sortGames } from './course'
import { courseSplits, splitInstances, timeline, tryable, type SeenBoard } from './steps'

export interface PathChapter {
  n: number
  slug: string
  title: string
  short: string
  count: number
  games: number
  open: boolean
}

export interface PathCurrent extends PathChapter {
  timeline: Array<0 | 1 | 2>
  replay: SeenBoard[]
  replayCells: number[]
  door: Array<{ gameId: string | null; moveNumber: string | null; result: CourseGame['result']; playedAt: string | null; link: boolean }>
}

export interface PathProps {
  games: number
  chapters: PathChapter[]
  current: PathCurrent | null
}

export function pathProps(course: Course, games: readonly CourseGame[], analysedIds: ReadonlySet<string>): PathProps {
  const chapters = course.chapters.map(c => ({ n: c.n, slug: c.slug, title: c.title, short: c.short, count: c.instances.length, games: c.games, open: c.open }))
  const cur = course.chapters.find(c => c.key === course.current)
  let current: PathCurrent | null = null
  if (cur) {
    const played = sortGames(games.filter(g => g.user_color && analysedIds.has(g.id)))
    const index = new Map(played.map((g, i) => [g.id, i]))
    const { splits, tryGames } = courseSplits(course)
    const { seeIt } = splits.get(cur.key) ?? splitInstances(tryable(course, cur))
    const replay: SeenBoard[] = seeIt.map(x => ({
      gameId: x.gameId,
      ply: x.ply,
      fen: x.fenBefore,
      color: x.color,
      lastMove: x.lastMove ? { fen: x.lastMove.fen, from: x.lastMove.from, to: x.lastMove.to, san: x.lastMove.san } : null,
      moveNumber: `${Math.ceil(x.ply / 2)}${x.ply % 2 === 1 ? '.' : '...'}`,
      result: x.result,
      opponent: x.opponent,
      playedAt: x.playedAt,
      san: x.san,
      from: x.from,
      to: x.to,
    }))
    current = {
      ...chapters[cur.n - 1],
      timeline: timeline(played, cur),
      replay,
      replayCells: replay.map(r => index.get(r.gameId) ?? -1),
      door: doorRows(cur.instances, tryGames),
    }
  }
  return { games: course.games, chapters, current }
}

function doorRows(instances: ChapterSummary['instances'], tryGames: ReadonlySet<string>): PathCurrent['door'] {
  const seen = new Set<string>()
  const firsts = instances.filter(x => (seen.has(x.gameId) ? false : (seen.add(x.gameId), true)))
  const rows = firsts.map(x => {
    const link = !tryGames.has(x.gameId)
    return {
      gameId: link ? x.gameId : null,
      moveNumber: link ? `${Math.ceil(x.ply / 2)}${x.ply % 2 === 1 ? '.' : '...'}` : null,
      result: x.result,
      playedAt: link ? x.playedAt : null,
      link,
    }
  })
  return [...rows.filter(d => d.link), ...rows.filter(d => !d.link)]
}
