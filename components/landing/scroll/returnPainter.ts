import { lerp, range, smooth } from './progress'
import { moves, visits, type ReturnFrame } from './returnSchedule'

function point(square: string) {
  return { x: 'hgfedcba'.indexOf(square[0]), y: Number(square[1]) - 1 }
}
const destination = point(moves.held.to)
const translate = (x: number, y: number) => `translate(${100 * x}%, ${100 * y}%)`
export function onSquare(square: string) {
  const { x, y } = point(square)
  return translate(x, y)
}

function clearRing(progress: number, edge: number) {
  return smooth(range(progress, edge * .21, edge * .21 + .37))
}

function bindPiece(el: HTMLElement) {
  const square = el.dataset.square!
  const { x, y } = point(square)
  const isBishop = square === moves.held.from
  const isKnight = square === moves.played.from
  const isPawn = square === moves.reply.from
  const edge = Math.min(x, y, 7 - x, 7 - y)
  const delay = edge * .21
  let previousMove = -1
  let previousVisibility = -1
  return (frame: ReturnFrame) => {
    const move = isBishop ? frame.bishop : isKnight ? frame.knight : isPawn ? frame.pawn : 0
    const entry = smooth(range(frame.entry, .63 - delay, 1 - delay))
    const clear = isBishop ? 0 : clearRing(frame.clear, edge)
    const capture = square === moves.played.to ? Math.max(frame.knight, frame.bishop) : isKnight ? frame.pawn : 0
    const visible = entry * (1 - clear) * (1 - smooth(range(capture, .55, .93)))
    if (move === previousMove && visible === previousVisibility) return
    previousMove = move
    previousVisibility = visible
    const position = translate(lerp(x, destination.x, move), lerp(y, destination.y, move))
    el.style.transform = `${position} scale(${.35 + .65 * visible})`
    el.style.opacity = String(smooth(range(visible, 0, .75)))
  }
}

export function bindReturns(stage: HTMLElement) {
  const all = (selector: string) => Array.from(stage.querySelectorAll<HTMLElement>(selector))
  const [hand] = all('[data-hand]')
  const [tile] = all('[data-tile]')
  const [shadow] = all('[data-lift]')
  const [fork] = all('[data-fork]')
  const [coords] = all('[data-tile] [data-coords]')
  const [miss, held] = all('[data-highlight]')
  const pieces = all('[data-square]').map(bindPiece)
  const rules = all('[data-rule]')
  const rings = all('[data-ring]')
  const [verb] = all('[data-verb]')
  const [suffix] = all('[data-suffix]')
  const [ending] = all('[data-ending]')
  const [back] = all('[data-back]')
  const wordWidth = ending.offsetWidth
  const suffixWidth = suffix.offsetWidth
  const results = all('[data-answer]')
  const days = all('[data-day]')
  const fills = all('[data-past]')
  const home = hand.getBoundingClientRect()
  const targets = new Map(visits.map(({ day }) => {
    const r = days[day - 1].getBoundingClientRect()
    const offset = (r.width - home.width) / 2
    return [day, { x: r.left - home.left + offset, y: r.top - home.top + offset, scale: r.width / home.width }]
  }))
  let previousRule = -2
  let previousDay = -1
  let previousClear = -1
  function paint(frame: ReturnFrame) {
    const { active, travel, through } = frame
    const target = targets.get(frame.target)!
    const size = target.x > home.width / 2 ? (1 - travel) ** 3 : 1 - travel
    const scale = lerp(target.scale, 1, size)
    tile.style.transform = `translate3d(${target.x * travel}px, ${target.y * travel}px, 0) scale(${scale})`
    if (previousClear !== frame.clear) {
      rings.forEach((ring, i) => { ring.style.opacity = String(clearRing(frame.clear, i)) })
      const shift = smooth(range(frame.clear, .39, .92))
      const insert = smooth(range(frame.clear, .71, .94))
      const space = (wordWidth - suffixWidth) * shift
      back.style.transform = `translateX(${space}px)`
      verb.style.transform = `translateX(${space + suffixWidth * insert}px)`
      const learned = insert >= .28
      suffix.style.opacity = learned ? '0' : '1'
      ending.style.transform = `scale(${.7 + .3 * insert})`
      ending.style.opacity = learned ? '1' : '0'
      previousClear = frame.clear
    }
    const lift = range(travel, 0, .12)
    shadow.style.opacity = String(lift * (1 - smooth(range(travel, .75, 1))))
    coords.style.opacity = String((1 - lift) * (1 - clearRing(frame.clear, 0)))
    fork.style.opacity = String(frame.fork)
    miss.style.opacity = String(frame.knight)
    held.style.opacity = String(frame.bishop * (1 - frame.clear))
    for (const piece of pieces) piece(frame)

    if (active !== previousRule) {
      rules.forEach((el, i) => {
        el.dataset.active = i === active ? 'true' : 'false'
        el.dataset.current = i === Math.max(active, 0) ? 'true' : 'false'
        results[i].style.opacity = i <= active ? '1' : '0'
      })
      previousRule = active
    }
    if (through !== previousDay) {
      for (const el of fills) {
        const day = Number(el.dataset.past)
        el.style.transform = `scaleX(${range(through, day - 1, day)})`
      }
      previousDay = through
    }
  }
  return { paint, rowHeight: days[0].getBoundingClientRect().height }
}
