import type { ChapterSummary, Course, CourseGame } from './course'
import type { FinishPlace } from './finish'
import { HABITS } from './habits'
import { courseLesson, lessonGames } from './landing-lesson'
import { pathBoard, type PathBoard } from './path-boards'
import { courseSplits, seen, splitInstances, tryable } from './steps'

export interface PathChapter {
  n: number
  slug: string
  title: string
  habit: string
  count: number
  games: number
  open: boolean
}

export interface PathCurrent extends PathChapter {
  lossGames: number
  replay: PathBoard[]
  door: Array<{ gameId: string | null; moveNumber: string | null; result: CourseGame['result']; playedAt: string | null; link: boolean }>
  start: string
}

export interface PathProps {
  games: number
  chapters: PathChapter[]
  current: PathCurrent | null
  places?: Record<string, FinishPlace>
}

export function pathProps(course: Course): PathProps {
  const chapters = course.chapters.map(c => ({ n: c.n, slug: c.slug, title: c.title, habit: HABITS[c.key], count: c.instances.length, games: c.games, open: c.open }))
  const cur = course.chapters.find(c => c.key === course.current)
  let current: PathCurrent | null = null
  if (cur) {
    const { splits, tryGames } = courseSplits(course)
    const { seeIt } = splits.get(cur.key) ?? splitInstances(tryable(course, cur))
    const lesson = courseLesson(course)
    const asked = new Set(lessonGames(lesson))
    current = {
      ...chapters[cur.n - 1],
      lossGames: cur.lossGames,
      replay: seeIt.filter(x => !asked.has(x.gameId)).flatMap(x => pathBoard(x, seen(x)) ?? []),
      door: doorRows(cur.instances, new Set([...Array.from(tryGames), ...Array.from(asked)])),
      start: lesson && cur.key === 'moved' ? 'landing-square' : `${cur.slug}?step=learn`,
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
