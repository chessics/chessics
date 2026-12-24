import { Chess } from 'chess.js'
import { STABLE_CP, toUserEval } from '../chains/stands-alone'
import type { Color, Game, Move } from '../supabase/types'
import { isFiniteCp } from '../eval-cp'
import { suddenBlunderInstances } from '../diagnosis/out-of-nowhere'
import { boardHabit } from './board-habits'
import { mateThreat } from './mate-threat'
import { takenRightly } from './proven'
import { collectSaves } from './saves'

export type ChapterKey = 'moved' | 'lastmove' | 'mate'

export type CourseGame = Pick<Game, 'id' | 'user_color' | 'result' | 'played_at'> & {
  opponent_username?: string | null
  analysed_at?: string | null
}
export type CourseMove = Pick<Move, 'game_id' | 'ply_number' | 'san' | 'fen_before' | 'fen_after' | 'eval_before' | 'eval_after'> & {
  classification?: string | null
}

export interface ChapterText {
  key: ChapterKey
  slug: string
  title: string
  short: string
  rule: string
  action: string
}

export const CHAPTERS: readonly ChapterText[] = [
  {
    key: 'moved',
    slug: 'a-piece-you-just-moved',
    title: 'A piece you just moved',
    short: 'You put a piece on a square where they could take it.',
    rule: 'Before you let go of a piece, look at its new square. Can they take it for free?',
    action: 'leave a piece you just moved where it can be taken',
  },
  {
    key: 'lastmove',
    slug: 'what-their-last-move-attacks',
    title: 'What their last move attacks',
    short: 'Their move put a piece of yours in danger, and you left it where they could take it.',
    rule: "After every move they make, ask: what can they take now that they couldn't before?",
    action: 'leave a piece their last move put in danger where they can take it',
  },
  {
    key: 'mate',
    slug: 'mate-threats',
    title: 'Mate threats',
    short: 'Your move let them mate you, or force mate with a check.',
    rule: 'Before you move, look at every check they could give next.',
    action: 'allow a mate in one, or a check that forces mate',
  },
]

export const chapterBySlug = (slug: string) => CHAPTERS.find(c => c.slug === slug) ?? null

export interface CourseInstance {
  key: ChapterKey
  gameId: string
  ply: number
  san: string
  from: string
  to: string
  fenBefore: string
  fenAfter: string
  color: Color
  result: Game['result']
  playedAt: string | null
  opponent: string | null
  lastMove: { fen: string; from: string; to: string; san: string } | null
  reply: string | null
}

export interface ChapterSummary extends ChapterText {
  n: number
  instances: CourseInstance[]
  games: number
  lossGames: number
  open: boolean
}

export interface Course {
  games: number
  losses: number
  chapters: ChapterSummary[]
  current: ChapterKey | null
  reportShown?: ReadonlyMap<string, number> | null
  saves?: CourseInstance[]
}

interface Played {
  move: ReturnType<Chess['move']>
}

function replay(fen: string, san: string): Played | null {
  try {
    return { move: new Chess(fen).move(san, { strict: true }) }
  } catch {
    return null
  }
}

export const WINNING_CP = 300

export function chapterOf(row: CourseMove, previous: CourseMove | undefined, color: Color): ChapterKey | null {
  if (!costlyMove(row, color)) return null
  if (mateThreat(row.fen_after)) return 'mate'
  const habit = boardHabit(row, previous)
  if (habit === 'a piece you just moved') return 'moved'
  if (habit === 'what their last move attacks') return 'lastmove'
  return null
}

export function costlyMove(row: CourseMove, color: Color): boolean {
  if (!isFiniteCp(row.eval_before) || !isFiniteCp(row.eval_after)) return false
  const before = toUserEval(row.eval_before, color)
  const after = toUserEval(row.eval_after, color)
  if (before < STABLE_CP || before - after <= 200 || after >= WINNING_CP) return false
  const played = replay(row.fen_before, row.san)
  return !!played && played.move.after === row.fen_after
}

export function provenChapter(row: CourseMove, previous: CourseMove | undefined, next: CourseMove | undefined, color: Color): ChapterKey | null {
  const key = chapterOf(row, previous, color)
  return key && (key === 'mate' || takenRightly(key, row, previous, next, color)) ? key : null
}

function rowsByGame(moves: readonly CourseMove[]): Map<string, Map<number, CourseMove>> {
  const byGame = new Map<string, Map<number, CourseMove>>()
  for (const m of moves) {
    let rows = byGame.get(m.game_id)
    if (!rows) byGame.set(m.game_id, (rows = new Map()))
    rows.set(m.ply_number, m)
  }
  return byGame
}

