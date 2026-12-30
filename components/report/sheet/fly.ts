import { loadPieces, paintBoard } from '@/components/analyze/paint-board'
import { prefersReducedMotion } from '@/lib/motion'
import { CROP } from '@/lib/report/sheet'
import type { PlayedBoard } from '@/lib/report/blunder-report'

export const FLY_MS = 460

let landed: (() => void) | null = null

function stillOf(wood: HTMLElement): HTMLElement {
  wood.querySelectorAll('.stage-under').forEach((el) => el.remove())
  const under = document.createElement('div')
  under.className = 'stage-under'
  Array.from(wood.children).forEach((c) => under.appendChild(c.cloneNode(true)))
  wood.appendChild(under)
  return under
}

function crossfade(wood: HTMLElement) {
  const old = stillOf(wood)
  old.dataset.fade = ''
  Array.from(old.children).forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, easing: 'ease-in', fill: 'forwards' }))
  const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 80, duration: 140, easing: 'ease-out' })
  fade.onfinish = fade.oncancel = () => old.remove()
}

export function bring(tile: Element | null, wood: HTMLElement | null, board: PlayedBoard, crop: [number, number] | null): number {
  landed?.()
  if (!wood || typeof wood.animate !== 'function') return 0
  const from = tile?.getBoundingClientRect()
  const to = wood.getBoundingClientRect()
  if (!from || prefersReducedMotion() || from.bottom < 56 || from.top > innerHeight || to.bottom < 56 || to.top > innerHeight) {
    crossfade(wood)
    return 0
  }
  const under = stillOf(wood)
  under.dataset.dim = ''
  Array.from(under.children).forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0.18 }], { duration: 140, easing: 'ease-out', fill: 'forwards' }))
  const ghost = document.createElement('canvas')
  ghost.className = 'sheet-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` })
  const frame = document.createElement('div')
  frame.className = 'sheet-ghost sheet-ghost-frame'
  Object.assign(frame.style, { left: ghost.style.left, top: ghost.style.top, width: ghost.style.width, height: ghost.style.height })
  let on = true
  const done = () => {
    if (!on) return
    on = false
    landed = null
    ghost.remove()
    frame.remove()
    under.remove()
  }
  landed = done
  void loadPieces().then(() => {
    if (!on) return
    paintBoard(ghost, { board: board.fen.split(' ')[0]!, last: null } as Parameters<typeof paintBoard>[1], board.orientation === 'black', to.width * Math.min(2, devicePixelRatio || 1))
    document.body.append(frame, ghost)
    const [col, row] = crop ?? [0, 0]
    const wide = crop ? CROP : 8
    const pc = (n: number) => `${(n / 8) * 100}%`
    const steps = Array.from({ length: 17 }, (_, i): Keyframe => {
      const t = i / 16
      const mix = (a: number, b: number) => a + (b - a) * t
      const [c, r, w] = [mix(col, 0), mix(row, 0), mix(wide, 8)]
      const square = mix(from.width, to.width) / w
      return {
        transform: `translate(${mix(from.left - to.left, 0) - c * square}px, ${mix(from.top - to.top, 0) - r * square}px) scale(${(square * 8) / to.width})`,
        clipPath: `inset(${pc(r)} ${pc(8 - w - c)} ${pc(8 - w - r)} ${pc(c)})`,
      }
    })
    const timing = { duration: FLY_MS, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
    const fly = ghost.animate(steps, timing)
    frame.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transform: 'none' }], timing)
    frame.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: FLY_MS })
    fly.onfinish = done
    fly.oncancel = done
  }, done)
  return FLY_MS
}
