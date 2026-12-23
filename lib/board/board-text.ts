const roles = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

export function boardText(fen: string): string {
  const pieces = new Map<string, string[]>()
  fen.trim().split(/\s/, 1)[0].split('/').forEach((row, rank) => {
    let file = 0
    for (const ch of row) {
      if (/[1-8]/.test(ch)) {
        file += Number(ch)
        continue
      }
      const square = 'abcdefgh'[file++] + (8 - rank)
      pieces.set(ch, [...(pieces.get(ch) ?? []), square])
    }
  })

  return ['White', 'Black'].map(side => {
    const groups: string[] = []
    for (const [letter, name] of Object.entries(roles)) {
      const squares = pieces.get(side === 'White' ? letter.toUpperCase() : letter)
      if (!squares) continue
      squares.sort()
      const last = squares.pop()
      groups.push(squares.length ? `${name}s ${squares.join(', ')} and ${last}` : `${name} ${last}`)
    }
    return groups.length ? `${side}: ${groups.join(', ')}.` : ''
  }).filter(Boolean).join(' ')
}
