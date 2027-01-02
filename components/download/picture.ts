import { keep, wrap } from '@/components/insights/picture'
import { mostInADay } from '@/lib/download/words'
import type { Plan, Wall } from './wall'

const W = 1600, H = 2000, EDGE = 84, TOP = 330, INK = '#0d0b09', IVORY = '#efe6d4'

interface Words { name: string; games: number;  kind: string; day: { games: number; at: number } | null; lay: (aspect: number) => Plan & { stone: boolean; knight: { of: 'won' | 'lost'; count: number } | null } }
export async function savePicture(wall: Wall, { name, games, kind, day, lay }: Words) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, say = (n: number) => n.toLocaleString('en-US')
  canvas.width = W; canvas.height = H
  const number = say(games), serif = (px: number, weight = 400) => { ctx.font = `${weight} ${px}px "EB Garamond", Georgia, serif` }
  const whose = [`${kind ? `${kind} ` : ''}${games === 1 ? 'game' : 'games'}`, `by ${name}`]
  serif(400)
  ctx.letterSpacing = '-14px'
  const beside = EDGE + ctx.measureText(number).width + 32
  ctx.letterSpacing = '-1px'
  serif(118)
  const across = ctx.measureText(whose.join(' ')).width, px = Math.min(118, 118 * (W - EDGE - beside) / Math.max(...whose.map((t) => ctx.measureText(t).width)))
  const top = px >= 76 ? TOP : TOP + 130, full = H - top, made = lay(W / full)
  const high = made.knight ? full : full - 400, laid = made.knight ? made : lay(W / high)
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, W, H)
  wall.into(ctx, laid, 0, top, W, high)
  const shade = (from: number, to: number, ...stops: [number, number][]) => {
    const g = ctx.createLinearGradient(0, from, 0, to)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(13, 11, 9, ${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from))
  }
  shade(top - 1, top + 190, [0, 1], [.35, .8], [1, 0])
  if (laid.knight) shade(H, H - 760, [0, .97], [.5, .9], [1, 0])
  ctx.fillStyle = IVORY
  serif(400)
  ctx.letterSpacing = '-14px'
  ctx.fillText(number, EDGE - 14, 352)
  ctx.letterSpacing = '-1px'
  if (px >= 76) { serif(px); ctx.fillText(whose[0]!, beside, 352 - px * 1.06); ctx.fillText(whose[1]!, beside, 352) }
  else { serif(Math.min(118, 118 * (W - 2 * EDGE) / across)); ctx.fillText(whose.join(' '), EDGE, 490) }
  const lines: string[] = []
  serif(84)
  for (const t of [laid.knight ? `The ${say(laid.knight.count)} ${laid.knight.of === 'won' ? 'wins' : 'losses'} make the knight.` : 'Each board is a game, at its last move.', day ? mostInADay(day) : '']) if (t) lines.push(...wrap(ctx, t, W - 2 * EDGE))
  lines.forEach((t, i) => ctx.fillText(t, EDGE, H - 216 - (lines.length - 1 - i) * 98))
  ctx.letterSpacing = '0px'
  serif(60, 500)
  ctx.fillText('chessics.com', EDGE, H - 84)
  await keep(canvas, 'chess-games.png')
}
