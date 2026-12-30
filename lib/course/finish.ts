import type { ChapterKey, Course, CourseInstance } from './course'
import { keptBoard, type Kept, type KeptBoard } from './kept'
import { courseLesson, lessonGames } from './landing-lesson'
import { courseSplits, tried, type TryPosition } from './steps'

export type Stage = 'practice' | 'check'
export type TryResult = 'held' | 'missed' | 'shown' | 'unread'

export const PRACTICE_HELD = 6
export const PRACTICE_MOST = 12
export const PRACTICE_LEAST = 8
export const CHECK_BOARDS = 5
export const CHECK_AGAIN = 2

const HOUR_MS = 60 * 60 * 1000
export const GAP_MS = 72 * HOUR_MS
export const OPENS_MS = 60 * HOUR_MS

export interface TryRow {
  chapter: ChapterKey
  game_id: string
  ply_number: number
  stage: Stage
  move: string | null
  result: TryResult
  ends_set: boolean
  created_at: string
}

export interface FinishTarget {
  chapter: ChapterKey
  key: ChapterKey
  kind: 'slip' | 'save'
  stage: Stage
  last: boolean
  gameId: string
  ply: number
}
export type SealFinish = (t: FinishTarget) => string

export type FinishShown = { kept: Kept } & (
  | { phase: 'practice'; boards: TryPosition[];  need: number; started: boolean }
  | { phase: 'waiting'; on: string; again: boolean }
  | { phase: 'check'; boards: TryPosition[]; started: boolean;  owed: boolean }
  | { phase: 'learned'; at: string }
)

const idOf = (x: { game_id: string; ply_number: number }) => `${x.game_id}:${x.ply_number}`
const idAt = (x: CourseInstance) => `${x.gameId}:${x.ply}`

interface Answered {
  held: boolean
  at: number
  move: string | null
}

export interface Standing {
  practice: Map<string, Answered>
  held: number
  practiceDone: number | null
  check: Map<string, Answered>
  setOver: boolean
  learnedAt: number | null
}

export function standing(rows: readonly TryRow[]): Standing {
  const s: Standing = { practice: new Map(), held: 0, practiceDone: null, check: new Map(), setOver: false, learnedAt: null }
  const at = (r: TryRow) => Date.parse(r.created_at)
  const unread = new Set<string>()
  let ended = false
  for (const r of [...rows].filter(x => Number.isFinite(at(x))).sort((a, b) => at(a) - at(b))) {
    const held = r.result === 'held'
    const id = idOf(r)
    const t = at(r)
    if (r.result === 'unread') {
      if (r.stage === 'check' && !s.check.has(id)) unread.add(id)
      continue
    }
    if (r.stage === 'practice') {
      if (s.practiceDone !== null || s.practice.has(id)) continue
      s.practice.set(id, { held, at: t, move: r.move })
      if (held) s.held++
      if (r.ends_set || s.held >= PRACTICE_HELD || s.practice.size >= PRACTICE_MOST) s.practiceDone = t
      continue
    }
    if (s.practiceDone === null || t < s.practiceDone + OPENS_MS || s.learnedAt !== null) continue
    const before = s.check.get(id)
    if (before && (before.held || t < before.at + OPENS_MS)) continue
    s.check.set(id, { held, at: t, move: r.move })
    unread.delete(id)
    ended ||= r.ends_set
    if (s.check.size >= CHECK_BOARDS || (ended && !unread.size)) s.setOver = true
    if (s.setOver && Array.from(s.check.values()).every(a => a.held)) s.learnedAt = t
  }
  return s
}

