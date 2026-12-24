import type { FinalBoard } from '@/lib/analyze/wall'

export const TINY_UNDER = 40

const WOOD = ['#b98a58', '#a4764a']
const LIGHT = '#fff8e6'
const DARK = '#17120d'

export function paintTinyBoard(canvas: HTMLCanvasElement, { board }: FinalBoard, flip: boolean, px: number) {
  const sq = Math.max(2, Math.round(px / 8))
  canvas.width = canvas.height = sq * 8
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const inset = Math.max(1, Math.floor(sq * 0.2))
  board.split('/').forEach((rank, row) => {
    const squares = rank.replace(/\d/g, (n) => '.'.repeat(Number(n)))
    for (let file = 0; file < 8; file++) {
      const x = (flip ? 7 - file : file) * sq
      const y = (flip ? 7 - row : row) * sq
      ctx.fillStyle = WOOD[(file + row) % 2]
      ctx.fillRect(x, y, sq, sq)
      const piece = squares[file]
      if (!piece || piece === '.') continue
      ctx.fillStyle = piece === piece.toUpperCase() ? LIGHT : DARK
      ctx.fillRect(x + inset, y + inset, sq - inset * 2 || 1, sq - inset * 2 || 1)
    }
  })
}
