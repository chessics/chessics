export function blunderLater(blunderIndex: number): string {
  const moves = blunderIndex / 2
  return moves === 1 ? 'Blunder next move' : `Blunder ${moves} moves later`
}
