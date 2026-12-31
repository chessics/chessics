'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { CHAPTER_STEPS } from '@/lib/course/steps-names'
import type { ChapterSteps, ProofShown, TryPosition } from '@/lib/course/steps'
import type { CheckedMove, CourseAnswer } from '@/lib/course/answer'
import { framesOf } from '@/lib/course/landing-flow'
import type { NextChapter } from '@/lib/course/pages'
import type { PathBoard } from '@/lib/course/path-boards'
import { reachStep } from '@/lib/course/place'
import { practiceStep, sendProgress, UNSAVED_START, type PracticeState, type ProgressTarget } from '@/lib/course/progress-step'
import { scrollBehavior } from '@/lib/motion'
import { GameRows, GameStage } from './GameBoards'
import { FinishPractice, FinishProve, Learned, PracticeDone, Waiting, type Sitting } from './Finish'
import { Analyze, MoreGames, NextDoor, NextPanel, Panel, ruleOf, useSeen } from './Kept'
import { Board, GamesStrip, Plays, plural } from './shared'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import { DrawStation, PlayBoard, post, Station, Track, type Stage } from './Station'
import './chapter.css'

const STEPS = CHAPTER_STEPS.map(s => s.label)

export default function ChapterStudy({
  steps,
  games,
  checkUrl,
  base = '/course',
  progress,
  lesson,
  at: asked = 0,
  finishUrl,
  next = null,
}: {
  steps: ChapterSteps
  games: number
  checkUrl: string
  base?: string
  progress?: ProgressTarget
  lesson?: string
  at?: number
  finishUrl?: string
  next?: NextChapter | null
}) {
  const at = asked === 3 && steps.finish?.phase === 'practice' ? 2 : asked
  const [step, setStep] = useState(at)
  const [finish, setFinish] = useState(steps.finish)
  const sitting = useRef<Sitting>({ answered: new Set(), held: 0, kept: [] })
  const practice = useRef<PracticeState>({ sawPractice: at === 2, recorded: false })
  const [unsaved, setUnsaved] = useState(false)

  const record = (to: number) => {
    const next = practiceStep(practice.current, to, !!progress)
    practice.current = next.state
    if (next.record && progress) {
      void sendProgress(fetch, progress, steps.key).then(ok => {
        setUnsaved(!ok)
        if (!ok) practice.current = { ...practice.current, recorded: false }
      })
    }
  }

  const go = (to: number) => {
    if (to === 1 && lesson) return window.location.assign(lesson)
    record(to)
    setStep(to)
    window.scrollTo({ top: 0 })
  }

  const reach = (to: number) => {
    reachStep(steps.slug, to)
    record(to)
  }

  const forward = (to: number) => {
    reach(to)
    go(to)
  }

  return (
    <div className="course-root ls-root" data-testid="chapter-study">
      <Track label="Chapter steps" steps={STEPS} at={step} back={base} shut={finish?.phase === 'practice' ? { at: 3, until: 'after Practice' } : undefined} onGo={go} />
      {step === 0 && <SeeIt steps={steps} lesson={lesson} onNext={() => forward(1)} />}
      {step === 1 && (steps.tryFirst ? <Try key="learn" position={steps.tryFirst} checkUrl={checkUrl} hint withRule onNext={() => forward(2)} /> : <NoTryYet rule={steps.rule} board={steps.seeIt[steps.seeIt.length - 1]} theirs={steps.key === 'lastmove'} practice={finish ? finish.phase !== 'practice' || finish.boards.length > 0 : steps.practice.length > 0} onNext={() => forward(2)} />)}
      {finish && finishUrl ? (
        <>
          {step === 2 && finish.phase === 'practice' && (
            <FinishPractice
              steps={steps}
              finish={finish}
              url={finishUrl}
              sitting={sitting.current}
              next={next}
              base={base}
              onEnd={over => {
                setFinish(over)
                forward(3)
              }}
            />
          )}
          {step === 2 && finish.phase !== 'practice' && <PracticeDone steps={steps} finish={finish} next={next} base={base} onProve={() => go(3)} />}
          {step === 3 && finish.phase === 'check' && <FinishProve steps={steps} finish={finish} url={finishUrl} sitting={sitting.current} next={next} base={base} onEnd={setFinish} />}
          {step === 3 && finish.phase === 'waiting' && <Waiting steps={steps} finish={finish} next={next} base={base} />}
          {step === 3 && finish.phase === 'learned' && <Learned steps={steps} finish={finish} next={next} base={base} />}
        </>
      ) : null}
      {step === 2 && !finish && <Practice positions={steps.practice} steps={steps} checkUrl={checkUrl} habit={steps.habit} onEnd={() => reach(3)} onNext={() => forward(3)} />}
      {step === 3 && !finish && <ProveIt steps={steps} games={games} unsaved={unsaved} base={base} />}
    </div>
  )
}

