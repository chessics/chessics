import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CourseGame, CourseMove } from './course'
import { tryRefKey } from './try-ref'

export const COURSE_FIXTURES = ['a', 'b', 'few'] as const
export type CourseFixtureName = (typeof COURSE_FIXTURES)[number]

export interface CourseFixture {
  games: CourseGame[]
  moves: CourseMove[]
}

export const DEV_COURSE_USER = 'dev-course'
export const devTryKey = () => tryRefKey('chessics dev course harness')!

export const isCourseFixture =(s: unknown): s is CourseFixtureName => typeof s === 'string' && (COURSE_FIXTURES as readonly string[]).includes(s)

export function readCourseFixture(name: CourseFixtureName): CourseFixture {
  const raw = JSON.parse(readFileSync(join(process.cwd(), 'app', 'dev', 'course', `fixture-${name}.json`), 'utf8'))
  return { games: raw.games, moves: raw.moves }
}
