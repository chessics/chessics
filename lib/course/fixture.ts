import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CourseGame, CourseMove } from './course'
import type { TryRow } from './finish'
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

export function withSaveGames(f: CourseFixture): CourseFixture {
  const raw = JSON.parse(readFileSync(join(process.cwd(), 'app', 'dev', 'course', 'fixture-saves.json'), 'utf8'))
  return { games: [...f.games, ...raw.games], moves: [...f.moves, ...raw.moves] }
}

export function devTries(name: string): TryRow[] {
  const g = globalThis as { __courseTries?: Record<string, TryRow[]> }
  g.__courseTries ??= {}
  return (g.__courseTries[name] ??= [])
}
const DAY_MS = 24 * 60 * 60 * 1000
export const devNow = (day: unknown) => Date.now() + (typeof day === 'string' && /^\d{1,3}$/.test(day) ? Number(day) : 0) * DAY_MS

export function readCourseFixture(name: CourseFixtureName): CourseFixture {
  const raw = JSON.parse(readFileSync(join(process.cwd(), 'app', 'dev', 'course', `fixture-${name}.json`), 'utf8'))
  return { games: raw.games, moves: raw.moves }
}
