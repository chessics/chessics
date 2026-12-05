import { buildCourse, chapterBySlug, type CourseGame, type CourseMove, type CourseOptions } from './course'
import { pathProps, type PathProps } from './props'
import { chapterSteps, type ChapterSteps, type SealTry } from './steps'

export interface Rows {
  games: readonly CourseGame[]
  moves: readonly CourseMove[]
}

export function coursePathProps(rows: Rows, options: CourseOptions = {}): PathProps {
  const course = buildCourse(rows.games, rows.moves, options)
  return pathProps(course, rows.games, new Set(rows.moves.map(m => m.game_id)))
}

export function chapterPageProps(
  rows: Rows,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  options: CourseOptions = {}
): { steps: ChapterSteps; games: number } | null {
  const text = chapterBySlug(slug)
  if (!text) return null
  const course = buildCourse(rows.games, rows.moves, options)
  const chapter = course.chapters.find(c => c.key === text.key)
  if (!chapter?.open) return null
  const steps = chapterSteps(course, text.key, rows.games, new Set(rows.moves.map(m => m.game_id)), now, finishedAt, seal)
  return steps && { steps, games: course.games }
}
