import type { FinalBoard } from '@/lib/analyze/wall'

const LIGHT = [223, 186, 133]
const DARK = [122, 79, 40]
const CLEAR_SQUARE = 26
const FAINTEST = 0.5

function woods(sq: number): [string, string] {
  const near = 1 - Math.max(FAINTEST, Math.min(1, sq / CLEAR_SQUARE))
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + ((b[i] - v) * near) / 2)).join(' ')})`
  return [mix(LIGHT, DARK), mix(DARK, LIGHT)]
}
const LAST_MOVE = 'rgba(201, 165, 92, 0.55)'

let pieces: Map<string, HTMLImageElement> | null = null
let loading: Promise<void> | null = null

export function loadPieces(): Promise<void> {
  loading ??= import('@/lib/share/pieces').then(async ({ PIECE_IMAGES }) => {
    const read = await Promise.all(
      Object.entries(PIECE_IMAGES).map(async ([name, src]) => {
        const img = new Image()
        img.src = src
        await img.decode()
        return [name, img] as const
      }),
    )
    pieces = new Map(read)
  })
  loading.catch(() => { loading = null })
  return loading
}

const sprites = new Map<string, HTMLCanvasElement>()
function sprite(name: string, size: number): HTMLCanvasElement | null {
  const key = `${name}${size}`
  const known = sprites.get(key)
  if (known) return known
  const img = pieces?.get(name)
  if (!img) return null
  if (sprites.size > 160) sprites.clear()
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d')?.drawImage(img, 0, 0, size, size)
  sprites.set(key, c)
  return c
}

export function paintBoard(canvas: HTMLCanvasElement, b: FinalBoard, flip: boolean, px: number) {
  const sq = Math.max(3, Math.round(px / 8))
  canvas.width = canvas.height = sq * 8
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const [light, dark] = woods(sq)
  ctx.fillStyle = light
  ctx.fillRect(0, 0, sq * 8, sq * 8)
  ctx.fillStyle = dark
  for (let r = 0; r < 8; r++) for (let f = (r + 1) % 2; f < 8; f += 2) ctx.fillRect(f * sq, r * sq, sq, sq)
  const at = (file: number, row: number) => [(flip ? 7 - file : file) * sq, (flip ? 7 - row : row) * sq] as const
  if (b.last) {
    ctx.fillStyle = LAST_MOVE
    for (const s of b.last) {
      const [x, y] = at(s.charCodeAt(0) - 97, 8 - Number(s[1]))
      ctx.fillRect(x, y, sq, sq)
    }
  }
  b.board.split('/').forEach((rank, row) => {
    let file = 0
    for (const ch of rank) {
      if (/\d/.test(ch)) { file += Number(ch); continue }
      const img = sprite(`${ch === ch.toUpperCase() ? 'w' : 'b'}${ch.toLowerCase()}`, sq)
      const [x, y] = at(file, row)
      if (img) ctx.drawImage(img, x, y)
      file++
    }
  })
}