function mixed<T extends CourseInstance>(xs: readonly T[], salt: string): T[] {
  const n = (x: T) => {
    let h = 2166136261
    for (const c of `${salt}${idAt(x)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
    return h >>> 0
  }
  return [...xs].sort((a, b) => n(a) - n(b) || idAt(a).localeCompare(idAt(b)))
}

export interface Pool {
  slips: CourseInstance[]
  saves: CourseInstance[]
  others: CourseInstance[]
  seen: CourseInstance[]
}

function canStillMate(fen: string, color: CourseInstance['color']): boolean {
  const own = (fen.split(' ')[0].match(color === 'white' ? /[PNBRQ]/g : /[pnbrq]/g) ?? []).join('').toLowerCase()
  return own.length > 1 || /[prq]/.test(own)
}

export function poolOf(course: Course, key: ChapterKey): Pool {
  const split = courseSplits(course).splits.get(key)
  const lesson = courseLesson(course)
  const asked = new Set(lessonGames(lesson))
  const learnt = key === 'moved' && lesson ? [lesson.opener, ...lesson.fading, lesson.fresh] : split?.tryFirst ? [split.tryFirst] : []
  const saves = (course.saves ?? []).filter(x => canStillMate(x.fenBefore, x.color))
  return {
    slips: (split?.practice ?? []).filter(x => !asked.has(x.gameId)),
    saves: saves.filter(x => x.key === key),
    others: saves.filter(x => x.key !== key),
    seen: learnt,
  }
}

export function practiceBoards(pool: Pool, s: Standing, elsewhere: ReadonlySet<string>): CourseInstance[] {
  const some = (xs: readonly CourseInstance[]) => xs.slice(Math.min(2, Math.floor(xs.length / 2)))
  const slips = some(pool.slips).slice(0, PRACTICE_MOST / 2)
  const own = [...slips, ...some(pool.saves)]
  const others = some(pool.others.filter(x => !elsewhere.has(idAt(x)))).slice(0, Math.max(0, PRACTICE_LEAST - own.length))
  return mixed([...own, ...others].filter(x => !s.practice.has(idAt(x))), 'practice').slice(0, PRACTICE_MOST - s.practice.size)
}

export function checkBoards(pool: Pool, s: Standing, elsewhere: ReadonlySet<string>): CourseInstance[] {
  const left = CHECK_BOARDS - s.check.size
  if (s.setOver || left <= 0) return []
  const everything = [...pool.slips, ...pool.saves, ...pool.others, ...pool.seen]
  const missed = everything.filter(x => s.practice.get(idAt(x))?.held === false)
  const fresh = (xs: readonly CourseInstance[]) => xs.filter(x => !s.practice.has(idAt(x)) && !elsewhere.has(idAt(x)))
  const [slips, saves, others] = [fresh(pool.slips), fresh(pool.saves), fresh(pool.others)]
  const askedAgain = Array.from(s.check.keys()).filter(id => s.practice.has(id)).length
  const wanted = [
    ...missed.filter(x => !s.check.has(idAt(x))).slice(0, Math.max(0, CHECK_AGAIN - askedAgain)),
    ...others.slice(0, 1), ...slips.slice(0, 1), ...saves.slice(0, 1), ...slips.slice(1, 2), ...saves.slice(1), ...slips.slice(2), ...others.slice(1),
    ...missed, ...pool.seen, ...pool.slips, ...pool.saves,
  ]
  const out = new Map<string, CourseInstance>()
  for (const x of wanted) if (out.size < left && !s.check.has(idAt(x))) out.set(idAt(x), x)
  return mixed(Array.from(out.values()), 'check')
}

const boardsOf = (course: Course) => new Map([...course.chapters.flatMap(c => c.instances), ...(course.saves ?? [])].map(x => [idAt(x), x]))

function triesOf(rows: readonly TryRow[], key: ChapterKey, boards: ReadonlyMap<string, CourseInstance>): TryRow[] {
  return rows.filter(r => r.chapter === key && (r.stage === 'practice' || r.result === 'held' || boards.has(idOf(r))))
}

const day = (t: number) => new Date(t).toISOString()

export function finishOf(course: Course, key: ChapterKey, rows: readonly TryRow[], now: number, seal: SealFinish): FinishShown {
  const all = boardsOf(course)
  const s = standing(triesOf(rows, key, all))
  const pool = poolOf(course, key)
  const elsewhere = new Set(rows.filter(r => r.chapter !== key).map(idOf))
  const slips = new Set(course.chapters.flatMap(c => c.instances.map(idAt)))
  const missed = Array.from(s.check).filter(([, a]) => !a.held)
  const coming = new Set([...checkBoards(pool, s, elsewhere).map(idAt), ...missed.map(([id]) => id)])
  const held = (tries: ReadonlyMap<string, Answered>): KeptBoard[] =>
    Array.from(tries).sort(([, a], [, b]) => a.at - b.at).flatMap(([id, a]) => {
      const x = a.held && !coming.has(id) ? all.get(id) : undefined
      return (x && keptBoard(x, a.move, slips.has(id))) ?? []
    })
  const kept: Kept = { practice: held(s.practice), check: held(s.check) }
  if (s.learnedAt !== null) return { phase: 'learned', at: day(s.learnedAt), kept }
  const send = (xs: readonly CourseInstance[], stage: Stage, endsSet: boolean) =>
    xs.map((x, i) => tried(x, t => seal({ ...t, chapter: key, key: x.key, kind: slips.has(idAt(x)) ? 'slip' : 'save', stage, last: endsSet && i === xs.length - 1 })))

  if (s.practiceDone === null) {
    return { phase: 'practice', boards: send(practiceBoards(pool, s, elsewhere), 'practice', true), need: PRACTICE_HELD - s.held, started: s.practice.size > 0, kept }
  }
  if (now < s.practiceDone + OPENS_MS) return { phase: 'waiting', on: day(s.practiceDone + GAP_MS), again: false, kept }

  if (!s.setOver) {
    return { phase: 'check', boards: send(checkBoards(pool, s, elsewhere), 'check', true), started: s.check.size > 0, owed: missed.length > 0, kept }
  }
  const due = missed.filter(([, a]) => now >= a.at + OPENS_MS).map(([id]) => id)
  if (!due.length) return { phase: 'waiting', on: day(Math.min(...missed.map(([, a]) => a.at)) + GAP_MS), again: true, kept }
  const again = due.flatMap(id => all.get(id) ?? [])
  return { phase: 'check', boards: send(again, 'check', true), started: true, owed: due.length < missed.length, kept }
}

export type FinishPlace = { phase: 'practice' | 'check' | 'learned' } | { phase: 'waiting'; on: string }

export function placeOf(course: Course, key: ChapterKey, rows: readonly TryRow[], now: number): FinishPlace {
  const s = standing(triesOf(rows, key, boardsOf(course)))
  if (s.learnedAt !== null) return { phase: 'learned' }
  if (s.practiceDone === null) return { phase: 'practice' }
  if (now < s.practiceDone + OPENS_MS) return { phase: 'waiting', on: day(s.practiceDone + GAP_MS) }
  const missed = Array.from(s.check.values()).filter(a => !a.held)
  const waits = s.setOver && missed.every(a => now < a.at + OPENS_MS)
  return waits ? { phase: 'waiting', on: day(Math.min(...missed.map(a => a.at)) + GAP_MS) } : { phase: 'check' }
}
