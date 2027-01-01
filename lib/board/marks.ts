export interface Mark {
  from: string
  to: string
}

type Side = 'white' | 'black'

export function squareAt(x: number, y: number, box: { left: number; top: number; width: number; height: number }, side: Side): string | null {
  const col = Math.floor(((x - box.left) / box.width) * 8)
  const row = Math.floor(((y - box.top) / box.height) * 8)
  if (!(col >= 0 && col < 8 && row >= 0 && row < 8)) return null
  return side === 'white' ? `${'abcdefgh'[col]}${8 - row}` : `${'abcdefgh'[7 - col]}${row + 1}`
}

export function toggleMark(marks: readonly Mark[], mark: Mark): Mark[] {
  const rest = marks.filter(m => m.from !== mark.from || m.to !== mark.to)
  return rest.length < marks.length ? rest : [...marks, mark]
}

export function cornerOf(square: string, side: Side): [number, number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return side === 'white' ? [file, 7 - rank] : [7 - file, rank]
}

export const TAIL = 0.36
export const HEAD_LONG = 0.36
export const HEAD_HALF = 0.26
export const SHAFT_HALF = 0.11

export function arrowOf(mark: Mark, side: Side, drawn = 1, { weight = 1, short = 0, straight = false }: { weight?: number; short?: number; straight?: boolean } = {}): Array<[number, number]> {
  const HEAD = HEAD_LONG * weight
  const HALF_HEAD = HEAD_HALF * weight
  const HALF_SHAFT = SHAFT_HALF * weight
  const [ax, ay] = cornerOf(mark.from, side).map(n => n + 0.5)
  let [bx, by] = cornerOf(mark.to, side).map(n => n + 0.5)
  const wide = Math.abs(bx - ax)
  const tall = Math.abs(by - ay)
  const knight = !straight && Math.min(wide, tall) === 1 && Math.max(wide, tall) === 2
  let corner: [number, number] | null = knight ? (wide > tall ? [bx, ay] : [ax, by]) : null
  const step = (from: [number, number], to: [number, number]): [number, number] => {
    const d = Math.hypot(to[0] - from[0], to[1] - from[1])
    return [(to[0] - from[0]) / d, (to[1] - from[1]) / d]
  }
  const [ux, uy] = step([ax, ay], corner ?? [bx, by])
  let [vx, vy] = step(corner ?? [ax, ay], [bx, by])
  ;[bx, by] = [bx - vx * short, by - vy * short]
  if (drawn < 1) {
    const first = corner ? Math.hypot(corner[0] - ax, corner[1] - ay) : 0
    const whole = first + Math.hypot(bx - (corner ?? [ax])[0], by - (corner ?? [ax, ay])[1])
    const reach = TAIL + Math.max(HEAD, (whole - TAIL) * drawn)
    if (corner && reach < first + HEAD + HALF_SHAFT) {
      const along = Math.min(reach, first)
      ;[bx, by, vx, vy, corner] = [ax + ux * along, ay + uy * along, ux, uy, null]
    } else [bx, by] = [(corner?.[0] ?? ax) + vx * (reach - first), (corner?.[1] ?? ay) + vy * (reach - first)]
  }
  const tail: [number, number] = [ax + ux * TAIL, ay + uy * TAIL]
  const neck: [number, number] = [bx - vx * HEAD, by - vy * HEAD]
  const edge = (hand: 1 | -1): Array<[number, number]> => {
    const s = HALF_SHAFT * hand
    const h = HALF_HEAD * hand
    return [
      [tail[0] - uy * s, tail[1] + ux * s],
      ...(corner ? [[corner[0] - (uy + vy) * s, corner[1] + (ux + vx) * s] as [number, number]] : []),
      [neck[0] - vy * s, neck[1] + vx * s],
      [neck[0] - vy * h, neck[1] + vx * h],
    ]
  }
  return [...edge(1), [bx, by], ...edge(-1).reverse()]
}

export interface Marks {
  marks: Mark[]
  now: Mark | null
}

const isRight = (e: MouseEvent) => e.button === 2 || (e.button === 0 && e.ctrlKey)

export function listenForMarks({ host, win, box, side, get, put }: {
  host: Pick<HTMLElement, 'addEventListener' | 'removeEventListener' | 'contains'>
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>
  box: () => { left: number; top: number; width: number; height: number }
  side: Side
  get: () => Marks
  put: (next: Marks) => void
}): () => void {
  let drawing = false
  const under = (e: MouseEvent) => squareAt(e.clientX, e.clientY, box(), side)

  const onDown = (e: MouseEvent) => {
    const square = under(e)
    if (!square) return
    if (!isRight(e)) {
      if (e.button === 0 && get().marks.length) put({ marks: [], now: null })
      return
    }
    if (e.button === 2 && e.buttons & 1) return
    e.preventDefault()
    e.stopPropagation()
    drawing = true
    put({ marks: get().marks, now: { from: square, to: square } })
  }
  const onMove = (e: MouseEvent) => {
    const { marks, now } = get()
    if (!drawing || !now) return
    const to = under(e) ?? now.from
    if (to !== now.to) put({ marks, now: { from: now.from, to } })
  }
  const onUp = (e: MouseEvent) => {
    if (!drawing) return
    setTimeout(() => { drawing = false }, 0)
    const { marks, now } = get()
    if (!now) return
    const to = under(e)
    put({ now: null, marks: to ? toggleMark(marks, { from: now.from, to }) : marks })
  }
  const onMenu = (e: MouseEvent) => {
    if (drawing || (host.contains(e.target as Node) && under(e))) e.preventDefault()
  }

  host.addEventListener('mousedown', onDown, { capture: true })
  win.addEventListener('mousemove', onMove)
  win.addEventListener('mouseup', onUp)
  win.addEventListener('contextmenu', onMenu)
  return () => {
    host.removeEventListener('mousedown', onDown, { capture: true })
    win.removeEventListener('mousemove', onMove)
    win.removeEventListener('mouseup', onUp)
    win.removeEventListener('contextmenu', onMenu)
  }
}

export function marksFor(drawn: Marks & { fen: string }, fen: string): Marks {
  return drawn.fen === fen ? { marks: drawn.marks, now: drawn.now } : { marks: [], now: null }
}

export function shownMarks({ marks, now }: Marks): Mark[] {
  return now && now.from !== now.to ? [...marks.filter(m => m.from !== now.from || m.to !== now.to), now] : marks
}
