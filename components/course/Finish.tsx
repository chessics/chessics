'use client'

import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { FinishAnswer } from '@/lib/course/finish-route'
import type { FinishShown } from '@/lib/course/finish'
import type { KeptBoard } from '@/lib/course/kept'
import type { NextChapter } from '@/lib/course/pages'
import type { ChapterSteps, TryPosition } from '@/lib/course/steps'
import { Next, Try } from './ChapterStudy'
import { Analyze, gotRight, keptNow, MoreGames, NextDoor, NextPanel, Panel, ruleOf, SetEnd } from './Kept'
import { SetLine, type SetSays } from './Station'

export interface Sitting {
  answered: Set<string>
  held: number
  kept: KeptBoard[]
}

const THREE_DAYS_MS = 72 * 60 * 60 * 1000
const inThreeDays = () => new Date(Date.now() + THREE_DAYS_MS).toISOString()

const never = () => () => undefined
const weekday = (at: string | null, timeZone?: string) => (at ? new Date(at).toLocaleDateString('en-GB', { weekday: 'long', timeZone }) : '')
export const useDay = (at: string | null) => useSyncExternalStore(never, () => weekday(at), () => weekday(at, 'UTC'))

function Boards({ boards, says, url, sitting, foot, hint = false, onAnswer, enough, onEnd }: { boards: TryPosition[];  says: SetSays | null; url: string; sitting: Sitting; foot?: (a: FinishAnswer) => string | null;  hint?: boolean; onAnswer: (a: FinishAnswer) => void; enough: () => boolean; onEnd: () => void }) {
  const [left] = useState(() => boards.filter(b => !sitting.answered.has(b.ref)))
  const [i, setI] = useState(0)
  const [begun, setBegun] = useState(false)
  const p = left[i]
  if (!p) return null
  return (
    <SetLine.Provider value={i === 0 && !begun ? says : null}>
      <Try<FinishAnswer>
        key={p.ref}
        position={p}
        checkUrl={url}
        hint={hint && i === 0}
        foot={foot}
        onAnswer={a => {
          if (sitting.answered.has(p.ref) || a.result === 'unread') return
          sitting.answered.add(p.ref)
          setBegun(true)
          if (a.result === 'held') {
            sitting.held++
            sitting.kept.push(...keptNow(p, a))
          }
          onAnswer(a)
        }}
        onNext={() => {
          window.scrollTo({ top: 0 })
          if (enough() || i === left.length - 1) onEnd()
          else setI(i + 1)
        }}
      />
    </SetLine.Provider>
  )
}

type Phase<P extends FinishShown['phase']> = Extract<FinishShown, { phase: P }>

interface After {
  steps: ChapterSteps
  next: NextChapter | null
  base: string
}

function NoBoards({ steps, kept, next, base }: After & { kept: readonly KeptBoard[] }) {
  return (
    <SetEnd
      focusKey="no-boards"
      title="No positions right now."
      says={<MoreGames>to get new ones.</MoreGames>}
      kept={kept}
      steps={steps}
      brief
      actions={
        <>
          <NextDoor next={next} base={base} />
          <Analyze />
        </>
      }
    >
      <NextPanel next={next} base={base} rule={kept.length ? undefined : ruleOf(steps)} />
    </SetEnd>
  )
}

const PROVE = 'Prove\u00a0it'
const boardsIn = ({ boards: { length: n } }: Phase<'check'>) => (n === 1 ? 'One board' : n < 5 ? 'A few boards' : 'Five boards')

const SAFE = 'On every board, keep your pieces safe and take what they leave hanging.'
const stake = (n: number) => `Get ${n === 1 ? 'this' : n < 5 ? 'these' : 'all five'} right to finish this chapter.`
const NOT_CHECKED = 'The engine didn’t answer, so this board doesn’t count.'

interface Sets extends After {
  url: string
  sitting: Sitting
  onEnd: (next: FinishShown) => void
}

