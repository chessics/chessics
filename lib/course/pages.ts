import { buildCourse, chapterBySlug, type Course, type CourseGame, type CourseMove, type CourseOptions } from './course'
import { courseLesson, lessonGames } from './landing-lesson'
import { pathProps, type PathProps } from './props'
import { chapterSteps, type ChapterSteps, type SealTry } from './steps'

export interface Rows {
  games: readonly CourseGame[]
  moves: readonly CourseMove[]
}

export function coursePathProps(rows: Rows, options: CourseOptions = {}): PathProps {
  return pathProps(buildCourse(rows.games, rows.moves, options))
}

export interface Built {
  course: Course
  analysed: readonly string[]
}

export function pathPropsFromBuilt(built: Built): PathProps {
  return pathProps(built.course)
}

export interface ChapterPage {
  steps: ChapterSteps
  games: number
  lesson: boolean
}

export function chapterPageProps(
  rows: Rows,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  options: CourseOptions = {}
): ChapterPage | null {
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
): ChapterPage | null {
  const text = chapterBySlug(slug)
  if (!text) return null
  const { course } = built
  const chapter = course.chapters.find(c => c.key === text.key)
  if (!chapter?.open) return null
  const steps = chapterSteps(course, text.key, games, new Set(built.analysed), now, finishedAt, seal)
  if (!steps) return null
  const lesson = courseLesson(course)
  const asked = new Set(lessonGames(lesson))
  return { steps: { ...steps, seeIt: steps.seeIt.filter(b => !asked.has(b.gameId)) }, games: course.games, lesson: text.key === 'moved' && lesson !== null }
}
