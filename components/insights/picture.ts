import type { Dial } from './dial'
import { WIDE } from './layout'

const W = 1600, H = 1600

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  if (ctx.measureText(text).width <= width) return [text]
  const words = text.split(' '), long = (k: number) => Math.max(ctx.measureText(words.slice(0, k).join(' ')).width, ctx.measureText(words.slice(k).join(' ')).width)
  const k = words.slice(1).map((_, i) => i + 1).reduce((a, b) => (long(b) < long(a) ? b : a))
  return [words.slice(0, k).join(' '), words.slice(k).join(' ')]
}

export function canShare(): boolean {
  try { return window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] }) } catch { return false }
}

export async function savePicture(dial: Dial, { title, lines: under }: { title: string; lines: string[] }) {
  const photo = new Image()
  photo.src = dial.photo(WIDE, W, Math.round(W / WIDE.aspect))
  await photo.decode()
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')!, x = 84
  ctx.fillStyle = '#0d0b09'
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(photo, 0, H - photo.height - 34)
  ctx.fillStyle = '#efe6d4'
  ctx.font = '400 96px "EB Garamond", Georgia, serif'
  const lines = wrap(ctx, title, W - 2 * x)
  lines.forEach((line, i) => ctx.fillText(line, x, 108 + i * 98))
  ctx.font = '400 34px Geist, system-ui, sans-serif'
  ctx.fillStyle = 'rgba(239, 230, 212, .88)'
  under.forEach((line, i) => ctx.fillText(line, x, 70 + lines.length * 98 + i * 46))
  ctx.font = '500 40px "EB Garamond", Georgia, serif'
  ctx.fillStyle = '#efe6d4'
  ctx.fillText('chessics.com', x, H - 50)
  await keep(canvas, 'chess-hours.png')
}

export async function keep(canvas: HTMLCanvasElement, name: string): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) return
  if (canShare()) {
    try { return await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