export function FinishPractice({ steps, finish, url, sitting, onEnd, next, base }: Sets & { finish: Phase<'practice'> }) {
  const [says] = useState(() => (finish.started || sitting.answered.size > 0 ? null : { lead: SAFE }))
  if (finish.boards.every(b => sitting.answered.has(b.ref))) return <NoBoards steps={steps} kept={[...finish.kept.practice, ...sitting.kept]} next={next} base={base} />
  return (
    <Boards
      boards={finish.boards}
      says={says}
      url={url}
      sitting={sitting}
      hint={says !== null && !steps.tryFirst}
      foot={a => (a.result === 'unread' ? NOT_CHECKED : null)}
      onAnswer={() => undefined}
      enough={() => sitting.held >= finish.need}
      onEnd={() => {
        const over = sitting.held >= finish.need || sitting.answered.has(finish.boards[finish.boards.length - 1].ref)
        if (!over) return window.location.assign(`${window.location.pathname}?step=practice`)
        onEnd({ phase: 'waiting', on: inThreeDays(), again: false, kept: { practice: [...finish.kept.practice, ...sitting.kept], check: [] } })
      }}
    />
  )
}

export function Waiting({ steps, finish, next, base }: After & { finish: Phase<'waiting'> }) {
  const day = useDay(finish.on)
  const kept = finish.again ? finish.kept.check : finish.kept.practice
  const opens = finish.again ? `What you missed comes back on ${day}.` : `${PROVE} opens on ${day}.`
  const finishes = finish.again ? 'Get it right to finish this chapter.' : null
  return (
    <SetEnd focusKey="prove-waits" title={kept.length ? gotRight(kept) : opens} says={kept.length ? <>{opens} {finishes ? <span className="ch-after">{finishes}</span> : null}</> : !next ? 'You can use Train until then.' : finishes ?? 'Practice is done.'} kept={kept} steps={steps} actions={<NextDoor next={next} base={base} />}>
      <NextPanel next={next} base={base} rule={kept.length ? undefined : ruleOf(steps)} />
    </SetEnd>
  )
}

export function PracticeDone({ steps, finish, next, base, onProve }: After & { finish: FinishShown; onProve: () => void }) {
  if (finish.phase === 'waiting' && !finish.again) return <Waiting steps={steps} finish={finish} next={next} base={base} />
  const kept = finish.kept.practice
  return (
    <SetEnd focusKey="practice-done" title="Practice is done." named kept={kept} steps={steps} brief actions={finish.phase === 'check' ? <Next onNext={onProve}>Go to Prove it</Next> : <NextDoor next={next} base={base} />}>
      {finish.phase === 'check' ? <Panel row={[`Next: ${PROVE}`, finish.started || finish.owed || finish.boards.length < 5 ? `${boardsIn(finish)} from your games.` : 'Five boards to finish this chapter.']} /> : <NextPanel next={next} base={base} rule={kept.length ? undefined : ruleOf(steps)} />}
    </SetEnd>
  )
}

export function Learned({ steps, finish, next, base }: After & { finish: Phase<'learned'> }) {
  const { status, message } = steps.proof
  const last = useMemo(() => {
    const all = [...finish.kept.check].reverse()
    const lead = all.find(b => b.game)
    return lead ? [lead, ...all.filter(b => b !== lead)] : all
  }, [finish.kept.check])
  return (
    <SetEnd focusKey="prove-learned" title={`Learned: ${steps.title[0].toLowerCase()}${steps.title.slice(1)}.`} kept={last} ordered steps={steps} actions={<NextDoor next={next} base={base} />}>
      {status === 'unavailable' ? null : <p className="ls-say">{message}</p>}
      <NextPanel next={next} base={base} />
    </SetEnd>
  )
}

export function FinishProve({ steps, finish, url, sitting, onEnd, next, base }: Sets & { finish: Phase<'check'> }) {
  const missed = useRef(false)
  const back = useDay(inThreeDays())
  if (finish.boards.every(b => sitting.answered.has(b.ref))) return <NoBoards steps={steps} kept={[...finish.kept.check, ...sitting.kept]} next={next} base={base} />
  return (
    <Boards
      boards={finish.boards}
      says={finish.started ? { lead: SAFE } : { lead: stake(finish.boards.length), then: SAFE }}
      url={url}
      sitting={sitting}
      foot={a => (a.result === 'held' ? null : a.result === 'unread' ? NOT_CHECKED : `This board comes back on ${back}.`)}
      onAnswer={a => {
        if (a.result !== 'held') missed.current = true
      }}
      enough={() => false}
      onEnd={() => {
        if (finish.boards.some(b => !sitting.answered.has(b.ref))) return window.location.assign(`${window.location.pathname}?step=prove`)
        const kept = { practice: finish.kept.practice, check: [...finish.kept.check, ...sitting.kept] }
        onEnd(missed.current || finish.owed ? { phase: 'waiting', on: inThreeDays(), again: true, kept } : { phase: 'learned', at: new Date().toISOString(), kept })
      }}
    />
  )
}
