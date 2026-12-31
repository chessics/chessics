import type { BlunderReport, PlayedBoard, Slice } from './blunder-report'
import { Chess } from 'chess.js'
import { firstSentence } from '@/lib/first-sentence'
import { openingFamily } from '@/lib/games/player-lookup'
import type { GameResult } from '@/lib/diagnosis/finding'
import { uniqueStripGames, type StripGame } from './game-strip'

const ONE = 'Each game is counted once.'

const made = (id: string, label: string, keys: string[], rule: string): Slice => ({ id, label, n: keys.length, keys, rule: `${rule} ${ONE}`, note: null, link: null })

export function keyByGame(report: BlunderReport): Map<string, string> {
  return new Map(report.all.keys.flatMap((k) => (report.sources[k] ? [[report.sources[k]!.gameId, k] as const] : [])))
}

export function headlineKeys(report: BlunderReport): Map<string, string> {
  const own = new Set(report.headline.gameIds)
  return new Map(report.open.keys.flatMap((k) => (own.has(gameOfKey(k)) ? [[gameOfKey(k), k] as const] : [])))
}

export const gameOfKey = (key: string) => key.slice(0, key.lastIndexOf(':'))
export const plyOfKey = (key: string) => Number(key.slice(key.lastIndexOf(':') + 1))
export const reviewAt = (key: string) => `/games/${gameOfKey(key)}/review?chain=${plyOfKey(key)}`

export function rowsOf(report: BlunderReport): Slice[] {
  return report.how.length > 0 ? report.how : [report.open]
}

export const ROOM = { lead: 8, rest: 12 } as const
export function cellsOf(keys: readonly string[], room: number): { shown: string[]; more: number } {
  if (keys.length <= room) return { shown: [...keys], more: 0 }
  return { shown: keys.slice(0, room - 1), more: keys.length - (room - 1) }
}

export interface MoveColumn {
  move: number
  slice: Slice
}

export function moveColumns(report: BlunderReport, held: ReadonlySet<string>): { columns: MoveColumn[]; span: number; ticks: { move: number; column: number }[] } {
  const rows = Object.values(report.sources).filter((s) => held.has(s.gameId)).map((s) => ({ k: s.key, game: s.gameId, move: s.moveNumber }))
  if (rows.length === 0) return { columns: [], span: 1, ticks: [] }
  const last = Math.max(20, ...rows.map((r) => r.move))
  const span = last <= 30 ? 1 : last <= 60 ? 2 : 5
  const columns = Array.from({ length: Math.ceil(last / span) }, (_, i): MoveColumn => {
    const move = i * span + 1
    const inside = rows.filter((r) => Math.floor((r.move - 1) / span) === i)
    const keys = inside.filter((r, at) => inside.findIndex((x) => x.game === r.game) === at).map((r) => r.k)
    const label = span === 1 ? `Move ${move}` : `Moves ${move} to ${move + span - 1}`
    return { move, slice: made(`move:${move}`, label, keys, span === 1 ? `Counted when your move ${move} was a blunder.` : `Counted when one of your moves ${move} to ${move + span - 1} was a blunder.`) }
  })
  const every = last > 60 ? 20 : 10
  const ticks = [1, ...Array.from({ length: Math.floor(last / every) }, (_, i) => (i + 1) * every)].map((move) => ({ move, column: Math.floor((move - 1) / span) + 1 }))
  return { columns, span, ticks }
}

