import { Chess, type Square } from 'chess.js'
import data from './boards.json'

export const QUESTIONS = ['Who can take it there?', 'What do I get back?', 'What was it protecting?'] as const

export interface Shown {
  line: string[]
  asks: number
  says: string
}
export interface Board extends Shown {
  before: string
  move: string
  fen: string
  hangs: string | null
  presses?: Record<string, Shown>
}
export const BOARDS = data.boards as Board[]
export const EXAMPLE = data.example

export interface Sight { on: string; takers: string[]; guards: string[]; white: boolean }
export function sight(fen: string, take: string): Sight {
  const [from, on] = ends(take)
  const game = new Chess(fen)
  const reach = () => Array.from(new Set(game.moves({ verbose: true }).filter(m => m.to === on).map(m => m.from as string)))
  const takers = reach(), white = game.turn() === 'w'
  game.move({ from, to: on })
  return { on, takers, guards: reach(), white }
}
export function taken(fen: string, line: string[]): string[] {
  const game = new Chess(fen)
  return line.map(m => { const [from, to] = ends(m); return game.move({ from, to }).captured! })
}
export const FOUND = BOARDS.flatMap(b => b.hangs ? [{ type: new Chess(b.fen).get(b.hangs as Square)!.type, white: true }] : [])
export const yours = (fen: string) => new Chess(fen).board().flat().filter(p => p?.color === 'w').map(p => ({ square: p!.square as string, type: p!.type as string }))

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const nameOn = (fen: string, square: string) => NAMES[new Chess(fen).get(square as Square)!.type]!

export function judge(board: Board, answer: string | null): Shown & { right: boolean; verdict: [string, string]; plays: boolean } {
  const { hangs, fen, line, asks, says } = board
  const right = answer === hangs
  const verdict: [string, string] = [right ? 'Right,' : 'No,', `${hangs ? `the ${nameOn(fen, hangs)}` : 'nothing'} hangs.`]
  const shown: Shown = hangs || !answer || line[0]!.endsWith(answer) ? { line, asks, says }
    : board.presses?.[answer] ?? { line: [], asks: 1, says: `Nothing can take that ${nameOn(fen, answer)}.` }
  return { ...shown, right, verdict, plays: hangs !== null }
}

export interface Run {
  queue: number[]
  at: number
  missed: number[]
  again: boolean
}
export const START: Run = { queue: BOARDS.map((_, i) => i), at: 0, missed: [], again: false }
export const marked = (run: Run, right: boolean): Run => right ? run : { ...run, missed: [...run.missed, run.queue[run.at]!] }
export function following(run: Run): Run | null {
  if (run.at + 1 < run.queue.length) return { ...run, at: run.at + 1 }
  return run.missed.length ? { queue: run.missed, at: 0, missed: [], again: true } : null
}

export const ends = (move: string): [string, string] => [move.slice(0, 2), move.slice(2, 4)]
export function moved(fen: string, move: string): string {
  const [from, to] = ends(move)
  const rows = fen.split(' ')[0]!.split('/').map(row => row.replace(/\d/g, n => '.'.repeat(Number(n))).split(''))
  const row = (square: string) => rows[8 - Number(square[1])]!
  const file = (square: string) => square.charCodeAt(0) - 97
  row(to)[file(to)] = row(from)[file(from)]!
  row(from)[file(from)] = '.'
  return rows.map(r => r.join('').replace(/\.+/g, gap => String(gap.length))).join('/') + ' w - - 0 1'
}
