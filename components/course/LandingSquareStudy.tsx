'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import { onReducedMotion, prefersReducedMotion } from '@/lib/motion'
import type { TryPosition } from '@/lib/course/steps'
import type { CoachAnswer, CoachMove, CoachSegment, CoachStart } from '@/lib/course/landing-coach'
import type { LandingAnswer, LandingView } from '@/lib/course/landing-lesson'
import type { VerifiedClip } from '@/lib/course/landing-clip'
import type { CaptureOption } from '@/lib/course/landing-grade'
import { asks, fadeOutcome, HELP_LABEL, landingHeadline, leaves, lifted, listed, lost, namesTaker, outcomeFrames, outcomeShapes, piecesOf, roomFor, stood, warning, type Frame, type Help } from '@/lib/course/landing-flow'
import { boardText } from '@/lib/board/board-text'
import { reachStep } from '@/lib/course/place'
import { CHAPTER_STEPS } from '@/lib/course/steps-names'
import { Hand, PickPieces } from './BoardMotion'
import { FindStation, PIECES, TakenStation, TheCheck } from './Capture'
import { LessonSquares, type LessonSquare } from './LessonSquares'
import { Board } from './shared'
import { DrawStation, ErrorLine, PlayBoard, post, Station, Tag, Track, type Side, type Stage } from './Station'

export interface LandingLesson {
  opener: TryPosition
  fading: TryPosition[]
  fresh: TryPosition
  coach: CoachStart
}

type Beat = 'open' | 'clip' | 'coach' | 'fade' | 'fresh' | 'depart'

const other = (c: Side): Side => (c === 'white' ? 'black' : 'white')

const sideName = (c: Side) => (c === 'white' ? 'White' : 'Black')
const toFrame = (p: TryPosition): Frame => ({ fen: p.fen, lastMove: p.lastMove })
const sameMove = (a: { from: string; to: string }, b: { from: string; to: string }) => a.from === b.from && a.to === b.to

function OutcomeStation({ v, position, eyebrow, focusKey, held = false, names = '', children, actions }: { v: LandingView; position: TryPosition; eyebrow?: ReactNode; focusKey: string;  held?: boolean;  names?: string; children?: ReactNode; actions: ReactNode }) {
  const [run, setRun] = useState(0)
  const [stage, setStage] = useState<Stage>('moving')
  const done = stage === 'done'
  const frames = outcomeFrames(v)
  return (
    <Station
      focusKey={`${focusKey}-${run}-${done}`}
      eyebrow={eyebrow}
      title={done ? landingHeadline(v) : `${v.san}.`}
      playing={!done}
      board={
        <PlayBoard
          key={run}
          start={held && !run ? frames[0] : toFrame(position)}
          landed={held && !run}
          frames={held && !run ? frames.slice(1) : frames}
          look={v.who ? [v.to, ...v.takers] : undefined}
          orientation={position.color}
          shapes={outcomeShapes(v) as BoardShape[]}
          text={`${v.elsewhere?.sentence ?? ''} ${v.note ?? ''} ${names}`}
          label={`${v.san}. ${v.sentence}`}
          onStage={setStage}
        />
      }
      actions={
        <>
          {actions}
          {frames.length > 1 ? (
            <button
              className="course-btn course-btn-quiet ls-again"
              onClick={() => {
                setStage('moving')
                setRun(r => r + 1)
              }}
            >
              Play it again
            </button>
          ) : null}
        </>
      }
    >
      {v.who ? <TheCheck who={stage === 'moving' ? null : v.who} wins={done ? v.wins : null} /> : <p className="ls-say">{v.sentence}</p>}
      {done ? (
        <div className="ls-in">
          {v.mate ? <p className="ls-say">{v.mate}</p> : null}
          {v.elsewhere && v.landing !== 'loose' ? <p className="ls-say">{v.elsewhere.sentence}</p> : null}
          {v.note ? <p className="ls-say">{v.note}</p> : null}
          {children}
        </div>
      ) : null}
    </Station>
  )
}

