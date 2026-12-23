import 'chessground/assets/chessground.cburnett.css'

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const

export type PieceLetter = keyof typeof ROLE

export default function PieceMark({ piece, color }: { piece: PieceLetter; color: 'white' | 'black' }) {
  return <span className="cg-wrap piece-mark" aria-hidden dangerouslySetInnerHTML={{ __html: `<piece class="${ROLE[piece]} ${color}"></piece>` }} />
}

export function pieceOn(fen: string, square: string): { piece: PieceLetter; color: 'white' | 'black' } | null {
  const row = fen.split(' ')[0].split('/')[8 - Number(square[1])]
  if (!row) return null
  let file = square.charCodeAt(0) - 97
  for (const ch of row) {
    const gap = Number(ch)
    if (gap) {
      if (file < gap) return null
      file -= gap
    } else if (file-- === 0) {
      return { piece: ch.toLowerCase() as PieceLetter, color: ch === ch.toLowerCase() ? 'black' : 'white' }
    }
  }
  return null
}
