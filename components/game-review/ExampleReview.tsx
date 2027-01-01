'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Lightbulb, Undo2 } from 'lucide-react'
import Badge from '@/components/workbench/study/Badge'
import GameLine from '@/components/workbench/study/GameLine'
import { prefersReducedMotion } from '@/lib/motion'
import { evalToWhitePercent } from '@/lib/review/eval-words'
import { moveLabel } from '@/lib/review/moments'
import { stepsOf } from '@/lib/review/solo/analyse'
import { EXAMPLE } from '@/lib/review/solo/example'
import chances from '@/lib/review/solo/example-line.json'
import { standing } from '@/lib/training/reveal'

const ChessBoard = dynamic(() => import('@/components/workbench/ChessBoard'), { ssr: false })

const LOST = 68, FROM = 46, BEAT = 130
const NO_SHAPES: [] = []
const BETTER = [
  { orig: 'a7', dest: 'e3', brush: 'mistake', width: 5 },
  { orig: 'h8', dest: 'g8', brush: 'better', hilite: true },
]
const score = (chance: number) => Math.round(Math.log(100 / chance - 1) / .00368208)

export default function ExampleReview() {
  const board = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [ply, setPly] = useState(LOST)
  const [playing, setPlaying] = useState(false)
  const [better, setBetter] = useState(false)
  const [moved, setMoved] = useState(false)

  useEffect(() => {
    if (!board.current || typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const still = prefersReducedMotion()
    const soon = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      soon.disconnect()
      setNear(true)
      if (!still) setPly(p => p === LOST ? FROM : p)
    }, { rootMargin: '80%' })
    const now = new IntersectionObserver(([e]) => { if (e.isIntersecting) { now.disconnect(); setPlaying(!still) } }, { threshold: .6 })
    soon.observe(board.current)
    now.observe(board.current)
    return () => { soon.disconnect(); now.disconnect() }
  }, [])
  useEffect(() => {
    if (!playing) return
    if (ply >= LOST) { setPlaying(false); return }
    const t = setTimeout(() => setPly(ply + 1), ply === FROM ? 500 : ply === LOST - 1 ? 600 : BEAT)
    return () => clearTimeout(t)
  }, [playing, ply])

  const steps = useMemo(() => near ? stepsOf(EXAMPLE.pgn) : [], [near])
  const moves = useMemo(() => steps.map((s, i) => ({ ply_number: s.ply, san: s.san, eval_before: score(chances[i]), eval_after: score(chances[i + 1]) })), [steps])
  const show = (to: number) => { setPlaying(false); setBetter(false); setMoved(true); setPly(to) }

  const on = better ? LOST - 1 : ply
  const at = steps[on - 1]
  const fen = at?.fen_after ?? steps[0]?.fen_before
  const lost = ply === LOST
  const back = better || (moved && !lost)
  const cp = score(chances[on])
  const stands = standing(-cp)
  const words = on > LOST ? 'Checkmate' : `${stands === 'about equal' ? 'The game' : 'Kramnik'} is ${stands}`
  return (
    <section className="gr-demo" aria-labelledby="gr-demo-title">
      <header>
        <h2 id="gr-demo-title">The review shows where it turned</h2>
        <p>Kramnik, with Black, was level or better until move 34. Drag the line to go through the game.</p>
      </header>
      <div className="study-board" ref={board} data-tone={lost && !better ? 'blunder' : undefined}>
        <div className="study-eval" aria-hidden><span style={{ transform: `scaleY(${evalToWhitePercent(cp) / 100})`, transformOrigin: 'top' }} /></div>
        <div className="study-squares board-placeholder">
          {fen && <ChessBoard fen={fen} orientation="black" lastMove={at ? [at.from, at.to] : null} shapes={better ? BETTER : NO_SHAPES} size="100%" pace={playing && ply < LOST ? 110 : 260} />}
          {at && lost && !better && <div className="study-stamp" style={{ left: '50%', top: '25%' }}><Badge kind="blunder" className="badge-land" /></div>}
        </div>
      </div>
      <div className="gr-demo-side">
        <div className="gr-demo-line">
          {near && <GameLine moves={moves} color="black" ply={ply} focus={lost ? LOST : 0} marks={[{ ply: LOST, kind: 'blunder' }]} words={words} onScrub={show} onSettle={() => {}} onMark={show} />}
        </div>
        <div className="gr-demo-move">
          <h3>{lost && <Badge kind="blunder" />}<span>{lost ? '34…Qe3' : ply ? moveLabel(ply, steps[ply - 1]?.san ?? '') : 'Start'}</span></h3>
          <p aria-live={lost ? 'polite' : 'off'}>{better ? 'Kg8 keeps the game equal.' : lost ? 'A blunder. White can mate in one.' : `${words}.`}</p>
        </div>
        <button type="button" className="gr-primary" data-back={back || undefined} onClick={() => { show(LOST); setBetter(!back) }}>
          {back ? <Undo2 size={18} aria-hidden /> : <Lightbulb size={18} aria-hidden />}{back ? 'Back to Qe3' : 'Show the better move'}
        </button>
      </div>
    </section>
  )
}
