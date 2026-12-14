'use client'

import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import training from './data/training.json'
import s from './train.module.css'
import shared from './story.module.css'
import StaticBoard from './StaticBoard'
import { useCoarsePointer, useNear, useReducedMotion, useReducedFade } from './hooks'
import { focusCta } from './cta'
import type { DrawnArrow } from '@/components/training/TrainingBoard'
import type { BoardShape } from '@/components/workbench/ChessBoard'

type Phase = 'drawing' | 'judged' | 'replaying' | 'replayed'

const best = training.best
const played = training.played
const orientation = (training.orientation === 'black' ? 'black' : 'white') as 'white' | 'black'
const moverWhite = training.fen.split(' ')[1] === 'w'
const moveNo = Number(training.fen.split(' ')[5])
const numbered = (n: number, whiteMove: boolean, san: string) => `${n}${whiteMove ? '.' : '…'}${san}`
const mv = (san: string) => numbered(moveNo, moverWhite, san)
export const moverShare = (whiteCp: number, whiteToMove: boolean) => 0.5 + (Math.tanh(whiteCp / 400) * (whiteToMove ? 1 : -1)) / 2
const share = (whiteCp: number) => moverShare(whiteCp, moverWhite)
const bestCp = training.verdicts[0].cp
const LAST = training.branch.length - 1
const NBSP = '\u00a0'

interface Line { fen: string; branch: { san: string; eval: number }[] }

export function copyFor(t: Line) {
  const white = t.fen.split(' ')[1] === 'w'
  const no = Number(t.fen.split(' ')[5])
  const last = t.branch.length - 1
  const label = (k: number, full: boolean) => {
    const whiteMove = white === (k % 2 === 0)
    const san = t.branch[k].san
    return full || whiteMove ? numbered(no + Math.floor((k + (white ? 0 : 1)) / 2), whiteMove, san) : san
  }
  const moverName = white ? 'White' : 'Black'
  const blunder = label(last, true)
  const mate = Math.abs(t.branch[last].eval) >= 9000
  return {
    intro: `A position from one of the six games above. ${moverName} to move.`,
    replay: `After ${Array.from({ length: last }, (_, k) => label(k, k === 0)).join(' ')}, ${moverName} played ${blunder}.`,
    end: `${blunder} was the blunder${mate ? `, and it let ${white ? 'Black' : 'White'} force mate` : ''}.`,
  }
}
export const trainerCopy = () => copyFor(training)

