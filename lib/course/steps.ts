import type { Color, Game } from '../supabase/types'
import type { ChapterKey, ChapterSummary, Course, CourseGame, CourseInstance } from './course'
import { sortGames } from './course'
import { HABITS } from './habits'
import { pathBoard, type PathBoard } from './path-boards'
import type { FinishShown } from './finish'
import { needsGames, proveIt, type ProofHabit } from './prove-it'

export const SEE_IT_BOARDS = 6
export const PRACTICE_POSITIONS = 5

interface Shown {
  gameId: string
  ply: number
  fen: string
  color: Color
  lastMove: { fen: string; from: string; to: string; san: string } | null
  moveNumber: string
  result: Game['result']
  opponent: string | null
  playedAt: string | null
}

export interface SeenBoard extends Shown {
  san: string
  from: string
  to: string
}

export interface TryPosition {
  ref: string
  fen: string
  color: Color
  lastMove: Shown['lastMove']
  moveNumber: string
}

export type SealTry = (t: { gameId: string; ply: number }) => string

export interface ChapterSteps {
  key: ChapterKey
  n: number
  slug: string
  title: string
  habit: string
  rule: string
  total: number
  games: number
  seeIt: PathBoard[]
  tryFirst: TryPosition | null
  practice: TryPosition[]
  timeline: Array<0 | 1 | 2>
  proof: ProofShown
  finish?: FinishShown
}

export interface ProofShown {
  status: string
  message: string
  test?: { games: number; allowed: number; before: number }
}

const HABIT: Record<ChapterKey, ProofHabit> = {
  moved: 'a piece you just moved',
  lastmove: 'what their last move attacks',
  mate: 'a mate you allowed',
}

