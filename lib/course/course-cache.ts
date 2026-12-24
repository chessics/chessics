import { createHash } from 'node:crypto'
import { recountStore, type RecountStore } from '@/lib/diagnosis/recount-cache'
import { CHAPTERS, type Course, type CourseGame } from './course'

export const COURSE_RULES_SHA = '3dc32e0405d2882cb71cc6ea5aae762f32c98c1a5e84623b761d21a1d074db54'

export const COURSE_TTL_S = 7 * 24 * 60 * 60
export const COURSE_TIMEOUT_MS = 500
export const COURSE_MAX_BYTES = 900_000

export type CourseStore = RecountStore
export const courseStore = (): CourseStore | null => recountStore()

export interface BuiltCourse {
  course: Course
  analysed: string[]
}

export type FingerprintGame = CourseGame & { analysisId: string | null }

export function courseKey(userId: string, accountId: string | null | undefined, withholdReportBoards: boolean, withSaves = false): string {
  const account = accountId === undefined ? 'all' : accountId === null ? 'none' : accountId
  return `course:${COURSE_RULES_SHA.slice(0, 16)}:${userId}:${account}:${withholdReportBoards ? 'v2' : 'v1'}${withSaves ? ':saves' : ''}`
}

export function courseFingerprint(games: readonly FingerprintGame[]): string {
  const rows = [...games]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((g) => [g.id, g.analysisId, g.analysed_at, g.user_color, g.result, g.played_at, g.opponent_username])
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex')
}

export function serializeCourse(fingerprint: string, built: BuiltCourse): string {
  const { reportShown, ...rest } = built.course
  return JSON.stringify({
    fingerprint,
    course: { ...rest, reportShown: reportShown ? Array.from(reportShown.entries()) : reportShown ?? undefined },
    analysed: built.analysed,
  })
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

function isInstance(x: unknown): boolean {
  const r = x as Record<string, unknown> | null
  return !!r && typeof r === 'object' && isStr(r.key) && isStr(r.gameId) && isInt(r.ply) && isStr(r.san) &&
    isStr(r.from) && isStr(r.to) && isStr(r.fenBefore) && isStr(r.fenAfter) && isStr(r.color)
}

export function parseCachedCourse(raw: unknown, fingerprint: string, withSaves = false): BuiltCourse | null {
  let value = raw
  if (isStr(value)) {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  const r = value as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || r.fingerprint !== fingerprint) return null
  const c = r.course as Record<string, unknown> | null
  if (!c || typeof c !== 'object' || !isInt(c.games) || !isInt(c.losses)) return null
  if (!(c.current === null || CHAPTERS.some((t) => t.key === c.current))) return null
  const chapters = c.chapters
  if (!Array.isArray(chapters) || chapters.length !== CHAPTERS.length) return null
  const chaptersOk = chapters.every((ch: Record<string, unknown>, i) =>
    !!ch && ch.key === CHAPTERS[i].key && isInt(ch.n) && isInt(ch.games) && isInt(ch.lossGames) &&
    typeof ch.open === 'boolean' && Array.isArray(ch.instances) && ch.instances.every(isInstance))
  if (!chaptersOk) return null
  let reportShown: Map<string, number> | null | undefined = undefined
  if (c.reportShown === null) reportShown = null
  else if (c.reportShown !== undefined) {
    if (!Array.isArray(c.reportShown) || !c.reportShown.every((e) => Array.isArray(e) && isStr(e[0]) && isInt(e[1]))) return null
    reportShown = new Map(c.reportShown as Array<[string, number]>)
  }
  if (withSaves ? !Array.isArray(c.saves) || !c.saves.every(isInstance) : c.saves !== undefined) return null
  if (!Array.isArray(r.analysed) || !r.analysed.every(isStr)) return null
  const course = { ...(c as unknown as Course) }
  delete course.reportShown
  return {
    course: reportShown === undefined ? course : { ...course, reportShown },
    analysed: r.analysed as string[],
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

const errorName = (err: unknown) => (err instanceof Error ? err.name : typeof err)

export async function readCachedCourse(store: CourseStore | null, key: string): Promise<{ value: unknown; failed: boolean }> {
  if (!store) return { value: null, failed: false }
  try {
    return { value: await withTimeout(store.get(key), COURSE_TIMEOUT_MS), failed: false }
  } catch (err) {
    console.error(`[course-cache] read failed (${errorName(err)}), building`)
    return { value: null, failed: true }
  }
}

export async function saveCachedCourse(store: CourseStore | null, key: string, fingerprint: string, built: BuiltCourse): Promise<void> {
  if (!store) return
  const body = serializeCourse(fingerprint, built)
  if (Buffer.byteLength(body) > COURSE_MAX_BYTES) return
  try {
    await withTimeout(store.set(key, body, COURSE_TTL_S), COURSE_TIMEOUT_MS)
  } catch (err) {
    console.error(`[course-cache] save failed (${errorName(err)})`)
  }
}