export function frameAt(step: number) {
  const b = step >= 0 ? training.branch[step] : null
  return {
    fen: b ? b.fen : training.fen,
    lastMove: b ? [b.from, b.to] : null,
    share: share(b ? b.eval : training.evalBefore),
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Boards { Training: ComponentType<any>; View: ComponentType<any> }

export function judge(chosen: DrawnArrow | null) {
  if (!chosen) return { text: `Stockfish preferred ${mv(best.san)}.`, correct: null as boolean | null }
  const v = training.verdicts.find((m) => m.from === chosen.from && m.to === chosen.to)
  if (!v) return { text: `Stockfish preferred ${mv(best.san)}.`, correct: null }
  if (v.from === best.from && v.to === best.to) return { text: `${mv(v.san)} holds, and it is Stockfish's first choice.`, correct: true }
  if (v.correct) return { text: `${mv(v.san)} holds too. Stockfish's first choice was ${mv(best.san)}.`, correct: true }
  if (v.from === played.from && v.to === played.to) return { text: `${mv(v.san)} is the move from the game. Stockfish preferred ${mv(best.san)}.`, correct: false }
  return { text: `Stockfish rates ${mv(v.san)} worse. It preferred ${mv(best.san)}.`, correct: false }
}

export default function TrainSection() {
  const section = useRef<HTMLElement>(null)
  const boardBox = useRef<HTMLDivElement>(null)
  const nearByScroll = useNear(section, '250%')
  const [focusAsked, setFocusAsked] = useState(false)
  const near = nearByScroll || focusAsked
  const reduced = useReducedMotion()
  const coarse = useCoarsePointer()
  useReducedFade(section, reduced)
  const [boards, setBoards] = useState<Boards | null>(null)
  const [size, setSize] = useState(0)
  const [arrows, setArrows] = useState<DrawnArrow[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('drawing')
  const [step, setStep] = useState(-1)
  const [verdict, setVerdict] = useState<{ text: string; correct: boolean | null } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [armed, setArmed] = useState(false)
  const [nudge, setNudge] = useState(false)
  const verdictRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (!near) return
    let off = false
    Promise.all([import('@/components/training/TrainingBoard'), import('@/components/workbench/ChessBoard')]).then(([t, v]) => {
      if (!off) setBoards({ Training: t.default, View: v.default })
    })
    return () => { off = true }
  }, [near])

  useEffect(() => {
    if (!focusAsked || !boards) return
    const id = window.setTimeout(() => {
      const a = document.activeElement
      if (a && a !== document.body && !boardBox.current?.contains(a)) return
      boardBox.current?.querySelector<HTMLElement>('[data-keyboard-board]')?.focus()
    }, 30)
    return () => window.clearTimeout(id)
  }, [focusAsked, boards, size])

  useEffect(() => {
    const el = boardBox.current
    if (!el) return
    const measure = () => setSize(Math.floor(el.clientWidth / 8) * 8)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (phase !== 'judged' || reduced) return
    const id = window.setTimeout(() => setPhase('replaying'), verdict?.correct ? 1500 : 900)
    return () => window.clearTimeout(id)
  }, [phase, verdict, reduced])

  useEffect(() => {
    if (phase !== 'replaying') return
    if (reduced) { setStep(LAST); setPhase('replayed'); return }
    let i = -1
    let id = 0
    const next = () => {
      i++
      setStep(i)
      if (i >= LAST) { id = window.setTimeout(() => setPhase('replayed'), 600); return }
      id = window.setTimeout(next, 850)
    }
    id = window.setTimeout(next, 850)
    return () => window.clearTimeout(id)
  }, [phase, reduced])

  const chosen = selected !== null ? arrows[selected] : null
  const commit = (show: boolean) => {
    if (!show && !chosen) { setNudge(true); return }
    setVerdict(judge(show ? null : chosen))
    setStep(-1)
    setPhase('judged')
    window.setTimeout(() => verdictRef.current?.focus({ preventScroll: true }), 30)
  }
  const reset = () => {
    setArrows([]); setSelected(null); setPhase('drawing'); setStep(-1); setVerdict(null); setNudge(false)
  }

  const { fen, lastMove, share: frameShare } = frameAt(step)
  const isBest = chosen && chosen.from === best.from && chosen.to === best.to
  const isPlayed = chosen && chosen.from === played.from && chosen.to === played.to
  const shapes: BoardShape[] = step < 0
    ? [
        { orig: played.from, dest: played.to, brush: 'mistake', hilite: true },
        ...(chosen && !isBest && !isPlayed ? [{ orig: chosen.from, dest: chosen.to, brush: verdict?.correct ? 'alsoHeld' : 'unchecked' }] : []),
        { orig: best.from, dest: best.to, brush: 'held', hilite: true },
      ]
    : step === LAST
      ? [{ orig: training.branch[step].to, brush: 'mistake' }]
      : []

  const Training = boards?.Training
  const View = boards?.View
  let barShare = frameShare
  let barBlue = false
  if (phase === 'judged' && verdict?.correct) { barShare = 0.5 + Math.tanh(bestCp / 400) / 2; barBlue = true }
  const behind = barShare < 0.47

  const text = trainerCopy()
  const replayLine = step >= LAST ? text.replay : NBSP
  const endLine = step >= LAST ? text.end : NBSP
  const chosenSan = chosen ? training.verdicts.find((m) => m.from === chosen.from && m.to === chosen.to)?.san : null

  return (
    <section ref={section} className={s.train} data-section="train" aria-labelledby="train-title">
      <div className={s.trainInner}>
        <div className={s.trainBoardWrap}>
        {coarse && phase === 'drawing' && (
          <button type="button" className={s.tapToDraw} data-armed={armed || undefined} onClick={() => setArmed(!armed)}>
            {armed ? 'Done drawing' : 'Tap to draw on the board'}
          </button>
        )}
        <div className={s.trainBoardCol}>
          <div className={s.trainBar} aria-hidden="true" style={{ '--share': barShare } as CSSProperties} data-blue={barBlue || undefined} data-behind={behind || undefined}>
            <i />
          </div>
          <div ref={boardBox} className={s.trainBoard} data-armed={armed || !coarse || undefined} data-coarse={coarse || undefined}>
            {size > 0 && phase === 'drawing' && Training ? (
              <Training
                fen={training.fen}
                orientation={orientation}
                arrows={arrows}
                selected={selected}
                size={size}
                onDraw={(a: DrawnArrow) => {
                  setNudge(false)
                  const i = arrows.findIndex((x) => x.from === a.from && x.to === a.to)
                  if (i >= 0) { setSelected(i); return }
                  setArrows([...arrows, a]); setSelected(arrows.length)
                }}
                onSelectArrow={(i: number) => setSelected(i)}
                onAnnounce={setAnnounce}
              />
            ) : size > 0 && phase !== 'drawing' && View ? (
              <View fen={fen} size={size} orientation={orientation} shapes={shapes} lastMove={lastMove} viewOnly />
            ) : (
              <div
                tabIndex={0}
                role="application"
                aria-label="Board. Use the arrow keys to choose a square, Enter to pick up a piece, and Enter again to draw your move."
                className={s.boardShell}
                onFocus={() => setFocusAsked(true)}
              >
                <StaticBoard fen={training.fen} orientation={orientation} coords />
              </div>
            )}
          </div>
        </div>
        </div>

        <div className={s.trainText}>
          <h2 id="train-title" className={s.trainTitle} data-fade="">Your move.</h2>
          {phase === 'drawing' ? (
            <>
              <p className={s.trainLead} data-fade="">{text.intro}</p>
              <p className={`${s.trainBody} ${s.trainHow}`} data-fade="">
                Find the best move. {coarse ? 'Tap a piece, then tap where it goes.' : 'Drag a piece to draw an arrow.'} It snaps back, so you can try a few.
              </p>
              <div className={s.trainActions}>
                <button type="button" className={s.commit} onClick={() => commit(false)} aria-disabled={!chosen} data-empty={!chosen || undefined}>
                  {chosen && chosenSan ? `Commit ${mv(chosenSan)}` : 'Commit'}
                </button>
                <button type="button" className={s.textButton} onClick={() => commit(true)}>Just show me</button>
              </div>
              <p className={s.trainNote} aria-live="polite">{nudge ? 'Draw a move on the board first.' : ' '}</p>
            </>
          ) : (
            <>
              <p ref={verdictRef} tabIndex={-1} className={s.trainVerdict} data-correct={verdict?.correct ?? undefined}>{verdict?.text}</p>
              <ul className={s.trainKey}>
                <li><i className={s.keyBlue} /> {mv(best.san)}, Stockfish&apos;s move</li>
                <li><i className={s.keyRed} /> {mv(played.san)}, the move played</li>
              </ul>
              <p className={s.trainBody} aria-live="polite">{phase === 'judged' ? NBSP : replayLine}</p>
              {phase === 'judged' && reduced && (
                <div className={s.trainActions}>
                  <button type="button" className={s.textButton} onClick={() => setPhase('replaying')}>Show what happened</button>
                </div>
              )}
              {phase !== 'judged' && <p className={s.trainEnd}>{endLine}</p>}
              {phase === 'replayed' && (
                <div className={s.trainAfter}>
                  <p className={s.trainCtaLine}>Train on positions like this from your own games.</p>
                  <div className={s.trainActions}>
                    <button type="button" className={s.commit} onClick={focusCta} data-cta="train">Analyze my last 10 games</button>
                    <button type="button" className={s.textButton} onClick={reset}>Try it again</button>
                  </div>
                </div>
              )}
            </>
          )}
          <p className={shared.srOnly} aria-live="polite">{announce}</p>
        </div>
      </div>
    </section>
  )
}
