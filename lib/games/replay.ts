export interface GameReplay {
  ending: string | null
  sans: string[]
  squares: [string, string][]
  boards: string[]
}

export const MAX_REPLAYS = 24

export function moveLabel(san: string, ply: number): string {
  return `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '…'} ${san}`
}

export function boardAt(replay: GameReplay, ply: number): { board: string; last: [string, string] | null } | null {
  const board = replay.boards[ply]
  return board === undefined ? null : { board, last: replay.squares[ply - 1] ?? null }
}