export function Next({ onNext, children = 'Next' }: { onNext: () => void; children?: string }) {
  return (
    <button className="course-btn course-btn-primary" data-main onClick={onNext}>
      {children}
    </button>
  )
}

function SeeIt({ steps, lesson, onNext }: { steps: ChapterSteps; lesson?: string; onNext: () => void }) {
  const [k, setK] = useState(0)
  const [plays, setPlays] = useState(0)
  const board = useRef<HTMLDivElement>(null)
  const b = steps.seeIt[k]
  const show = (i: number) => {
    setK(i)
    setPlays(n => n + 1)
    board.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }
  return (
    <Station
      focusKey="see"
      title={steps.habit}
      eyebrow={`It happened ${steps.total === 1 ? 'once' : `${steps.total} times`}, in ${plural(steps.games, 'game')}.`}
      board={b ? <div ref={board}><GameStage board={b} plays={plays} /></div> : null}
      actions={
        lesson ? (
          <Link className="course-btn course-btn-primary" data-main href={lesson}>
            Start the lesson
          </Link>
        ) : (
          <Next onNext={onNext}>Try one</Next>
        )
      }
    >
      {b ? (
        <>
          <p className="ls-say ch-says" role="status">
            {b.threat?.sentence ?? `You played ${b.moveNumber}${b.san}.`}
          </p>
          <GameRows boards={steps.seeIt} at={k} onShow={show} />
        </>
      ) : null}
    </Station>
  )
}

const same = (a: CheckedMove, b: CheckedMove) => a.from === b.from && a.to === b.to && a.san === b.san

export function Try<A extends CourseAnswer>({ position, checkUrl, hint, withRule, foot, onAnswer, onNext }: { position: TryPosition; checkUrl: string; hint?: boolean; withRule?: boolean;  foot?: (a: A) => string | null; onAnswer?: (a: A) => void; onNext: () => void }) {
  const [answer, setAnswer] = useState<A | null>(null)
  const seenAt = useRef(0)
  useEffect(() => {
    if (!answer) seenAt.current = performance.now()
  }, [answer])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const commit = useCallback(
    async (move: string | null) => {
      setBusy(true)
      setError(null)
      const r = await post<A>(checkUrl, { ref: position.ref, move, ms: Math.round(performance.now() - seenAt.current) })
      setBusy(false)
      if (!r.ok) return setError(r.message)
      setAnswer(r.data)
      onAnswer?.(r.data)
    },
    [checkUrl, position.ref, onAnswer]
  )
  const eyebrow = `You are ${position.color === 'white' ? 'White' : 'Black'}. Move ${position.moveNumber.replace(/\.+$/, '')} of your game.`
  if (answer) {
    return (
      <Answered
        key={attempt}
        position={position}
        answer={answer}
        eyebrow={eyebrow}
        withRule={withRule}
        foot={attempt === 0 ? foot?.(answer) : null}
        onNext={onNext}
        onBack={() => {
          setAttempt(a => a + 1)
          setAnswer(null)
        }}
      />
    )
  }
  return (
    <DrawStation
      focusKey={`${position.ref}-${attempt}`}
      eyebrow={eyebrow}
      title="Your move."
      fen={position.fen}
      orientation={position.color}
      movingSide={position.color}
      lastMove={attempt ? null : position.lastMove}
      busy={busy}
      error={error}
      onCommit={commit}
      showMe
      hint={hint}
    />
  )
}

