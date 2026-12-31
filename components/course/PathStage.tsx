'use client'

import { useLayoutEffect, useMemo, useRef, useEffect } from 'react'
import { cropOf, played, type Crop } from '@/lib/course/crop'
import type { PathBoard } from '@/lib/course/path-boards'
import { prefersReducedMotion } from '@/lib/motion'
import { ARROW } from './GameBoards'
import { Whole } from './Crop'
import { Board } from './shared'
import { usePlayed, type PlayFrame } from './usePlayed'

export interface Flight {
  from: DOMRect
  face: HTMLElement
  old: HTMLElement
  home?: { to: DOMRect; crop: Crop }
}

export const FLIGHT_MS = 360
const HOME_MS = 260
const FLY = 'cubic-bezier(0.23, 1, 0.32, 1)'
const useDrawnEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function pathFrames(b: PathBoard, theirs: boolean, flown: boolean): PlayFrame[] {
  const red = { orig: b.from, dest: b.to, brush: 'mistake', width: ARROW }
  const pale = b.threat && { orig: b.threat.from, dest: b.threat.to, brush: 'unchecked', width: ARROW }
  const move = { from: b.from, to: b.to }
  const both = [red, ...(pale ? [pale] : [])]
  const first = flown ? FLIGHT_MS + 120 : 600
  const start: PlayFrame = { fen: b.fen, lastMove: b.lastMove, shapes: [], hold: theirs && b.lastMove ? 450 : first }
  return [
    ...(theirs && b.lastMove ? [{ fen: b.lastMove.fen, shapes: [], hold: first }] : []),
    start,
    { ...start, shapes: [red], hold: 320 },
    { fen: b.after, lastMove: move, shapes: [red], hold: 280 },
    ...(b.threat ? [{ fen: b.after, lastMove: move, shapes: both, hold: 420 }, { fen: played(b.after, b.threat), lastMove: b.threat, shapes: both, hold: 850 }] : []),
    { fen: b.after, lastMove: move, shapes: both, hold: 0, cut: true },
  ]
}

export default function PathStage({ board: b, press, theirs = false, example = false, flight }: { board: PathBoard; press: number; theirs?: boolean;  example?: boolean;  flight: { current: Flight | null } }) {
  const flown = press > 0
  const frames = useMemo(() => pathFrames(b, theirs, flown), [b, theirs, flown])
  const id = `${b.gameId}:${b.ply}`
  const { frame, over, stage, onReady, finish } = usePlayed(frames, id, press)
  const fliers = useRef<HTMLDivElement>(null)

  useDrawnEffect(() => {
    const from = flight.current
    flight.current = null
    const box = stage.current
    if (from && box && fliers.current && !prefersReducedMotion()) return grow(fliers.current, box, from, cropOf(b))
  }, [press]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="cp-large">
      <Whole fen={frames[0].fen} color={b.color} />
      <div className="cp-stage" ref={stage} onClick={over ? undefined : finish}>
        <Board
          key={id}
          fen={frame.fen}
          color={b.color}
          lastMove={frame.lastMove}
          shapes={frame.shapes}
          quick={frame.cut}
          onReady={onReady}
          label={`${example ? 'An example' : 'Your game'} after ${b.moveNumber}${b.san}, from ${b.color}'s side. Red is your move${b.threat ? ', and the pale arrow is what they can play' : ''}.`}
        />
      </div>
      <div className="cp-fliers" ref={fliers} aria-hidden="true" />
    </div>
  )
}

function grow(fliers: HTMLElement, box: HTMLElement, { from, face, old, home }: Flight, crop: Crop): () => void {
  const at = box.getBoundingClientRect()
  const copy = box.cloneNode(true) as HTMLElement
  const wood = document.createElement('div')
  wood.className = 'cp-wood'
  fliers.replaceChildren(wood, old, copy)
  const inner = copy.firstElementChild as HTMLElement
  inner.style.position = 'relative'
  face.removeAttribute('style')
  inner.append(face)
  face.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'both' })
  const time = { duration: FLIGHT_MS, easing: FLY, fill: 'both' as const }
  const small = (el: HTMLElement, rect: DOMRect, { x, y, n }: Crop, out: boolean) => {
    const way = out ? { ...time, duration: HOME_MS, direction: 'reverse' as const, easing: 'cubic-bezier(1, 0, 0.68, 0.28)' } : time
    el.animate([{ transform: `translate(${rect.left - at.left}px, ${rect.top - at.top}px) scale(${rect.width / at.width})` }, { transform: 'none' }], way)
    return (el.firstElementChild as HTMLElement).animate([{ transform: `translate(${(-x / n) * 100}%, ${(-y / n) * 100}%) scale(${8 / n})` }, { transform: 'none' }], way)
  }
  if (home) {
    small(old, home.to, home.crop, true)
    old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], { ...time, duration: HOME_MS, easing: 'linear' })
  } else old.animate([{ opacity: 1 }, { opacity: 0 }], { ...time, duration: 200 })
  const flying = small(copy, from, crop, false)
  const land = () => fliers.replaceChildren()
  flying.onfinish = land
  return () => {
    flying.onfinish = null
    land()
  }
}
