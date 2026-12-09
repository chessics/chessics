import { buildCourse, chapterBySlug, type Course, type CourseGame, type CourseMove, type CourseOptions } from './course'
import { pathProps, type PathProps } from './props'
import { chapterSteps, type ChapterSteps, type SealTry } from './steps'

export interface Rows {
  games: readonly CourseGame[]
  moves: readonly CourseMove[]
}

export function coursePathProps(rows: Rows, options: CourseOptions = {}): PathProps {
  return pathPropsFromBuilt(rows.games, { course: buildCourse(rows.games, rows.moves, options), analysed: rows.moves.map(m => m.game_id) })
}

export interface Built {
  course: Course
  analysed: readonly string[]
}

export function pathPropsFromBuilt(games: readonly CourseGame[], built: Built): PathProps {
  return pathProps(built.course, games, new Set(built.analysed))
}

export function chapterPageProps(
  rows: Rows,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  options: CourseOptions = {}
): { steps: ChapterSteps; games: number } | null {
  if (!chapterBySlug(slug)) return null
  const built = { course: buildCourse(rows.games, rows.moves, options), analysed: rows.moves.map(m => m.game_id) }
  return chapterPropsFromBuilt(rows.games, built, slug, now, finishedAt, seal)
}

export function chapterPropsFromBuilt(
  games: readonly CourseGame[],
  built: Built,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry
): { steps: ChapterSteps; games: number } | null {
  const text = chapterBySlug(slug)
  if (!text) return null
  const { course } = built
  const chapter = course.chapters.find(c => c.key === text.key)
  if (!chapter?.open) return null
  const steps = chapterSteps(course, text.key, games, new Set(built.analysed), now, finishedAt, seal)
  return steps && { steps, games: course.games }
}