export function collectInstances(games: readonly CourseGame[], moves: readonly CourseMove[]): CourseInstance[] {
  const byGame = rowsByGame(moves)
  const out: CourseInstance[] = []
  const seen = new Set<string>()
  for (const game of sortGames(games)) {
    const rows = byGame.get(game.id)
    if (!rows || !game.user_color || seen.has(game.id)) continue
    seen.add(game.id)
    const parity = game.user_color === 'white' ? 1 : 0
    for (const row of Array.from(rows.values()).sort((a, b) => a.ply_number - b.ply_number)) {
      if (row.ply_number % 2 !== parity) continue
      const previous = rows.get(row.ply_number - 1)
      const key = provenChapter(row, previous, rows.get(row.ply_number + 1), game.user_color)
      if (!key) continue
      const played = replay(row.fen_before, row.san)!.move
      const prev = previous && previous.fen_after === row.fen_before ? replay(previous.fen_before, previous.san) : null
      out.push({
        key,
        gameId: game.id,
        ply: row.ply_number,
        san: row.san,
        from: played.from,
        to: played.to,
        fenBefore: row.fen_before,
        fenAfter: row.fen_after,
        color: game.user_color,
        result: game.result,
        playedAt: game.played_at,
        opponent: game.opponent_username ?? null,
        lastMove: prev ? { fen: previous!.fen_before, from: prev.move.from, to: prev.move.to, san: prev.move.san } : null,
        reply: key === 'mate' ? mateThreat(row.fen_after) : null,
      })
    }
  }
  return out
}

export function sortGames<T extends Pick<Game, 'id' | 'played_at'>>(games: readonly T[]): T[] {
  const at = (g: T) => (g.played_at ? Date.parse(g.played_at) : Number.POSITIVE_INFINITY)
  return [...games].sort((a, b) => at(a) - at(b) || a.id.localeCompare(b.id))
}

export function firstSuddenPlies(games: readonly CourseGame[], moves: readonly CourseMove[]): Map<string, number> {
  const colour = new Map(games.map(g => [g.id, g.user_color]))
  const blunders = moves.flatMap(m => {
    const c = colour.get(m.game_id)
    if (!c) return []
    const lost = isFiniteCp(m.eval_before) && isFiniteCp(m.eval_after) && toUserEval(m.eval_before, c) - toUserEval(m.eval_after, c) > 200
    if (m.classification !== 'blunder' && !lost) return []
    return [{ gameId: m.game_id, ply: m.ply_number, san: m.san, fenBefore: m.fen_before, evalBefore: m.eval_before, evalAfter: m.eval_after }]
  })
  const sudden = suddenBlunderInstances(
    games.flatMap(g => (g.user_color ? [{ id: g.id, played_at: g.played_at, opponent_username: null, result: g.result, user_color: g.user_color }] : [])),
    blunders
  )
  return new Map(sudden.map(i => [i.gameId, i.rootPly]))
}

export interface CourseOptions {
  withholdReportBoards?: boolean
  withSaves?: boolean
}

export function buildCourse(games: readonly CourseGame[], moves: readonly CourseMove[], options: CourseOptions = {}): Course {
  const counted = uniqueGames(games).filter(g => g.user_color)
  const analysed = new Set(moves.map(m => m.game_id))
  const played = counted.filter(g => analysed.has(g.id))
  const instances = collectInstances(played, moves)
  const chapters = CHAPTERS.map((text, i): ChapterSummary => {
    const own = instances.filter(x => x.key === text.key)
    const inLoss = own.filter(x => x.result === 'loss')
    const lossGames = new Set(inLoss.map(x => x.gameId)).size
    return {
      ...text,
      n: i + 1,
      instances: own,
      games: new Set(own.map(x => x.gameId)).size,
      lossGames,
      open: inLoss.length >= 4 && lossGames >= 3,
    }
  })
  const reportShown = options.withholdReportBoards ? firstSuddenPlies(played, moves) : undefined
  return {
    games: played.length,
    losses: played.filter(g => g.result === 'loss').length,
    chapters,
    current: chapters.find(c => c.open)?.key ?? null,
    ...(reportShown ? { reportShown } : {}),
    ...(options.withSaves ? { saves: collectSaves(sortGames(played), rowsByGame(moves), instances, reportShown) } : {}),
  }
}

function uniqueGames<T extends { id: string }>(games: readonly T[]): T[] {
  const seen = new Set<string>()
  return games.filter(g => (seen.has(g.id) ? false : (seen.add(g.id), true)))
}