export const moveNumber = (ply: number) => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '...'}`

function shown(x: CourseInstance): Shown {
  return {
    gameId: x.gameId,
    ply: x.ply,
    fen: x.fenBefore,
    color: x.color,
    lastMove: x.lastMove ? { fen: x.lastMove.fen, from: x.lastMove.from, to: x.lastMove.to, san: x.lastMove.san } : null,
    moveNumber: moveNumber(x.ply),
    result: x.result,
    opponent: x.opponent,
    playedAt: x.playedAt,
  }
}

export const seen = (x: CourseInstance): SeenBoard => ({ ...shown(x), san: x.san, from: x.from, to: x.to })

export function tried(x: CourseInstance, seal: SealTry): TryPosition {
  const s = shown(x)
  return { ref: seal({ gameId: x.gameId, ply: x.ply }), fen: s.fen, color: s.color, lastMove: s.lastMove, moveNumber: s.moveNumber }
}

function ranked(xs: readonly CourseInstance[]): CourseInstance[] {
  const at = (x: CourseInstance) => (x.playedAt ? Date.parse(x.playedAt) : Number.NEGATIVE_INFINITY)
  return [...xs].sort((a, b) =>
    Number(b.result === 'loss') - Number(a.result === 'loss') || at(b) - at(a) || a.gameId.localeCompare(b.gameId) || a.ply - b.ply)
}

export interface Split {
  tryFirst: CourseInstance | null
  seeIt: CourseInstance[]
  practice: CourseInstance[]
}

function oneEach(instances: readonly CourseInstance[], taken: ReadonlySet<string>): CourseInstance[] {
  const games = new Set<string>()
  return ranked(instances).filter(x => !taken.has(x.gameId) && (games.has(x.gameId) ? false : (games.add(x.gameId), true)))
}

function practiceFrom(rest: CourseInstance[]) {
  const practiceCount = Math.min(PRACTICE_POSITIONS, Math.floor(rest.length / 2))
  const seeCount = Math.min(SEE_IT_BOARDS, rest.length - practiceCount)
  return { practice: rest.slice(seeCount, seeCount + practiceCount), rest, seeCount }
}

type Tries = { tryFirst: CourseInstance | null } & ReturnType<typeof practiceFrom>

function triesFor(instances: readonly CourseInstance[], taken: ReadonlySet<string>): Tries {
  const firsts = oneEach(instances, taken)
  return { tryFirst: firsts[0] ?? null, ...practiceFrom(firsts.slice(1)) }
}

const tryGames = (t: { tryFirst: CourseInstance | null; practice: readonly CourseInstance[] }) =>
  [t.tryFirst, ...t.practice].filter((x): x is CourseInstance => x !== null).map(x => x.gameId)

export function splitInstances(instances: readonly CourseInstance[], claimed: ReadonlySet<string> = new Set()): Split {
  const t = triesFor(instances, claimed)
  const own = new Set(tryGames(t))
  const seeIt = t.rest.filter(x => !own.has(x.gameId) && !claimed.has(x.gameId)).slice(0, t.seeCount)
  return { tryFirst: t.tryFirst, seeIt, practice: t.practice }
}

export function tryable(course: Pick<Course, 'reportShown'>, chapter: Pick<ChapterSummary, 'instances'>): CourseInstance[] {
  const shown = course.reportShown
  if (!shown) return [...chapter.instances]
  return chapter.instances.filter(x => {
    const ply = shown.get(x.gameId)
    return ply === undefined || x.ply > ply
  })
}

export function courseSplits(course: Course): { splits: Map<ChapterKey, Split>; tryGames: Set<string> } {
  if (course.saves) return checkedSplits(course)
  const taken = new Set<string>()
  const open = course.chapters.filter(c => c.open)
  const firsts = new Map<ChapterKey, CourseInstance | null>()
  for (const c of open) {
    const first = oneEach(tryable(course, c), taken)[0] ?? null
    if (first) taken.add(first.gameId)
    firsts.set(c.key, first)
  }
  const tries = new Map<ChapterKey, Tries>()
  for (const c of open) {
    const tryFirst = firsts.get(c.key) ?? null
    const t: Tries = { tryFirst, ...practiceFrom(oneEach(tryable(course, c), taken)) }
    for (const id of tryGames(t)) taken.add(id)
    tries.set(c.key, t)
  }
  const splits = new Map<ChapterKey, Split>()
  for (const [key, t] of Array.from(tries)) {
    const fresh = t.rest.filter(x => !taken.has(x.gameId)).slice(0, t.seeCount)
    const again = new Set([...Array.from(taken), ...fresh.map(x => x.gameId)])
    const all = course.chapters.find(c => c.key === key)!.instances
    splits.set(key, { tryFirst: t.tryFirst, practice: t.practice, seeIt: [...fresh, ...(course.reportShown ? oneEach(all, again) : [])].slice(0, Math.max(t.seeCount, SEE_IT_BOARDS)) })
  }
  return { splits, tryGames: taken }
}

export const SEE_IT_LEAST = 3

function checkedSplits(course: Course): { splits: Map<ChapterKey, Split>; tryGames: Set<string> } {
  const taken = new Set<string>()
  const open = course.chapters.filter(c => c.open)
  const firsts = new Map(open.map(c => {
    const first = oneEach(tryable(course, c), taken)[0] ?? null
    if (first) taken.add(first.gameId)
    return [c.key, first] as const
  }))
  const parts = open.map(c => {
    const fresh = oneEach(tryable(course, c), taken)
    const free = new Set(tryable(course, c).map(x => x.gameId))
    const shown = oneEach(c.instances, new Set([...Array.from(taken), ...Array.from(free)]))
    const give = Math.min(Math.floor(fresh.length / 2), Math.max(0, SEE_IT_LEAST - shown.length))
    const practice = fresh.slice(give)
    for (const x of practice) taken.add(x.gameId)
    return { key: c.key, give: fresh.slice(0, give), practice, instances: c.instances }
  })
  const splits = new Map<ChapterKey, Split>()
  for (const { key, give, practice, instances } of parts) {
    const own = give.filter(x => !taken.has(x.gameId))
    const again = oneEach(instances, new Set([...Array.from(taken), ...own.map(x => x.gameId)]))
    splits.set(key, { tryFirst: firsts.get(key) ?? null, practice, seeIt: [...own, ...again].slice(0, SEE_IT_BOARDS) })
  }
  return { splits, tryGames: taken }
}

export function chapterSteps(
  course: Course,
  key: ChapterKey,
  games: readonly CourseGame[],
  analysedIds: ReadonlySet<string>,
  now: number,
  finishedAt: string | null,
  seal: SealTry,
  finish?: FinishShown
): ChapterSteps | null {
  const chapter = course.chapters.find(c => c.key === key)
  if (!chapter) return null
  const { tryFirst, seeIt, practice } = courseSplits(course).splits.get(key) ?? splitInstances(tryable(course, chapter))
  const played = sortGames(games.filter(g => g.user_color && analysedIds.has(g.id)))
  return {
    key,
    n: chapter.n,
    slug: chapter.slug,
    title: chapter.title,
    habit: HABITS[key],
    rule: chapter.rule,
    total: chapter.instances.length,
    games: chapter.games,
    seeIt: seeIt.flatMap(x => pathBoard(x, seen(x)) ?? []),
    tryFirst: tryFirst ? tried(tryFirst, seal) : null,
    practice: finish ? [] : practice.map(x => tried(x, seal)),
    timeline: timeline(played, chapter),
    proof: proof(played, chapter, now, finish?.phase === 'learned' ? finish.at : finishedAt),
    ...(finish ? { finish } : {}),
  }
}

export function timeline(played: readonly CourseGame[], chapter: ChapterSummary): Array<0 | 1 | 2> {
  const hit = new Set(chapter.instances.map(x => x.gameId))
  return played.map(g => (hit.has(g.id) ? (g.result === 'loss' ? 2 : 1) : 0))
}

function analysedAfter(g: CourseGame, at: number): boolean {
  const t = g.analysed_at ? Date.parse(g.analysed_at) : NaN
  return Number.isFinite(t) && t > at
}

export function proof(
  played: readonly CourseGame[],
  chapter: ChapterSummary,
  now: number,
  finishedAt: string | null = null
): ProofShown {
  const unavailable = { status: 'unavailable', message: needsGames(null) }
  const dated = played.filter(g => g.played_at && Number.isFinite(Date.parse(g.played_at)))
  const counts = new Map<string, number>()
  for (const x of chapter.instances) counts.set(x.gameId, (counts.get(x.gameId) ?? 0) + 1)
  const finished = finishedAt !== null && Number.isFinite(Date.parse(finishedAt)) ? Date.parse(finishedAt) : null
  const known = finished === null ? dated : dated.filter(g => !(Date.parse(g.played_at!) < finished && analysedAfter(g, finished)))
  const trigger = finished === null ? known[known.length - 1] : known.filter(g => Date.parse(g.played_at!) < finished).pop()
  if (!trigger) return { status: 'unavailable', message: needsGames(0) }
  const practiceFinishedAt = finished === null ? Math.max(now, Date.parse(trigger.played_at!)) : finished
  try {
    const result = proveIt({
      habit: HABIT[chapter.key],
      games: known.map(g => ({ id: g.id, played_at: g.played_at!, occurrences: counts.get(g.id) ?? 0 })),
      triggerGameId: trigger.id,
      practiceFinishedAt: new Date(practiceFinishedAt).toISOString(),
    })
    const first = result.status === 'before' ? result.checks[0] : null
    return { status: result.status, message: result.message, ...(first ? { test: { games: first.games, allowed: first.allowed, before: Math.round(first.expected) } } : {}) }
  } catch {
    return unavailable
  }
}