export function movedPiece(san: string): PieceName {
  const letter = san.startsWith('O') ? 'K' : /^[NBRQK]/.exec(san)?.[0]
  return letter ? ({ N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' } as const)[letter as 'N'] : 'pawn'
}
export type PieceName = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'

const OPENING_GAMES = 3
const OPENINGS = 4
export interface OpeningRow {
  slice: Slice
  name: string
  side: 'White' | 'Black'
  games: { id: string; result: GameResult | null; key: string | null }[]
}

export function openingRows(report: BlunderReport, games: readonly (StripGame & { opening?: string | null; color?: 'white' | 'black' | null })[]): OpeningRow[] {
  const keys = keyByGame(report)
  const groups = new Map<string, OpeningRow['games']>()
  for (const g of uniqueStripGames(games) as typeof games) {
    const family = openingFamily(g.opening ?? null)?.replace(/'/g, '’')
    if (!family || !g.color) continue
    const id = `${family}|${g.color}`
    const key = keys.get(g.id) ?? null
    groups.set(id, [...(groups.get(id) ?? []), { id: g.id, result: g.result, key: key && report.boards[key] ? key : null }])
  }
  const share = (r: OpeningRow) => r.slice.n / r.games.length
  const rows = Array.from(groups, ([id, list]): OpeningRow => {
    const [name, color] = id.split('|') as [string, string]
    const side = color === 'white' ? 'White' : 'Black'
    const own = list.flatMap((g) => g.key ?? [])
    return { name, side, games: [...list].sort((a, b) => Number(!a.key) - Number(!b.key) || Number(a.result !== 'win') - Number(b.result !== 'win')), slice: made(`opening:${id}`, `${name} as ${side}`, own, `Counted when your sudden blunder came in a ${name} game as ${side}.`) }
  })
    .filter((x) => x.games.length >= OPENING_GAMES)
    .sort((a, b) => b.games.length - a.games.length || a.slice.label.localeCompare(b.slice.label))
    .slice(0, OPENINGS)
    .sort((a, b) => share(b) - share(a) || b.slice.n - a.slice.n)
  return rows.length > 1 && rows.some((x) => share(x) !== share(rows[0]!)) ? rows : []
}

export interface LostPiece {
  piece: 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen'
  color: 'white' | 'black'
  square: string
}
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' } as const

export function lostPiece(board: PlayedBoard): LostPiece | null {
  const square = board.lost ?? board.reply?.to
  if (!board.after || !square) return null
  const rank = board.after.split(' ')[0]!.split('/')[8 - Number(square[1])]!.replace(/\d/g, (n) => '.'.repeat(Number(n)))
  const at = rank[square.charCodeAt(0) - 97]!
  const piece = NAME[at.toLowerCase() as keyof typeof NAME]
  return piece ? { piece, color: at === at.toUpperCase() ? 'white' : 'black', square } : null
}

export const CROP = 5

export type Shows = 'lost' | 'theirs' | 'yours'
export interface Look { shows: Shows; crop: [number, number] | null }

export function lookOf(board: PlayedBoard, hanging: boolean): Look {
  const reply = drawnReply(board)
  const lost = hanging || board.lost ? lostPiece(board)?.square : null
  if (lost) return { shows: 'lost', crop: windowOn(lost, reply?.from ?? board.to, board.orientation) }
  if (matedKing(board)) return { shows: 'theirs', crop: null }
  return { shows: 'yours', crop: windowOn(board.to, board.from, board.orientation) }
}

export function matedKing(board: PlayedBoard): string | null {
  if (!board.after || !namedMate(board) || !drawnReply(board)) return null
  const king = board.orientation === 'white' ? 'K' : 'k'
  const rows = board.after.split(' ')[0]!.split('/').map((x) => x.replace(/\d/g, (n) => '.'.repeat(Number(n))))
  const row = rows.findIndex((x) => x.includes(king))
  return row < 0 ? null : `${'abcdefgh'[rows[row]!.indexOf(king)]}${8 - row}`
}

export function markedSquare(board: PlayedBoard, hanging: boolean): string | null {
  return (hanging || board.lost ? lostPiece(board)?.square : null) ?? matedKing(board)
}

export function windowOn(main: string, other: string, side: 'white' | 'black'): [number, number] {
  const a = seen(main, side)
  const b = seen(other, side)
  const corner = (i: 0 | 1) => {
    const reach = Math.max(1 - CROP, Math.min(CROP - 1, b[i] - a[i]))
    const mid = a[i] + reach / 2 - (CROP - 1) / 2
    return Math.max(0, Math.min(8 - CROP, reach > 0 ? Math.floor(mid) : Math.ceil(mid)))
  }
  return [corner(0), corner(1)]
}

export function seen(square: string, side: 'white' | 'black'): [number, number] {
  const file = square.charCodeAt(0) - 97
  const row = 8 - Number(square[1])
  return side === 'white' ? [file, row] : [7 - file, 7 - row]
}

export function captionOf(board: PlayedBoard): { move: string; answer: string } {
  const words = board.caption ?? board.label
  const move = firstSentence(words)
  return { move, answer: words.slice(move.length).trim() }
}

const namedMate = (board: PlayedBoard) => /could play ([^,\s]+),/.exec(captionOf(board).answer)?.[1] ?? null

export function drawnReply(board: PlayedBoard): { from: string; to: string } | null {
  if (board.answer) return board.answer
  const mate = namedMate(board)
  if (!mate || mate === board.reply?.san.replace(/[+#!?]+$/, '')) return board.reply
  try {
    const move = board.after ? new Chess(board.after).move(mate) : null
    return move && { from: move.from, to: move.to }
  } catch {
    return null
  }
}

export function inRowOrder(keys: readonly string[], report: BlunderReport): string[] {
  const rows = [...rowsOf(report), ...report.others].filter((s) => s.id !== report.all.id)
  const rank = (k: string) => { const i = rows.findIndex((s) => s.keys.includes(k)); return i < 0 ? rows.length : i }
  return [...keys].sort((a, b) => rank(a) - rank(b))
}

export { headlineDoor } from './timeline'

export function clinging(after: string): [string, string] {
  const mark = /^[.,]/.exec(after)?.[0] ?? ''
  return [mark, after.slice(mark.length)]
}

export interface Ended { won: number; games: { id: string; result: GameResult; key: string | null }[] }

const ORDER: GameResult[] = ['win', 'draw', 'loss']
const ENOUGH = 3

export function endings(report: BlunderReport, games: readonly StripGame[]): { made: Ended; clean: Ended } | null {
  if (report.headline.kind === 'winning' || report.headline.kind === 'one') return null
  const keys = headlineKeys(report)
  const all = uniqueStripGames(games)
  if (all.some((g) => !g.result)) return null
  const side = (blundered: boolean): Ended => {
    const list = all.filter((g) => keys.has(g.id) === blundered).map((g) => ({ id: g.id, result: g.result!, key: keys.get(g.id) ?? null }))
    return { won: list.filter((g) => g.result === 'win').length, games: list.sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result)) }
  }
  const [made, clean] = [side(true), side(false)]
  return made.games.length >= ENOUGH && clean.games.length >= ENOUGH ? { made, clean } : null
}

export function gathered<T>(list: readonly T[], front: (item: T) => boolean): number[] {
  const n = list.filter(front).length
  let [a, b] = [0, n]
  return list.map((x) => (front(x) ? a++ : b++))
}

export function wonClean(ended: Ended): { slice: Slice; games: string[] } {
  const games = ended.games.flatMap((g) => (g.result === 'win' ? [g.id] : []))
  return { slice: { ...made('won-clean', 'Other games you won', [], 'Counted when you won a game the headline does not count.'), n: games.length }, games }
}

export function wonAnyway(ended: Ended): Slice {
  return made('won', 'Games you won anyway', ended.games.flatMap((g) => (g.result === 'win' && g.key ? [g.key] : [])), 'Counted when you won one of the headline’s games.')
}