function OpenBeat({ position, checkUrl, onAnswer, onNext }: { position: TryPosition; checkUrl: string; onAnswer: (position: TryPosition, a: LandingAnswer) => void; onNext: () => void }) {
  type Phase = { name: 'board' } | { name: 'yours' | 'game' | 'take'; answer: LandingAnswer } | { name: 'taken'; answer: LandingAnswer; option: CaptureOption }
  const [phase, setPhase] = useState<Phase>({ name: 'board' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [landed, setLanded] = useState(false)
  const commit = useCallback(
    async (uci: string | null) => {
      setBusy(true)
      setError(null)
      const r = await post<LandingAnswer>(checkUrl, { kind: 'try', ref: position.ref, move: uci })
      setBusy(false)
      if (!r.ok) return setError(r.message)
      onAnswer(position, r.data)
      const y = r.data.yours
      setPhase({ name: y && !sameMove(y, r.data.game) ? 'yours' : 'game', answer: r.data })
    },
    [checkUrl, position, onAnswer]
  )
  const eyebrow = `Move ${position.moveNumber.replace(/\.+$/, '')} of one of your games. You are ${sideName(position.color)}.`
  if (phase.name === 'board') {
    return (
      <DrawStation
        focusKey="open"
        eyebrow={eyebrow}
        title="Your move."
        fen={position.fen}
        orientation={position.color}
        movingSide={position.color}
        lastMove={position.lastMove}
        busy={busy}
        error={error}
        onCommit={commit}
        showMe
        hint
      />
    )
  }
  const { answer } = phase
  const g = answer.game
  const them = other(position.color)
  if (phase.name === 'yours') {
    return (
      <OutcomeStation
        v={answer.yours!}
        position={position}
        eyebrow={eyebrow}
        focusKey="open-yours"
        actions={
          <button className="course-btn course-btn-primary" data-main onClick={() => setPhase({ name: 'game', answer })}>
            See the game move
          </button>
        }
      />
    )
  }
  if (phase.name === 'game') {
    return (
      <Station
        focusKey={`open-game-${landed}`}
        eyebrow={eyebrow}
        title={landed ? `You played ${g.san}.` : 'In the game.'}
        playing={!landed}
        board={<PlayBoard start={toFrame(position)} frames={[outcomeFrames(g)[0]]} orientation={position.color} shapes={[{ orig: g.from, dest: g.to, brush: 'mistake' }]} label={`${g.san} has landed on ${g.to}.`} onStage={s => setLanded(s === 'done')} />}
        actions={
          <button className="course-btn course-btn-primary" data-main onClick={() => setPhase({ name: 'take', answer })}>
            Turn the board
          </button>
        }
      >
        {landed ? <p className="ls-say ls-in">Look at it from {sideName(them)}&apos;s chair.</p> : null}
      </Station>
    )
  }
  if (phase.name === 'take') {
    return (
      <FindStation
        task={answer.chair}
        orientation={them}
        eyebrow={`Now you are ${sideName(them)}, and it is on ${answer.chair.square}.`}
        title={`Take the ${answer.chair.piece}.`}
        focusKey="open-take"
        lastMove={null}
        turned
        onFound={option => setPhase({ name: 'taken', answer, option })}
      />
    )
  }
  if (phase.name !== 'taken') return null
  return (
    <TakenStation
      task={answer.chair}
      option={phase.option}
      orientation={them}
      title={`The ${answer.chair.piece} is gone.`}
      focusKey="open-taken"
      actions={
        <button className="course-btn course-btn-primary" data-main onClick={onNext}>
          Next
        </button>
      }
    >
      <p className="ls-say">{answer.reply?.san === phase.option.san ? 'That is what happened in the game. ' : ''}Ask both before you let go of a piece.</p>
    </TakenStation>
  )
}

function ClipBeat({ clip, onNext }: { clip: VerifiedClip | null; onNext: () => void }) {
  const [playing, setPlaying] = useState(false)
  const stamp = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const frame = clip ? (
    playing ? (
      <iframe
        className="ls-clip"
        title={`${clip.who}, ${clip.title}`}
        src={`https://www.youtube-nocookie.com/embed/${clip.videoId}?start=${clip.start}&end=${clip.end}&autoplay=1&playsinline=1&rel=0`}
        allow="autoplay; encrypted-media; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    ) : (
      <button className="ls-clip ls-poster" onClick={() => setPlaying(true)}>
        <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
          <path d="M6 3 L21 12 L6 21 Z" fill="currentColor" />
        </svg>
        <span>
          Play {clip.end - clip.start} seconds, {stamp(clip.start)} to {stamp(clip.end)}
        </span>
      </button>
    )
  ) : (
    <div className="ls-clip ls-poster" data-slot="clip">
      <Tag>Clip slot · no verified clip</Tag>
    </div>
  )
  return (
    <Station
      focusKey="clip"
      eyebrow={clip ? `${clip.who}, ${clip.title}` : undefined}
      title="The square, checked before the piece lands."
      board={<div className="course-stage ls-stage ls-screen">{frame}</div>}
      actions={
        <button className="course-btn course-btn-primary" data-main onClick={onNext}>
          Next
        </button>
      }
    >
      {clip ? (
        <>
          <p className="ls-say">{clip.listen}</p>
          <p className="ls-quiet">
            <Tag>Dev only</Tag> {clip.checked}{' '}
            <a className="ls-link ls-tap" href={`https://www.youtube.com/watch?v=${clip.videoId}&t=${clip.start}s`} target="_blank" rel="noopener noreferrer">
              Open on YouTube
            </a>
          </p>
        </>
      ) : null}
    </Station>
  )
}

type CoachPhase =
  | { name: 'playing' }
  | { name: 'asking' }
  | { name: 'busy'; action: 'stop' | 'next' }
  | { name: 'answer'; answer: CoachAnswer }
  | { name: 'found'; answer: CoachAnswer; option: CaptureOption; shown: boolean }
  | { name: 'error'; message: string; retry: () => void }

type At = { fen: string; lastMove: { from: string; to: string } | null }

function CoachBeat({ start, checkUrl, onNext, dev }: { dev: boolean; start: CoachStart; checkUrl: string; onNext: () => void }) {
  const [at, setAt] = useState<At>({ fen: start.fen, lastMove: null })
  const [pending, setPending] = useState<CoachMove | null>(null)
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState<CoachPhase>({ name: 'playing' })
  const [run, setRun] = useState(0)
  const [stage, setStage] = useState<Stage>('moving')
  const timers = useRef<number[]>([])
  const skip = useRef<(() => void) | null>(null)

  const playSegment = useCallback((seg: CoachSegment, from: At) => {
    timers.current.forEach(t => clearTimeout(t))
    timers.current = []
    setPhase({ name: 'playing' })
    setPending(null)
    setAt(from)
    const gap = prefersReducedMotion() ? 0 : 700
    const steps = seg.replies.map(m => ({ fen: m.fen, lastMove: { from: m.from, to: m.to } }))
    const jump = () => {
      timers.current.forEach(t => clearTimeout(t))
      timers.current = []
      skip.current = null
      setAt(steps[steps.length - 1] ?? from)
      if (!seg.pending) return
      setPending(seg.pending)
      setStep(seg.step)
      setPhase({ name: 'asking' })
    }
    if (!gap) return jump()
    skip.current = jump
    const first = seg === start ? 2000 : gap
    steps.forEach((x, i) => timers.current.push(window.setTimeout(() => setAt(x), first + gap * i)))
    timers.current.push(window.setTimeout(jump, first + gap * steps.length))
  }, [start])

  useEffect(() => {
    playSegment(start, { fen: start.fen, lastMove: null })
    const all = timers
    return () => all.current.forEach(t => clearTimeout(t))
  }, [start, playSegment, run])
  useEffect(() => onReducedMotion(() => skip.current?.()), [])

  const decide = async (action: 'stop' | 'next') => {
    setPhase({ name: 'busy', action })
    const r = await post<CoachAnswer>(checkUrl, { kind: 'coach', step, action })
    if (!r.ok) return setPhase({ name: 'error', message: r.message, retry: () => decide(action) })
    setStage('moving')
    setPhase({ name: 'answer', answer: r.data })
  }

  const student = start.student
  const studentName = sideName(student)
  const stand = dev ? (
    <p className="ls-quiet">
      <Tag>Dev</Tag> The game is a stand-in from the fixtures.
    </p>
  ) : null

  if (phase.name === 'answer' && phase.answer.task) {
    const a = phase.answer
    return (
      <FindStation
        task={a.task!}
        orientation={student}
        eyebrow={`Play ${sideName(other(student))}'s answer if it lands on ${a.task!.square}.`}
        title={`Good stop. Take the ${a.task!.piece}.`}
        focusKey={`coach-task-${run}-${step}`}
        lastMove={null}
        onFound={(option, shown) => setPhase({ name: 'found', answer: a, option, shown })}
      >
        {stand}
      </FindStation>
    )
  }
  if (phase.name === 'found') {
    const task = phase.answer.task!
    return (
      <TakenStation
        task={task}
        option={phase.option}
        orientation={student}
        title={phase.shown ? `The ${task.piece} was hanging.` : 'Found it.'}
        focusKey={`coach-found-${run}`}
        actions={
          <>
            <button className="course-btn course-btn-primary" data-main onClick={onNext}>
              Next
            </button>
            <button className="course-btn" onClick={() => setRun(r => r + 1)}>
              Watch again
            </button>
          </>
        }
      />
    )
  }
  if (phase.name === 'answer') {
    const a = phase.answer
    const missed = a.verdict === 'missed'
    const piece = PIECES[lifted(a.move.fen, a.move.to)?.piece ?? 'p']
    const done = stage === 'done'
    const landed = { fen: a.move.fen, lastMove: { from: a.move.from, to: a.move.to } }
    const shapes: BoardShape[] = []
    if (missed) shapes.push({ orig: a.move.from, dest: a.move.to, brush: 'mistake' })
    if (missed && a.reply) shapes.push({ orig: a.reply.from, dest: a.reply.to, brush: 'unchecked' })
    if (!missed && a.capture) shapes.push({ orig: a.capture.from, dest: a.capture.to, brush: 'unchecked' })
    if (!missed && a.recapture) shapes.push({ orig: a.recapture.from, dest: a.recapture.to, brush: 'alsoHeld' })
    if (!missed && !a.capture) shapes.push({ orig: a.move.to, brush: 'held' })
    return (
      <Station
        focusKey={`coach-answer-${run}-${step}-${done}`}
        title={!done ? `${a.move.san}.` : missed ? `They took the ${piece}.` : a.verdict === 'fine' ? (a.capture ? 'They can take, and it wins nothing.' : `The ${piece} can't be taken.`) : 'Nothing to stop.'}
        playing={!done}
        board={
          <PlayBoard
            start={landed}
            landed
            frames={missed && a.reply ? [{ fen: a.reply.fen, lastMove: { from: a.reply.from, to: a.reply.to } }] : []}
            look={[a.move.to, ...a.takers]}
            orientation={student}
            shapes={shapes}
            label={`${a.move.san}. ${a.sentence}`}
            onStage={setStage}
          />
        }
        actions={
          missed ? (
            <>
              <button className="course-btn course-btn-primary" data-main onClick={() => setPhase({ name: 'asking' })}>
                Try {a.move.san} again
              </button>
              <button className="course-btn" onClick={onNext}>
                Skip
              </button>
            </>
          ) : (
            <button className="course-btn course-btn-primary" data-main onClick={() => a.next && playSegment(a.next, landed)}>
              Play on
            </button>
          )
        }
      >
        <TheCheck who={stage === 'moving' ? null : a.who} wins={done ? a.wins : null} />
        {stand}
      </Station>
    )
  }

  const held = pending ? lifted(at.fen, pending.from) : null
  const busy = phase.name === 'busy'
  const name = PIECES[held?.piece ?? 'p']
  return (
    <Station
      focusKey={`coach-${run}`}
      title={pending ? 'Would you stop this?' : 'You are the coach.'}
      eyebrow={pending ? `Your student is about to put the ${name} on ${pending.to}.` : `${studentName} is your student.`}
      refocus={phase.name === 'playing'}
      board={
        <div className="course-stage ls-stage">
          <p className="course-sr">{boardText(at.fen)}</p>
          <Board
            fen={held ? held.fen : at.fen}
            color={student}
            lastMove={at.lastMove}
            label={pending ? `${studentName} is about to play ${pending.san}.` : 'The game.'}
          />
          {pending && held ? <Hand key={pending.san} role={name} color={held.color} from={pending.from} to={pending.to} side={student} down={busy && phase.action === 'next'} /> : null}
        </div>
      }
      actions={
        phase.name === 'error' ? (
          <ErrorLine message={phase.message} onRetry={phase.retry} />
        ) : pending ? (
          <>
            <button className="course-btn ls-choice" aria-disabled={busy || undefined} onClick={() => !busy && decide('stop')}>
              Stop it
            </button>
            <button className="course-btn ls-choice" aria-disabled={busy || undefined} onClick={() => !busy && decide('next')}>
              Let it go
            </button>
          </>
        ) : null
      }
    >
      <TheCheck />
      <p className="course-sr" role="status">{pending ? `${studentName} is about to play ${pending.san}.` : ''}</p>
      {stand}
    </Station>
  )
}

function TryBeat({
  position,
  help,
  checkUrl,
  onAnswer,
  onNext,
  focusKey,
}: {
  position: TryPosition
  help: Help | null
  checkUrl: string
  onAnswer: (position: TryPosition, a: LandingAnswer) => void
  onNext: () => void
  focusKey: string
}) {
  type Phase = { name: 'board' } | { name: 'busy' } | { name: 'error'; message: string } | { name: 'held'; answer: LandingAnswer } | { name: 'stopped' | 'warned' | 'result'; answer: LandingAnswer; asked?: 'found' | 'told' }
  const [phase, setPhase] = useState<Phase>({ name: 'board' })
  const [warned, setWarned] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [stage, setStage] = useState<Stage>('moving')
  const landed = stage === 'done'

  const commit = useCallback(
    async (uci: string | null) => {
      setPhase({ name: 'busy' })
      const r = await post<LandingAnswer>(checkUrl, { kind: 'try', ref: position.ref, move: uci })
      if (!r.ok) return setPhase({ name: 'error', message: r.message })
      onAnswer(position, r.data)
      const next = fadeOutcome(help ?? 'none', r.data.yours, warned)
      setStage('moving')
      if (asks(help, r.data.yours)) return setPhase({ name: 'held', answer: r.data })
      setPhase({ name: next === 'stop' ? 'stopped' : next === 'warn' ? 'warned' : 'result', answer: r.data })
    },
    [checkUrl, position, help, warned, onAnswer]
  )

  const takeBack = () => {
    setAttempt(a => a + 1)
    setPhase({ name: 'board' })
  }

  const eyebrow = help === 'warn' && warned ? 'That was your warning.' : help ? HELP_LABEL[help] : undefined
  const asked = help === 'stop' || help === 'warn'
  if (phase.name === 'board' || phase.name === 'busy' || phase.name === 'error') {
    return (
      <DrawStation
        focusKey={`${focusKey}-${attempt}`}
        resetKey={attempt}
        eyebrow={eyebrow}
        title="Your move."
        fen={position.fen}
        orientation={position.color}
        movingSide={position.color}
        lastMove={attempt ? null : position.lastMove}
        busy={phase.name === 'busy'}
        error={phase.name === 'error' ? phase.message : null}
        onCommit={commit}
        showMe
      >
        {asked ? <TheCheck /> : null}
      </DrawStation>
    )
  }

  const a = phase.answer
  const v = a.yours ?? a.game
  if (phase.name === 'held') {
    return (
      <HeldStation
        key={attempt}
        v={v}
        position={position}
        eyebrow={eyebrow}
        focusKey={`${focusKey}-held-${attempt}`}
        onAnswer={found => setPhase({ name: fadeOutcome('stop', v, warned) === 'stop' ? 'stopped' : 'result', answer: a, asked: found ? 'found' : 'told' })}
      />
    )
  }
  if (phase.name === 'stopped' || phase.name === 'warned') {
    const target = v.landing === 'loose' ? v.capture! : v.elsewhere!.capture
    const stopped = phase.name === 'stopped'
    const hangs = v.landing === 'loose'
    const found = stopped && hangs && phase.asked === 'found'
    return (
      <Station
        focusKey={`${focusKey}-${phase.name}-${attempt}-${landed}`}
        title={found ? 'Found it.' : !landed ? `${v.san}.` : stopped && hangs ? 'They can take it.' : warning(v)}
        playing={!landed}
        board={
          <PlayBoard
            start={phase.asked ? outcomeFrames(v)[0] : toFrame(position)}
            landed={Boolean(phase.asked)}
            frames={phase.asked ? [] : [outcomeFrames(v)[0]]}
            look={found ? undefined : stopped && hangs ? [v.to, ...v.takers] : [target.to]}
            orientation={position.color}
            shapes={stopped ? [{ orig: target.from, dest: target.to, brush: 'unchecked' }] : [{ orig: target.to, brush: 'mistake' }]}
            label={`${v.san}. ${stopped ? (hangs ? v.sentence : v.elsewhere!.sentence) : warning(v)}`}
            onStage={setStage}
          />
        }
        actions={
          <>
            <button
              className="course-btn course-btn-primary"
              data-main
              onClick={() => {
                if (!stopped) setWarned(true)
                takeBack()
              }}
            >
              Take it back
            </button>
            {!stopped ? (
              <button
                className="course-btn"
                onClick={() => {
                  setWarned(true)
                  setPhase({ name: 'result', answer: a })
                }}
              >
                Play it anyway
              </button>
            ) : null}
          </>
        }
      >
        {v.who && hangs ? <TheCheck who={found || (stopped && stage !== 'moving') ? v.who : null} wins={stopped && landed ? v.wins : null} /> : null}
        {landed && stopped && !hangs ? <p className="ls-say ls-in">{v.elsewhere!.sentence}</p> : null}
      </Station>
    )
  }

  const g = a.game
  const isGame = !a.yours || sameMove(a.yours, g)
  const told = !a.yours || attempt > 0
  const safe = isGame && a.safe.length ? (told ? `They couldn't win the ${g.piece} at once on ${listed(a.safe, 'or')}.` : roomFor(g.piece, a.safe.length)) : ''
  return (
    <OutcomeStation
      key={`result-${attempt}`}
      v={v}
      held={phase.name === 'result' && Boolean(phase.asked)}
      position={position}
      names={safe}
      focusKey={`${focusKey}-result-${attempt}`}
      actions={
        <>
          <button className="course-btn course-btn-primary" data-main onClick={onNext}>
            Next
          </button>
          {leaves(v) || (help && help !== 'none') ? (
            <button className="course-btn" onClick={takeBack}>
              {!a.yours ? 'Try a move' : leaves(v) ? 'Take it back' : 'Try another move'}
            </button>
          ) : null}
        </>
      }
    >
      <p className="ls-say">
        {isGame
          ? `That is what you played, ${g.moveNumber}${g.san}. ${safe}`.trim()
          : `In the game you played ${g.moveNumber}${g.san}, ${a.reply ? `and it lost ${lost(g)}` : `and left your ${g.landing === 'loose' ? g.piece : g.elsewhere?.piece ?? g.piece} where they could take it`}.`}
      </p>
    </OutcomeStation>
  )
}

export function HeldStation({ v, position, eyebrow, focusKey, onAnswer }: { v: LandingView; position: TryPosition; eyebrow?: ReactNode; focusKey: string; onAnswer: (found: boolean) => void }) {
  const [off, setOff] = useState<string[]>([])
  const held = lifted(position.fen, v.from)!
  const theirs = useMemo(() => piecesOf(v.fen, other(position.color)), [v.fen, position.color])
  const wrong = off[off.length - 1]
  return (
    <Station
      focusKey={focusKey}
      eyebrow={eyebrow}
      title="Who can take it there?"
      board={
        <div className="course-stage ls-stage">
          <p className="course-sr">{boardText(held.fen)}</p>
          <Board fen={held.fen} color={position.color} lastMove={null} label={`Your ${v.piece} is held over ${v.to}.`} />
          <PickPieces
            pieces={theirs.map(x => ({ square: x.square, name: PIECES[x.piece] }))}
            side={position.color}
            off={off}
            onPick={sq => (namesTaker(v, sq) ? onAnswer(true) : setOff(all => [...all, sq]))}
          />
          <Hand role={v.piece} color={position.color} from={v.from} to={v.to} side={position.color} down={false} />
        </div>
      }
      actions={
        <button className="course-btn" onClick={() => onAnswer(namesTaker(v, null))}>
          Nothing can
        </button>
      }
    >
      <p className="ls-say">Tap the piece that can take your {v.piece} on {v.to}.</p>
      <p className="ls-say ls-feedback" role="status">
        {wrong ? `The ${PIECES[theirs.find(x => x.square === wrong)!.piece]} on ${wrong} can't.` : null}
      </p>
    </Station>
  )
}

function DepartBeat({ squares, sampleReview, backHref, practiceHref, onRestart }: { squares: LessonSquare[]; sampleReview?: string; backHref: string; practiceHref?: string; onRestart: () => void }) {
  return (
    <div className="ls-depart">
      <div className="ls-depart-words">
        <DepartTitle />
        <ul className="ls-ask">
          <li>Who can take it there?</li>
          <li>What do they win?</li>
        </ul>
        <div className="course-actions ls-next">
          {practiceHref ? (
            <a className="course-btn course-btn-primary" data-main href={practiceHref}>
              Practice on your games
            </a>
          ) : (
            <a className="course-btn course-btn-primary" data-main href={backHref}>
              Back to your path
            </a>
          )}
          <button className="course-btn course-btn-quiet ls-again" onClick={onRestart}>
            Start over
          </button>
        </div>
        {sampleReview ? (
          <p className="ls-quiet" data-slot="review">
            <Tag>Dev</Tag>{' '}
            <a className="ls-link ls-tap" href={sampleReview}>
              See five games checked
            </a>
          </p>
        ) : null}
      </div>
      {squares.length ? <LessonSquares squares={squares} /> : null}
    </div>
  )
}

function DepartTitle() {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => h.current?.focus({ preventScroll: true }), [])
  return (
    <h1 ref={h} tabIndex={-1} className="ls-depart-title">
      Ask both before you let go.
    </h1>
  )
}

export default function LandingSquareStudy({
  lesson,
  checkUrl,
  clip,
  dev = false,
  sampleReview,
  backHref = '/course',
  chapterHref,
}: {
  lesson: LandingLesson
  checkUrl: string
  clip?: VerifiedClip | null
  dev?: boolean
  sampleReview?: string
  backHref?: string
  chapterHref?: string
}) {
  const beats: Beat[] = ['open', ...(clip !== undefined ? (['clip'] as Beat[]) : []), 'coach', 'fade', 'fresh', 'depart']
  const [beat, setBeat] = useState<Beat>('open')
  const [answers, setAnswers] = useState<Record<string, LessonSquare>>({})
  const [fade, setFade] = useState(0)
  const [round, setRound] = useState(0)
  const next = () => {
    const i = beats.indexOf(beat)
    setBeat(beats[Math.min(beats.length - 1, i + 1)])
    window.scrollTo({ top: 0 })
  }
  const restart = () => {
    setAnswers({})
    setFade(0)
    setRound(r => r + 1)
    setBeat('open')
  }
  const keep = useCallback((position: TryPosition, a: LandingAnswer) => {
    const y = a.yours
    setAnswers(all => ({
      ...all,
      [position.fen]: {
        fen: position.fen,
        orientation: position.color,
        label: `${a.game.moveNumber}${a.game.san}`,
        played: { from: a.game.from, to: a.game.to },
        takers: a.game.takers,
        held: y && stood(y) ? { from: y.from, to: y.to, san: y.san } : (all[position.fen]?.held ?? null),
      },
    }))
  }, [])
  const positions = [lesson.opener, ...lesson.fading, lesson.fresh]
  const at = beats.indexOf(beat)
  const slug = chapterHref?.split('/').pop()
  useEffect(() => {
    if (slug) reachStep(slug, beat === 'depart' ? 2 : 1)
  }, [slug, beat])
  const helps: Help[] = ['stop', 'warn', 'none']

  let content: ReactNode
  if (beat === 'open') content = <OpenBeat position={lesson.opener} checkUrl={checkUrl} onAnswer={keep} onNext={next} />
  else if (beat === 'clip') content = <ClipBeat clip={clip ?? null} onNext={next} />
  else if (beat === 'coach') content = <CoachBeat start={lesson.coach} checkUrl={checkUrl} onNext={next} dev={dev} />
  else if (beat === 'fade') {
    content = (
      <TryBeat
        key={`fade-${fade}`}
        focusKey={`fade-${fade}`}
        position={lesson.fading[fade]}
        help={helps[fade]}
        checkUrl={checkUrl}
        onAnswer={keep}
        onNext={() => {
          if (fade < lesson.fading.length - 1) setFade(fade + 1)
          else next()
          window.scrollTo({ top: 0 })
        }}
      />
    )
  } else if (beat === 'fresh') content = <TryBeat key="fresh" focusKey="fresh" position={lesson.fresh} help={null} checkUrl={checkUrl} onAnswer={keep} onNext={next} />
  else content = <DepartBeat squares={positions.flatMap(p => answers[p.fen] ?? [])} sampleReview={sampleReview} backHref={backHref} practiceHref={chapterHref && `${chapterHref}?step=practice`} onRestart={restart} />

  return (
    <div className="course-root ls-root" key={round}>
      <Track
        label="Chapter steps"
        steps={CHAPTER_STEPS.map(x => x.label)}
        at={1}
        back={backHref}
        within={(at + 1 + (at > beats.indexOf('fade') ? lesson.fading.length - 1 : fade)) / (beats.length + lesson.fading.length - 1)}
        onGo={chapterHref ? i => i !== 1 && window.location.assign(`${chapterHref}?step=${CHAPTER_STEPS[i].key}`) : undefined}
      />
      {content}
    </div>
  )
}
