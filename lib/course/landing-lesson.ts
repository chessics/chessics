import { Chess, type Square } from 'chess.js'
import type { Color } from '../supabase/types'
import { collectInstances, type Course, type CourseGame, type CourseInstance, type CourseMove } from './course'
import { coachStart, captureTask, type CoachStart } from './landing-coach'
import type { CaptureTask } from './landing-grade'
import { landingCheck, play, type Landing, type LandingCheck, type LineMove } from './landing-square'
import { losablePieces } from './board-habits'
import { courseSplits, moveNumber, tryable, type SealTry, type TryPosition } from './steps'

export const FADING = 3

export interface LessonPick {
  opener: CourseInstance
  fading: CourseInstance[]
  fresh: CourseInstance
}

export const MIN_SAFE_SQUARES = 2

export function usable(x: CourseInstance): boolean {
  const game = landingCheck(x.fenBefore, x.san)
  if (!game || game.landing !== 'loose' || !game.capture) return false
  let safe = 0
  return destinations(x.fenBefore, x.from).some(to => isSafe(x.fenBefore, x.from, to) && ++safe >= MIN_SAFE_SQUARES)
}

function safeSquares(fen: string, from: string): string[] {
  return destinations(fen, from).filter(to => isSafe(fen, from, to))
}

function isSafe(fen: string, from: string, to: string): boolean {
  const c = landingCheck(fen, { from, to })
  return c !== null && (c.landing === 'safe' || c.landing === 'even') && !c.elsewhere && !c.mate
}

function destinations(fen: string, from: string): string[] {
  try {
    return Array.from(new Set(new Chess(fen).moves({ square: from as Square, verbose: true }).map(m => m.to)))
  } catch {
    return []
  }
}

export function calm(x: CourseInstance): boolean {
  const fields = x.fenBefore.split(' ')
  fields[1] = fields[1] === 'w' ? 'b' : 'w'
  fields[3] = '-'
  try {
    return losablePieces(fields.join(' ')).size === 0
  } catch {
    return false
  }
}

function eachRanked(xs: readonly CourseInstance[], elsewhere: ReadonlySet<string>, take: (x: CourseInstance) => boolean): void {
  const at = (x: CourseInstance) => (x.playedAt ? Date.parse(x.playedAt) : Number.NEGATIVE_INFINITY)
  const order = xs
    .filter(x => x.key === 'moved')
    .sort((a, b) => Number(b.result === 'loss') - Number(a.result === 'loss') || at(b) - at(a) || a.gameId.localeCompare(b.gameId) || a.ply - b.ply)
  for (const shown of [false, true]) {
    const uneasy: CourseInstance[] = []
    for (const x of order) {
      if (elsewhere.has(x.gameId) !== shown) continue
      if (!calm(x)) uneasy.push(x)
      else if (usable(x) && take(x)) return
    }
    for (const x of uneasy) if (usable(x) && take(x)) return
  }
}

export function pickLesson(instances: readonly CourseInstance[], opener?: { gameId: string; ply: number }, elsewhere: ReadonlySet<string> = new Set()): LessonPick | null {
  const pinned = opener && instances.find(x => x.key === 'moved' && x.gameId === opener.gameId && x.ply === opener.ply && usable(x))
  const picked: CourseInstance[] = pinned ? [pinned] : []
  eachRanked(instances, elsewhere, x => {
    if (!picked.some(p => p.gameId === x.gameId)) picked.push(x)
    return picked.length === FADING + 2
  })
  if (picked.length < FADING + 2) return null
  return { opener: picked[0], fading: picked.slice(1, FADING + 1), fresh: picked[FADING + 1] }
}

export function courseLesson(course: Course, opener?: { gameId: string; ply: number }): LessonPick | null {
  const moved = course.chapters.find(c => c.key === 'moved')
  if (!moved) return null
  const split = courseSplits(course).splits.get('moved')
  return pickLesson(tryable(course, moved), opener, new Set(split ? [...split.seeIt, ...split.practice].map(x => x.gameId) : []))
}

