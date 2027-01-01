'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion, scrollBehavior } from '@/lib/motion'
import { frontGame, unpack, type Packed } from './games'
import Hundred, { type Rating } from './Hundred'
import OneGame from './OneGame'

const SAME = 'lost-game-board'
const GROW = `::view-transition { background: #0d0b09; }
::view-transition-group(${SAME}) { animation-duration: 560ms; animation-timing-function: cubic-bezier(.3, 0, .1, 1); z-index: 1; }
::view-transition-old(root) { animation-duration: 240ms; }
::view-transition-new(root) { animation: 300ms ease-out 260ms both -ua-view-transition-fade-in; }`
type Moving = Document & { startViewTransition?: (change: () => void) => { finished: Promise<void> } }

export default function LostGames({ ratings, first }: { ratings: readonly Rating[]; first: { king: number; game: Packed } }) {
  const [band, setBand] = useState(0)
  const [loaded, setLoaded] = useState<Record<number, ReadonlyArray<Packed | null>>>({})
  const [king, setKing] = useState(first.king)
  const part = useRef<HTMLElement>(null)

  useEffect(() => {
    if (loaded[band]) return
    let gone = false
    const t = setTimeout(() => {
      fetch(`/study/games/${band}.json`).then((r) => (r.ok ? r.json() : null)).then((games) => {
        if (gone || !games) return
        setLoaded((l) => ({ ...l, [band]: games }))
        if (band) setKing(frontGame(unpack(ratings[band]!.hundred), games))
      }).catch(() => undefined)
    }, band ? 0 : 1200)
    return () => { gone = true; clearTimeout(t) }
  }, [band, loaded, ratings])

  const games = loaded[band]
  const game = games?.[king] ?? (band === 0 ? first.game : null)
  const shown = useRef({ game: first.game, band: 0 })
  if (game) shown.current = { game, band }

  const open = useCallback((i: number, small: HTMLElement | null) => {
    const doc = document as Moving, big = part.current?.querySelector<HTMLElement>('[data-board]')
    flushSync(() => setKing(i))
    const read = () => part.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    if (!doc.startViewTransition || !small || !big || prefersReducedMotion()) { part.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); return read() }
    small.style.viewTransitionName = SAME
    const done = () => { small.style.viewTransitionName = big.style.viewTransitionName = '' }
    doc.startViewTransition(() => {
      small.style.viewTransitionName = ''
      big.style.viewTransitionName = SAME
      part.current!.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' })
      read()
    }).finished.then(done, done)
  }, [])
  const choose = useCallback((i: number) => {
    setBand(i)
    const games = loaded[i]
    if (games) setKing(frontGame(unpack(ratings[i]!.hundred), games))
  }, [loaded, ratings])
  const next = useCallback(() => {
    if (!games) return
    for (let n = 1, i = king; n <= games.length; n++) { i = (i + 23) % games.length; if (games[i] && i !== king) return setKing(i) }
  }, [games, king])

  return (
    <>
      <style>{GROW}</style>
      <Hundred ratings={ratings} band={band} setBand={choose} games={games} game={shown.current.game} ready={!!game} king={king} onKing={open} />
      <OneGame ref={part} game={shown.current.game} of={Number(ratings[shown.current.band]!.hundred.split(' ').filter((s) => s[0] === 'b').length)} onNext={games ? next : undefined} />
    </>
  )
}
