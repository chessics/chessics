'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { ChapterSteps } from '@/lib/course/steps'
import type { CourseAnswer } from '@/lib/course/answer'
import { practiceStep, sendProgress, UNSAVED_START, type PracticeState, type ProgressTarget } from '@/lib/course/progress-step'
import { takeFocusIfLost } from '@/components/training/focus'
import CourseTry from './CourseTry'
import { Board, caption, GamesStrip, plural } from './shared'
import './course.css'

const STEPS = ['See it', 'Learn it', 'Practice', 'Prove it'] as const

export default function ChapterStudy({
  steps,
  games,
  checkUrl,
  base = '/course',
  progress,
}: {
  steps: ChapterSteps
  games: number
  checkUrl: string
  base?: string
  progress?: ProgressTarget
}) {
  const [step, setStep] = useState(0)
  const practice = useRef<PracticeState>({ sawPractice: false, recorded: false })
  const [unsaved, setUnsaved] = useState(false)
  const [live, setLive] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  const go = (to: number) => {
    if (to < 0 || to > 3) return
    const next = practiceStep(practice.current, to, !!progress)
    practice.current = next.state
    if (next.record && progress) {
      void sendProgress(fetch, progress, steps.key).then(ok => {
        setUnsaved(!ok)
        if (!ok) practice.current = { ...practice.current, recorded: false }
      })
    }
    setStep(to)
    setLive(`Step ${to + 1} of 4: ${STEPS[to]}`)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
    window.scrollTo({ top: 0 })
  }

  const title = (
    <>
      <p className="course-panel-title">
        Chapter {steps.n} · {steps.title} · step {step + 1} of 4
      </p>
      <div className="course-eyebrow">{STEPS[step]}</div>
    </>
  )
  const nav = (
    <div className="course-nav">
      {step > 0 ? (
        <button className="course-btn course-btn-quiet" onClick={() => go(step - 1)}>
          Back
        </button>
      ) : (
        <span />
      )}
      {step < 3 ? (
        <button className="course-btn course-btn-primary" onClick={() => go(step + 1)}>
          Next: {STEPS[step + 1]}
        </button>
      ) : (
        <Link className="course-btn course-btn-primary" href={base}>
          Back to your path
        </Link>
      )}
    </div>
  )

  return (
    <div className="course-root" data-testid="chapter-study">
      <p className="course-sr" role="status">
        {live}
      </p>
      <div className="course-topbar course-rise" style={{ ['--i' as string]: 0 }}>
        <Link className="course-btn course-btn-quiet" href={base}>
          ← Your path
        </Link>
        <nav aria-label="Chapter steps">
          <ol className="course-stepper">
            {STEPS.map((label, k) => (
              <li key={label}>
                <button className={k < step ? 'is-done' : undefined} aria-current={k === step ? 'step' : undefined} onClick={() => go(k)}>
                  <span>
                    <b>{k + 1}</b>
                    <span className="course-lab">{label}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      {step === 0 && <SeeIt steps={steps} title={title} nav={nav} heading={heading} />}
      {step === 1 && <LearnIt key="learn" steps={steps} title={title} nav={nav} heading={heading} checkUrl={checkUrl} />}
      {step === 2 && <Practice steps={steps} title={title} nav={nav} heading={heading} checkUrl={checkUrl} />}
      {step === 3 && <ProveIt steps={steps} games={games} title={title} nav={nav} heading={heading} unsaved={unsaved} />}
    </div>
  )
}

type StepProps = { steps: ChapterSteps; title: React.ReactNode; nav: React.ReactNode; heading: React.RefObject<HTMLHeadingElement> }

function SeeIt({ steps, title, nav, heading }: StepProps) {
  const [k, setK] = useState(0)
  const b = steps.seeIt[k]
  return (
    <div className="course-table">
      <div className="course-stage course-rise" style={{ ['--i' as string]: 1 }}>
        {b ? (
          <>
            <Board
              fen={b.fen}
              color={b.color}
              lift
              lastMove={b.lastMove}
              shapes={[{ orig: b.from, dest: b.to, brush: 'mistake' }]}
              label={`Position before ${b.moveNumber}${b.san}, from ${b.color}'s side. The arrow is your move.`}
            />
            {steps.seeIt.length > 1 && (
              <div className="course-thumbs" role="group" aria-label="Your positions">
                {steps.seeIt.map((x, i) => (
                  <button key={`${x.gameId}:${x.ply}`} aria-pressed={i === k} aria-label={`${x.moveNumber}${x.san}`} onClick={() => setK(i)}>
                    <Board fen={x.fen} color={x.color} coordinates={false} shapes={[{ orig: x.from, dest: x.to, brush: 'mistake' }]} label="" />
                  </button>
                ))}
              </div>
            )}
            <div className="course-cap">{caption(b)}</div>
          </>
        ) : null}
      </div>
      <section className="course-panel course-slide" aria-labelledby="course-step-h">
        {title}
        <h1 id="course-step-h" ref={heading} tabIndex={-1}>
          {steps.seeIt.length === 1 ? 'Here it is in your games.' : `${countWord(steps.seeIt.length)} of your games.`}
        </h1>
        <p className="course-say">
          {steps.short} The arrow is the move you played.{steps.seeIt.length > 1 ? ' Pick any board to look closer.' : ''}
        </p>
        <div className="course-key">
          <span>
            <i className="is-played" />
            Your move
          </span>
          <span>
            {steps.seeIt.length} of {steps.total} shown
          </span>
        </div>
        {nav}
      </section>
    </div>
  )
}

function countWord(n: number): string {
  return ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][n] ?? String(n)
}

function Reveal({ answer }: { answer: CourseAnswer }) {
  return (
    <div className="course-slide">
      {answer.yours && <p style={{ margin: '14px 0 6px' }}>{answer.yours.sentence}</p>}
      <p className="course-muted" style={{ margin: 0 }}>
        In the game you played {answer.game.moveNumber}
        {answer.game.san}. {answer.game.sentence}
      </p>
      <div className="course-key">
        <span>
          <i className="is-played" />
          Your game move
        </span>
        {answer.yours && !(answer.yours.from === answer.game.from && answer.yours.to === answer.game.to) && (
          <span>
            <i className="is-drawn" />
            The move you drew
          </span>
        )}
      </div>
    </div>
  )
}

function LearnIt({ steps, title, nav, heading, checkUrl }: StepProps & { checkUrl: string }) {
  const [revealed, setRevealed] = useState(0)
  useEffect(() => {
    if (revealed > 0) takeFocusIfLost(heading.current, document.activeElement, document)
  }, [revealed, heading])
  const t = steps.tryFirst
  if (!t) return <NoTryYet rule={steps.rule} title={title} nav={nav} heading={heading} />
  return (
    <CourseTry position={t} checkUrl={checkUrl} onReveal={() => setRevealed(r => r + 1)}>
      {({ answering, answer, controls }) => (
        <div className="course-slide">
          {title}
          <h1 id="course-step-h" ref={heading} tabIndex={-1}>
            Try one of your positions first.
          </h1>
          {answering || !answer ? (
            <>
              <p className="course-say">The rule comes after you answer. {t.color === 'white' ? 'White' : 'Black'} to play.</p>
              <p className="course-yourmove">Your move.</p>
              {controls}
            </>
          ) : (
            <div className="course-rulecard course-slide">
              <div className="course-eyebrow">The rule</div>
              <div className="course-rule">{answer.rule}</div>
              <Reveal answer={answer} />
            </div>
          )}
          {nav}
        </div>
      )}
    </CourseTry>
  )
}

export function NoTryYet({ rule, title, nav, heading }: Pick<StepProps, 'title' | 'nav' | 'heading'> & { rule: string }) {
  return (
    <div className="course-table">
      <div className="course-stage" />
      <section className="course-panel course-slide" aria-labelledby="course-step-h">
        {title}
        <h1 id="course-step-h" ref={heading} tabIndex={-1}>
          No position to try here yet.
        </h1>
        <p className="course-say">Your reports already show the boards from this chapter&apos;s games.</p>
        <div className="course-rulecard">
          <div className="course-eyebrow">The rule</div>
          <div className="course-rule">{rule}</div>
        </div>
        {nav}
      </section>
    </div>
  )
}

function Practice({ steps, title, nav, heading, checkUrl }: StepProps & { checkUrl: string }) {
  const [i, setI] = useState(0)
  const [revealed, setRevealed] = useState(0)
  useEffect(() => {
    if (i > 0 || revealed > 0) takeFocusIfLost(heading.current, document.activeElement, document)
  }, [i, revealed, heading])
  const p = steps.practice[i]
  if (!p) {
    return (
      <div className="course-table">
        <div className="course-stage" />
        <section className="course-panel course-slide" aria-labelledby="course-step-h">
          {title}
          <h1 id="course-step-h" ref={heading} tabIndex={-1}>
            {steps.practice.length ? 'That was every position here.' : 'No more positions in this chapter yet.'}
          </h1>
          <p className="course-say">
            Your mixed set, with positions from every habit, is in <Link href="/train">Train</Link>.
          </p>
          {nav}
        </section>
      </div>
    )
  }
  return (
    <CourseTry key={p.ref} position={p} checkUrl={checkUrl} onReveal={() => setRevealed(r => r + 1)}>
      {({ answering, answer, controls }) => (
        <div className="course-slide">
          {title}
          <h1 id="course-step-h" ref={heading} tabIndex={-1}>
            More of your positions.
          </h1>
          <p className="course-say">Each one is from your games, where this came up. {p.color === 'white' ? 'White' : 'Black'} to play.</p>
          {answering || !answer ? (
            <>
              <p className="course-yourmove">Your move.</p>
              {controls}
            </>
          ) : (
            <>
              <Reveal answer={answer} />
              <div className="course-actions" style={{ marginTop: 16 }}>
                <button className="course-btn course-btn-primary" onClick={() => setI(i + 1)}>
                  Next position
                </button>
              </div>
            </>
          )}
          {nav}
        </div>
      )}
    </CourseTry>
  )
}

function ProveIt({ steps, games, title, nav, heading, unsaved }: StepProps & { games: number; unsaved: boolean }) {
  const test = steps.proof.status === 'before'
  const body = steps.proof.message.replace(/^Your test\. /, '')
  const cut = body.indexOf(' Before this chapter')
  const rule = cut >= 0 ? body.slice(0, cut) : body
  const before = cut >= 0 ? body.slice(cut + 1) : ''
  return (
    <div className="course-table">
      <div className="course-stage course-rise" style={{ ['--i' as string]: 1 }}>
        <div className="course-bigtally course-num">{steps.games}</div>
        <p className="course-muted" style={{ margin: '6px 0 16px' }}>
          of your {plural(games, 'analysed game')} had it.
        </p>
        <GamesStrip timeline={steps.timeline} />
      </div>
      <section className="course-panel course-slide" aria-labelledby="course-step-h">
        {title}
        <h1 id="course-step-h" ref={heading} tabIndex={-1}>
          Then your real games decide.
        </h1>
        <p className="course-say">Prove it counts this in your next analysed games. Imported games are analysed when you choose them in Games.</p>
        {test ? (
          <>
            <div className="course-eyebrow">Your test</div>
            <div className="course-test">{rule}</div>
            {before && <div className="course-muted">{before}</div>}
          </>
        ) : (
          <p>{steps.proof.message}</p>
        )}
        {unsaved && (
          <p className="course-muted" role="status">
            {UNSAVED_START}
          </p>
        )}
        {nav}
      </section>
    </div>
  )
}