export const lessonGames = (pick: LessonPick | null) => (pick ? [pick.opener, ...pick.fading, pick.fresh].map(x => x.gameId) : [])

export function lessonFrom(games: readonly CourseGame[], moves: readonly CourseMove[], opener?: { gameId: string; ply: number }): LessonPick | null {
  return pickLesson(collectInstances(games.filter(g => g.user_color), moves), opener)
}

export function tryOf(x: CourseInstance, seal: SealTry): TryPosition {
  return {
    ref: seal({ gameId: x.gameId, ply: x.ply }),
    fen: x.fenBefore,
    color: x.color,
    lastMove: x.lastMove ? { fen: x.lastMove.fen, from: x.lastMove.from, to: x.lastMove.to, san: x.lastMove.san } : null,
    moveNumber: moveNumber(x.ply),
  }
}

export interface LandingLessonProps {
  opener: TryPosition
  fading: TryPosition[]
  fresh: TryPosition
  coach: CoachStart
}

export const LESSON_KEYS = ['opener', 'fading', 'fresh', 'coach'] as const satisfies readonly (keyof LandingLessonProps)[]

export function lessonProps(pick: LessonPick, seal: SealTry): LandingLessonProps {
  return { opener: tryOf(pick.opener, seal), fading: pick.fading.map(x => tryOf(x, seal)), fresh: tryOf(pick.fresh, seal), coach: coachStart() }
}

export interface LandingView {
  from: string
  to: string
  san: string
  piece: string
  fen: string
  landing: Landing
  sentence: string
  capture: LineMove | null
  recapture: LineMove | null
  line: LineMove[]
  who: string
  wins: string
  takers: string[]
  elsewhere: { square: string; piece: string; capture: LineMove; sentence: string } | null
  mate: string | null
}

export interface LandingAnswer {
  yours: LandingView | null
  game: LandingView & { moveNumber: string; side: Color }
  reply: LineMove | null
  chair: CaptureTask
  safe: string[]
}

export const LANDING_ANSWER_KEYS = ['yours', 'game', 'reply', 'chair', 'safe'] as const satisfies readonly (keyof LandingAnswer)[]

function view(c: LandingCheck): LandingView {
  return {
    from: c.move.from,
    to: c.move.to,
    san: c.move.san,
    piece: c.move.piece,
    fen: c.move.fen,
    landing: c.landing,
    sentence: c.sentence,
    capture: c.capture,
    recapture: c.recapture,
    line: c.line,
    who: c.who,
    wins: c.wins,
    takers: c.takers,
    elsewhere: c.elsewhere ? { square: c.elsewhere.square, piece: c.elsewhere.piece, capture: c.elsewhere.capture, sentence: c.elsewhere.sentence } : null,
    mate: c.mate,
  }
}

export type LandingFailure = 'not_a_lesson_position' | 'illegal_move'

export function landingAnswer(
  row: CourseMove,
  previous: CourseMove | undefined,
  next: CourseMove | undefined,
  color: Color,
  move: string | null
): LandingAnswer | LandingFailure {
  const game = { id: row.game_id, user_color: color, result: null, played_at: null } as unknown as CourseGame
  const instance = collectInstances([game], previous ? [previous, row] : [row]).find(x => x.ply === row.ply_number && x.key === 'moved')
  if (!instance || !usable(instance)) return 'not_a_lesson_position'
  let yours: LandingView | null = null
  if (move !== null) {
    const c = landingCheck(row.fen_before, { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    if (!c) return 'illegal_move'
    yours = view(c)
  }
  const played = landingCheck(row.fen_before, row.san)!
  const after = next && next.fen_before === played.move.fen ? play(next.fen_before, next.san) : null
  const reply = after && after.to === played.move.to && after.captured ? { from: after.from, to: after.to, san: after.san, fen: after.after } : null
  return {
    yours,
    game: { ...view(played), moveNumber: moveNumber(row.ply_number), side: color },
    reply,
    chair: captureTask(played),
    safe: safeSquares(row.fen_before, instance.from).slice(0, 3),
  }
}
