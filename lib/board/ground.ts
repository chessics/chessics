type Ground = typeof import('chessground')

let loaded: Ground | null = null

export function withGround(draw: (ground: Ground) => void): void {
  if (loaded) return draw(loaded)
  import('chessground').then(m => {
    loaded = m
    draw(m)
  })
}
