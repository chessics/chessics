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
