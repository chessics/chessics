import { Chess, type Move, type Square } from 'chess.js'
import { STABLE_CP, toUserEval } from '../chains/stands-alone'
import { isFiniteCp } from '../eval-cp'
import type { Color } from '../supabase/types'
import { losablePieces, staticExchange, winsBy, wonBy } from './board-habits'
import { LOOSE, lossOn, threatenedBy } from './check'
import type { ChapterKey, CourseGame, CourseInstance, CourseMove } from './course'
import { mateThreat } from './mate-threat'

export const HELD_CP = 50
export const AHEAD_CP = 500
export const FIRST_PLY = 7
export const MIN_MOVES = 8
export const SAVES_WANTED = 8
export const GAMES_LOOKED_AT = 40

const turned = (fen: string) => {
  const f = fen.split(' ')
  f[1] = f[1] === 'w' ? 'b' : 'w'
  f[3] = '-'
  return f.join(' ')
}

export function saveOf(row: CourseMove, previous: CourseMove | undefined, color: Color): ChapterKey | null {
  if (row.ply_number < FIRST_PLY || !previous || previous.fen_after !== row.fen_before) return null
  if (!isFiniteCp(row.eval_before) || !isFiniteCp(row.eval_after)) return null
  const before = toUserEval(row.eval_before, color)
  if (before < STABLE_CP || before > AHEAD_CP || before - toUserEval(row.eval_after, color) > HELD_CP) return null
  let board: Chess
  let played: Move
  let theirs: Move
  try {
    board = new Chess(row.fen_before)
    played = new Chess(row.fen_before).move(row.san)
    theirs = new Chess(previous.fen_before).move(previous.san)
  } catch {
    return null
  }
  if (played.after !== row.fen_after || board.moves().length < MIN_MOVES) return null
  if (theirs.captured && played.to === theirs.to) return null
  const grabs = winsBy(played) >= LOOSE
  const key =
    !board.inCheck() && mateThreat(turned(row.fen_before)) ? 'mate' : !grabs && movedHeld(board, played) ? 'moved' : (!grabs || played.to === theirs.to) && lastMoveHeld(board, previous.fen_before, played) ? 'lastmove' : null
  return key && !mateThreat(played.after) ? key : null
}

const roughly = (m: Move, square: Square) => staticExchange(m.after, square, false) - wonBy(m)

function movedHeld(board: Chess, played: Move): boolean {
  if (played.piece === 'p' || played.piece === 'k') return false
  const its = board.moves({ square: played.from as Square, verbose: true })
  if (its.length < 4 || its.filter(m => roughly(m, m.to as Square) >= LOOSE).length * 2 < its.length) return false
  if (lossOn(played, played.to as Square) >= 1) return false
  try {
    return losablePieces(turned(played.before)).size === 0
  } catch {
    return false
  }
}

function lastMoveHeld(board: Chess, previousFen: string, played: Move): boolean {
  let danger: Square[]
  try {
    danger = Array.from(threatenedBy(played.before, previousFen))
  } catch {
    return false
  }
  if (!danger.length) return false
  const worst = (m: Move, loss: typeof lossOn) => Math.max(...danger.map(sq => loss(m, sq === m.from ? (m.to as Square) : sq)))
  if (worst(played, lossOn) >= 1) return false
  const legal = board.moves({ verbose: true })
  return legal.filter(m => worst(m, roughly) >= LOOSE).length * 2 >= legal.length
}

const placed = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

export function collectSaves(
  games: readonly CourseGame[],
  rowsOf: ReadonlyMap<string, ReadonlyMap<number, CourseMove>>,
  instances: readonly CourseInstance[],
  shown: ReadonlyMap<string, number> | null | undefined
): CourseInstance[] {
  const slips = new Set(instances.map(x => x.gameId))
  const boards = new Set(instances.map(x => placed(x.fenBefore)))
  const count: Record<ChapterKey, number> = { mate: 0, moved: 0, lastmove: 0 }
  const order: readonly ChapterKey[] = ['mate', 'moved', 'lastmove']
  const out: CourseInstance[] = []
  const newest = [...games].reverse().filter(g => g.user_color && !slips.has(g.id)).slice(0, GAMES_LOOKED_AT)
  for (const game of newest) {
    if (order.every(k => count[k] >= SAVES_WANTED)) break
    const rows = rowsOf.get(game.id)
    if (!rows) continue
    const color = game.user_color!
    const found = new Map<ChapterKey, CourseMove>()
    for (const row of Array.from(rows.values())) {
      if (row.ply_number % 2 !== (color === 'white' ? 1 : 0) || row.ply_number <= (shown?.get(game.id) ?? 0)) continue
      if (boards.has(placed(row.fen_before))) continue
      const key = saveOf(row, rows.get(row.ply_number - 1), color)
      if (key && !found.has(key)) found.set(key, row)
      if (key === 'mate') break
    }
    const key = order.filter(k => found.has(k) && count[k] < SAVES_WANTED).sort((a, b) => count[a] - count[b])[0]
    if (!key) continue
    const row = found.get(key)!
    const previous = rows.get(row.ply_number - 1)!
    const move = new Chess(row.fen_before).move(row.san)
    const theirs = new Chess(previous.fen_before).move(previous.san)
    count[key]++
    boards.add(placed(row.fen_before))
    out.push({
      key,
      gameId: game.id,
      ply: row.ply_number,
      san: row.san,
      from: move.from,
      to: move.to,
      fenBefore: row.fen_before,
      fenAfter: row.fen_after,
      color,
      result: game.result,
      playedAt: game.played_at,
      opponent: game.opponent_username ?? null,
      lastMove: { fen: previous.fen_before, from: theirs.from, to: theirs.to, san: theirs.san },
      reply: null,
    })
  }
  return out
}