function Answered({ position, answer, eyebrow, withRule, foot, onNext, onBack }: { position: TryPosition; answer: CourseAnswer; eyebrow: string; withRule?: boolean; foot?: string | null; onNext: () => void; onBack: () => void }) {
  const { yours, game } = answer
  const both = yours !== null && !same(yours, game)
  const [shown, setShown] = useState<Shown>(both ? 'yours' : 'game')
  const [ply, setPly] = useState<number | null>(null)
  const [run, setRun] = useState(0)
  const [stage, setStage] = useState<Stage>('moving')
  const [read, setRead] = useState(false)
  const m = (shown === 'yours' ? yours : shown === 'better' ? yours?.why?.better : null) ?? game
  const line = m.why?.line.length ? [m.san, ...m.why.line] : null
  const frames = framesOf(position.fen, line ?? [m.san, m.reply?.san, m.then?.san].filter(s => s !== undefined))
  const start = { fen: position.fen, lastMove: position.lastMove }
  const at = ply ?? frames.length - 1
  const plain = answer.chapter === 'mate' && Boolean(game.reply) && (!yours || Boolean(yours.reply))
  const done = stage === 'done'
  const play = (which: Shown, one: number | null = null) => {
    setShown(which)
    setPly(one)
    setStage('moving')
    setRun(r => r + 1)
  }
  return (
    <Station
      focusKey={`answer-${read}`}
      eyebrow={eyebrow}
      title={done || ply !== null ? `${m.verdict}.` : `${m.san}.`}
      playing={!read}
      board={
        <PlayBoard
          key={run}
          start={ply ? frames[ply - 1] : start}
          frames={ply === null ? frames : [frames[ply]]}
          orientation={position.color}
          shapes={line ? [{ orig: frames[at].lastMove!.from, dest: frames[at].lastMove!.to, brush: at === 0 ? 'mistake' : 'unchecked' }] : m.reply && m.then ? [{ orig: m.reply.from, dest: m.reply.to, brush: 'unchecked' }, { orig: m.then.from, dest: m.then.to, brush: 'held' }] : m.reply ? [{ orig: m.from, dest: m.to, brush: 'mistake' }, { orig: m.reply.from, dest: m.reply.to, brush: 'unchecked' }] : []}
          text={m.reply ? '' : m.sentence}
          label={m.sentence}
          onStage={s => {
            setStage(s)
            if (s === 'done') setRead(true)
          }}
        />
      }
      actions={
        <>
          <Next onNext={onNext} />
          {!yours || m.repeats ? (
            <button className="course-btn" onClick={onBack}>
              {yours ? 'Take it back' : 'Try a move'}
            </button>
          ) : null}
        </>
      }
    >
      {read ? (
        <div className="ls-in">
          <p className={plain ? 'course-sr' : 'ls-say ch-says is-answer'} role="status">
            {m.sentence}
          </p>
          {m.note ? <p className="ls-say">{m.note}</p> : null}
          {line ? <Line fen={position.fen} sans={line} at={at} onPly={i => play(shown, i)} /> : null}
          {m.why ? <p className="ch-engine">{m.why.stands}</p> : null}
          {withRule ? <Rule text={answer.rule} /> : null}
          <Moves answer={answer} shown={shown} onPlay={play} />
          {foot ? <p className="ls-say">{foot}</p> : null}
          <FeedbackButton
            signedIn
            className="ls-link ls-report"
            about={() => ({
              board: { fen: position.fen, side: position.color, arrow: [m.from, m.to] },
              facts: [
                `Course, ${answer.chapter}, move ${position.moveNumber}`,
                `Drawn: ${yours?.san ?? 'nothing'}. In the game: ${game.san}.`,
                `The page said: ${[`${m.san}:`, `${m.verdict}.`, m.sentence, m.note].filter(Boolean).join(' ')}`,
              ],
            })}
          >
            Report a problem
          </FeedbackButton>
        </div>
      ) : null}
    </Station>
  )
}

