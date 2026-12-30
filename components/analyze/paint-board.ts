import type { FinalBoard } from '@/lib/analyze/wall'
import { boardColours, pieceUrl } from '@/lib/settings/boards'
import type { Prefs } from '@/lib/settings/prefs'
import { pref } from '@/lib/settings/store'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const CLEAR_SQUARE = 26
const FAINTEST = 0.5

function woods(sq: number): [string, string] {
  const near = 1 - Math.max(FAINTEST, Math.min(1, sq / CLEAR_SQUARE))
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + ((b[i] - v) * near) / 2)).join(' ')})`
  const { light, dark } = boardColours(pref('board'))
  return [mix(rgb(light), rgb(dark)), mix(rgb(dark), rgb(light))]
}
const LAST_MOVE = 'rgba(201, 165, 92, 0.55)'

let pieces: Map<string, HTMLImageElement> | null = null
let loading: Promise<void> | null = null
let loadingSet: Prefs['pieces'] | null = null

export function loadPieces(): Promise<void> {
  const set = pref('pieces')
  if (loading && loadingSet === set) return loading
  loadingSet = set
  const mine = import('@/lib/share/pieces').then(async ({ PIECE_IMAGES }) => {
    const read = await Promise.all(
      Object.entries(PIECE_IMAGES).map(async ([name, classic]) => {
        const img = new Image()
        img.src = set === 'classic' ? classic : pieceUrl(set, name)
        await img.decode()
        return [name, img] as const
      }),
    )
    if (loadingSet !== set) return
    pieces = new Map(read)
    sprites.clear()
  })
  loading = mine
  mine.catch(() => { if (loading === mine) loading = null })
  return mine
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

export function paintBoard(canvas: HTMLCanvasElement, b: FinalBoard, flip: boolean, px: number, under?: (ctx: CanvasRenderingContext2D, square: number) => void) {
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
  under?.(ctx, sq)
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
