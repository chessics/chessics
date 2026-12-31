import type { ChapterKey, ChapterSummary, Course, CourseGame } from './course'
import type { FinishPlace } from './finish'
import { HABITS } from './habits'
import { courseLesson, lessonGames } from './landing-lesson'
import { pathBoard, type PathBoard } from './path-boards'
import { courseSplits, seen, splitInstances, tryable } from './steps'

export interface PathChapter {
  key: ChapterKey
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
  others: PathCurrent[]
  places?: Record<string, FinishPlace>
}

export function pathProps(course: Course): PathProps {
  const chapters = course.chapters.map(c => ({ key: c.key, n: c.n, slug: c.slug, title: c.title, habit: HABITS[c.key], count: c.instances.length, games: c.games, open: c.open }))
  const { splits, tryGames } = courseSplits(course)
  const lesson = courseLesson(course)
  const asked = new Set(lessonGames(lesson))
  const kept = new Set([...Array.from(tryGames), ...Array.from(asked)])
  const shown = course.chapters
    .filter(c => c.open || c.key === course.current)
    .map((c): PathCurrent => {
      const { seeIt } = splits.get(c.key) ?? splitInstances(tryable(course, c))
      return {
        ...chapters[c.n - 1],
        lossGames: c.lossGames,
        replay: seeIt.filter(x => !asked.has(x.gameId)).flatMap(x => pathBoard(x, seen(x)) ?? []),
        door: doorRows(c.instances, kept),
        start: lesson && c.key === 'moved' ? 'landing-square' : `${c.slug}?step=learn`,
      }
    })
  const current = shown.find(c => c.key === course.current) ?? null
  return { games: course.games, chapters, current, others: shown.filter(c => c !== current) }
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