export function Line({ fen, sans, at, onPly }: { fen: string; sans: readonly string[]; at: number; onPly: (i: number) => void }) {
  const [, turn, , , , full] = fen.split(' ')
  const first = Number(full) * 2 + (turn === 'b' ? 1 : 0)
  return (
    <ol className="ch-line" aria-label="What follows">
      {sans.map((san, i) => {
        const n = first + i
        return (
          <li key={i}>
            <button type="button" aria-pressed={i === at} onClick={() => onPly(i)}>
              {n % 2 === 0 ? `${n / 2}.` : i === 0 ? `${(n - 1) / 2}...` : ''}
              {san}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

type Shown = 'yours' | 'game' | 'better'
const ROWS: Record<Shown, string> = { yours: 'Your try', game: 'In the game', better: 'Better move' }

export function Moves({ answer: { yours, game }, shown, onPlay }: { answer: CourseAnswer; shown: Shown; onPlay: (which: Shown) => void }) {
  const both = yours !== null && !same(yours, game)
  const better = yours?.why?.better
  const rows: Shown[] = [...(both ? (['yours', 'game'] as const) : (['game'] as const)), ...(better ? (['better'] as const) : [])]
  return (
    <ul className="ch-moves" aria-label={both ? 'Both moves' : 'The move'}>
      {rows.map(which => {
        const x = which === 'yours' ? yours! : which === 'better' ? better! : game
        return (
          <li key={which}>
            <button type="button" aria-pressed={shown === which} onClick={() => onPlay(which)}>
              <span>
                <Plays />
                {which === 'game' && yours && !both ? 'As played' : ROWS[which]}
              </span>
              <b className={which === 'yours' ? undefined : which === 'game' && game.repeats ? 'is-played' : 'is-held'}>
                {game.moveNumber}
                {x.san}
              </b>
              <span className="ch-verdict">{x.reply && !x.then ? <><span className="course-sr">They play </span><b>{x.reply.san}</b></> : x.verdict}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Rule({ text }: { text: string }) {
  return (
    <dl className="ls-check ch-rule">
      <div>
        <dt>The rule</dt>
        <dd>{text}</dd>
      </div>
    </dl>
  )
}

export function NoTryYet({ rule, board, theirs = false, practice = true, onNext }: { rule: string;  board?: PathBoard;  theirs?: boolean;  practice?: boolean; onNext: () => void }) {
  const seen = useSeen(board, theirs)
  return (
    <Station focusKey="no-try" title={ruleOf({ rule })} eyebrow="The rule" board={seen.board} actions={practice ? <Next onNext={onNext}>Go to Practice</Next> : <ToTrain />}>
      {seen.words}
      {practice ? <Panel row={['Next: Practice', 'Positions from your own games.']} look=" is-extra" /> : null}
    </Station>
  )
}

const ToTrain = () => (
  <>
    <NextDoor next={null} base="" />
    <Analyze />
  </>
)

function NoPractice({ steps }: { steps: ChapterSteps }) {
  const seen = useSeen(steps.seeIt[0], steps.key === 'lastmove')
  return (
    <Station
      focusKey="no-practice"
      title="No positions to practice yet."
      eyebrow={
        <span className="ch-news">
          <MoreGames>to get some.</MoreGames>
        </span>
      }
      board={seen.board}
      actions={<ToTrain />}
    >
      {seen.words}
      <NextPanel next={null} base="" rule={ruleOf(steps)} />
    </Station>
  )
}

function Practice({ positions, steps, checkUrl, habit, onEnd, onNext }: { positions: TryPosition[];  steps: ChapterSteps; checkUrl: string; habit: string;  onEnd: () => void; onNext: () => void }) {
  const [i, setI] = useState(0)
  const [games, setGames] = useState<Record<string, CourseAnswer['game']>>({})
  const ref = positions[i]?.ref
  const keep = useCallback((a: CourseAnswer) => setGames(all => ({ ...all, [ref]: a.game })), [ref])
  if (i > 0 && i === positions.length) {
    return <PracticeEnd boards={positions.flatMap(p => (games[p.ref] ? [{ position: p, game: games[p.ref] }] : []))} habit={habit} onNext={onNext} />
  }
  const p = positions[i]
  if (!p) return <NoPractice steps={steps} />
  return (
    <Try
      key={p.ref}
      position={p}
      checkUrl={checkUrl}
      onAnswer={keep}
      onNext={() => {
        if (i === positions.length - 1) onEnd()
        setI(i + 1)
        window.scrollTo({ top: 0 })
      }}
    />
  )
}

export function PracticeEnd({ boards, habit, onNext }: { boards: Array<{ position: TryPosition; game: CourseAnswer['game'] }>; habit: string; onNext: () => void }) {
  return (
    <Station
      focusKey="practice-end"
      title="That was the last position."
      eyebrow={boards.length > 1 ? 'It went the same way in each game.' : 'This is how it went in your game.'}
      board={
        <ul className="ch-end" data-n={boards.length}>
          {boards.map(({ position: p, game: g }, i) => (
            <li key={p.ref} style={{ ['--i' as string]: i } as CSSProperties}>
              <div className="path-stage">
                <Board
                  fen={framesOf(p.fen, [g.san])[0]?.fen ?? p.fen}
                  color={p.color}
                  coordinates={false}
                  shapes={[{ orig: g.from, dest: g.to, brush: 'mistake' }, ...(g.reply ? [{ orig: g.reply.from, dest: g.reply.to, brush: 'unchecked' }] : [])]}
                  label={`Your game after ${g.moveNumber}${g.san}, from ${p.color}'s side. ${g.sentence}`}
                />
              </div>
              <p aria-hidden="true">
                <b className="is-played">
                  {g.moveNumber}
                  {g.san}
                </b>
                {g.reply ? <b>{g.reply.san}</b> : null}
              </p>
            </li>
          ))}
        </ul>
      }
      actions={<Next onNext={onNext}>On to your games</Next>}
    >
      <p className="ch-lead">{habit}</p>
    </Station>
  )
}

const MOST_GAMES = 80
const CHECK_EVERY = 10

export function ProveIt({ steps, games, unsaved, base }: { steps: ChapterSteps; games: number; unsaved: boolean; base: string }) {
  const { status, message, test } = steps.proof
  const rare = message.startsWith('This happened too rarely')
  const none = status === 'unavailable'
  const [head, ...rest] = message.split('. ').map((s, i, all) => (i < all.length - 1 ? `${s}.` : s))
  const said = none ? [message] : rest
  return (
    <Station
      focusKey="prove"
      title={test ? `At most ${plural(test.allowed, 'time')} in your next ${plural(test.games, 'game')}.` : rare ? 'Take this into your games.' : none ? 'No test yet.' : head}
      wide={!test}
      eyebrow={none ? `${steps.habit} It came up in ${steps.games} of your ${plural(games, 'analysed game')}${rare ? ', too few to set a test' : ''}.` : status === 'passed' ? steps.title : steps.habit}
      board={test ? <Test test={test} /> : <GamesStrip timeline={steps.timeline} />}
      actions={
        <Link className="course-btn course-btn-primary" data-main href={base}>
          Back to your path
        </Link>
      }
    >
      {test ? <WhatNext test={test} /> : rare ? <Rule text={steps.rule} /> : said.map((s, i) => (
        <p key={s} className={i ? 'ls-say' : 'ch-lead'}>
          {s}
        </p>
      ))}
      {test || rare || status === 'passed' || status === 'not-proven' ? null : (
        <p className="ls-quiet">
          Only analysed games count. Choose which in{' '}
          <Link className="ls-link ls-tap-in" href="/games">
            Games
          </Link>
          .
        </p>
      )}
      {unsaved && (
        <p className="ls-quiet" role="status">
          {UNSAVED_START}
        </p>
      )}
    </Station>
  )
}

type ProofTest = NonNullable<ProofShown['test']>

function Test({ test: { games, allowed, before } }: { test: ProofTest }) {
  const across = Math.max(before, allowed)
  return (
    <div className="ch-test" style={{ ['--n' as string]: across } as CSSProperties}>
      {([['Before', `About ${plural(before, 'time')}`, before], ['Next', `At most ${plural(allowed, 'time')}`, allowed]] as const).map(([name, times, marked]) => (
        <figure key={name} className={name === 'Next' ? 'is-next' : undefined}>
          <figcaption>
            <span>{name}</span>
            <b>{times}</b>
            <span>in {plural(games, 'game')}</span>
          </figcaption>
          <div className="ch-times" aria-hidden="true">
            {Array.from({ length: across }, (_, i) => (
              <i key={i} className={i < marked ? 'is-hit' : undefined} style={{ ['--i' as string]: i } as CSSProperties} />
            ))}
          </div>
        </figure>
      ))}
    </div>
  )
}

function WhatNext({ test: { games, allowed } }: { test: ProofTest }) {
  return (
    <dl className="ch-next">
      <div>
        <dt>{plural(games, 'game')}</dt>
        <dd>
          Play, then analyse them in{' '}
          <Link className="ls-link ls-tap-in" href="/games">
            Games
          </Link>
          .
        </dd>
      </div>
      <div>
        <dt>{allowed} or fewer</dt>
        <dd>You pass.</dd>
      </div>
      <div>
        <dt>{allowed + 1} or more</dt>
        <dd>{games + CHECK_EVERY <= MOST_GAMES ? `The count goes on, to ${MOST_GAMES} games at most.` : 'Not proven.'}</dd>
      </div>
    </dl>
  )
}
