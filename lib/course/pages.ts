import type { Color } from '../supabase/types'
import { buildCourse, chapterBySlug, type ChapterKey, type Course, type CourseGame, type CourseMove, type CourseOptions } from './course'
import { finishOf, placeOf, type SealFinish, type TryRow } from './finish'
import { HABITS } from './habits'
import { courseLesson, lessonGames } from './landing-lesson'
import { pathBoard } from './path-boards'
import { pathProps, type PathProps } from './props'
import { chapterSteps, courseSplits, seen, type ChapterSteps, type SealTry } from './steps'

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

export function pathPropsFromBuilt(built: Built, tries?: { rows: readonly TryRow[]; now: number }): PathProps {
  const path = pathProps(built.course)
  if (!tries) return path
  const place = Object.fromEntries(built.course.chapters.filter(c => c.open).map(c => [c.slug, placeOf(built.course, c.key, tries.rows, tries.now)]))
  return { ...path, places: place }
}

export interface FinishInput {
  rows: readonly TryRow[]
  seal: SealFinish
}

export interface NextBoard {
  fen: string
  color: Color
  from: string
  to: string
  reply: { from: string; to: string } | null
}

export interface NextChapter {
  n: number
  slug: string
  habit: string
  ready: boolean
  board: NextBoard | null
}

export interface ChapterPage {
  steps: ChapterSteps
  next?: NextChapter | null
  games: number
  lesson: boolean
}

export function chapterPageProps(
  rows: Rows,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  options: CourseOptions = {},
  finish?: FinishInput
): ChapterPage | null {
  if (!chapterBySlug(slug)) return null
  const built = { course: buildCourse(rows.games, rows.moves, options), analysed: rows.moves.map(m => m.game_id) }
  return chapterPropsFromBuilt(rows.games, built, slug, now, finishedAt, seal, finish)
}

function nextChapter(course: Course, key: string, rows: readonly TryRow[], now: number, asked: ReadonlySet<string>): NextChapter | null {
  const others = course.chapters.filter(c => c.open && c.key !== key).map(c => ({ c, phase: placeOf(course, c.key, rows, now).phase }))
  const next = others.find(o => o.phase === 'check') ?? others.find(o => o.phase === 'practice')
  return next ? { n: next.c.n, slug: next.c.slug, habit: HABITS[next.c.key], ready: next.phase === 'check', board: nextBoard(course, next.c.key, asked) } : null
}

function nextBoard(course: Course, key: ChapterKey, asked: ReadonlySet<string>): NextBoard | null {
  const seeIt = courseSplits(course).splits.get(key)?.seeIt ?? []
  const b = seeIt.filter(x => !asked.has(x.gameId)).flatMap(x => pathBoard(x, seen(x)) ?? [])[0]
  return b ? { fen: b.after, color: b.color, from: b.from, to: b.to, reply: b.threat && { from: b.threat.from, to: b.threat.to } } : null
}

export function chapterPropsFromBuilt(
  games: readonly CourseGame[],
  built: Built,
  slug: string,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  finish?: FinishInput
): ChapterPage | null {
  const text = chapterBySlug(slug)
  if (!text) return null
  const { course } = built
  const chapter = course.chapters.find(c => c.key === text.key)
  if (!chapter?.open) return null
  const steps = chapterSteps(course, text.key, games, new Set(built.analysed), now, finishedAt, seal, finish && finishOf(course, text.key, finish.rows, now, finish.seal))
  if (!steps) return null
  const lesson = courseLesson(course)
  const asked = new Set(lessonGames(lesson))
  return { steps: { ...steps, seeIt: steps.seeIt.filter(b => !asked.has(b.gameId)) }, games: course.games, lesson: text.key === 'moved' && lesson !== null, ...(finish ? { next: nextChapter(course, text.key, finish.rows, now, asked) } : {}) }
}
