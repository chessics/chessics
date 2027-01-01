import { arrowPoints, brushOf, type ArrowShape } from '@/lib/board/arrows'
import { prefersReducedMotion } from '@/lib/motion'

export type ArrowEntrance = 'draw' | 'ink'

export interface Arriving {
  group: SVGGElement
  shape: ArrowShape & { enter?: ArrowEntrance; wait?: number }
  shared: boolean
}

export interface Run extends Arriving {
  start: number
  duration: number
}

export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

const DURATION = 320
const STAGGER = 260

const ms = (group: Element, name: string) => parseFloat(getComputedStyle(group).getPropertyValue(name)) || 0

export function arrivals(added: readonly Arriving[], { duration = DURATION }: { duration?: number } = {}, read: (group: Element, name: string) => number = ms): Run[] {
  const asked = added.filter(a => a.shape.enter).sort((a, b) => Number(b.shape.enter === 'ink') - Number(a.shape.enter === 'ink'))
  return [
    ...asked.map((a, i) => ({ ...a, start: (a.shape.wait ?? 0) + i * STAGGER, duration })),
    ...added.filter(a => !a.shape.enter).flatMap(a => {
      const grow = read(a.group, '--arrow-grow')
      return grow ? [{ ...a, start: read(a.group, '--arrow-wait'), duration: grow }] : []
    }),
  ]
}

export function drawArrows(arrows: readonly Run[], side: 'white' | 'black'): () => void {
  if (!arrows.length || prefersReducedMotion()) return () => {}
  const pencil = brushOf('pencil_chosen')
  const runs = arrows.flatMap(run => {
    const line = run.group.querySelector('polygon')
    if (!line) return []
    let under: Element | null = null
    if (run.shape.enter === 'ink') {
      under = line.cloneNode() as Element
      under.setAttribute('fill', pencil.color)
      run.group.insertBefore(under, line)
    }
    return [{ ...run, line, under, over: false }]
  })

  const place = (run: (typeof runs)[number], t: number) => {
    run.line.style.visibility = t <= 0 ? 'hidden' : ''
    run.line.setAttribute('points', arrowPoints(run.shape, side, t >= 1 ? 1 : easeOut(Math.max(0, t)), run.shared))
    if (t < 1) return
    run.over = true
    run.under?.remove()
  }

  runs.forEach(r => place(r, 0))
  const began = performance.now()
  let frame = requestAnimationFrame(function tick(now) {
    for (const r of runs) if (!r.over) place(r, (now - began - r.start) / r.duration)
    if (runs.some(r => !r.over)) frame = requestAnimationFrame(tick)
  })
  return () => {
    cancelAnimationFrame(frame)
    runs.forEach(r => r.over || place(r, 1))
  }
}

export function shorterLast<T extends { from: string; to: string }>(arrows: readonly T[]): T[] {
  const out = [...arrows]
  const step = (a: T) => [a.to.charCodeAt(0) - a.from.charCodeAt(0), a.to.charCodeAt(1) - a.from.charCodeAt(1)]
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const [ax, ay] = step(out[i])
      const [bx, by] = step(out[j])
      const along = out[i].from === out[j].from && ax * by === ay * bx && ax * bx + ay * by > 0
      if (along && Math.hypot(ax, ay) < Math.hypot(bx, by)) [out[i], out[j]] = [out[j], out[i]]
    }
  }
  return out
}
