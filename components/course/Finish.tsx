'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import type { FinishAnswer } from '@/lib/course/finish-route'
import type { FinishShown } from '@/lib/course/finish'
import type { ChapterSteps, TryPosition } from '@/lib/course/steps'
import { Next, Try } from './ChapterStudy'
import { Station } from './Station'

export interface Sitting {
  answered: Set<string>
  held: number
}

const THREE_DAYS_MS = 72 * 60 * 60 * 1000
const inThreeDays = () => new Date(Date.now() + THREE_DAYS_MS).toISOString()

const never = () => () => undefined
const weekday = (at: string | null, timeZone?: string) => (at ? new Date(at).toLocaleDateString('en-GB', { weekday: 'long', timeZone }) : '')
export const useDay = (at: string | null) => useSyncExternalStore(never, () => weekday(at), () => weekday(at, 'UTC'))

function Boards({ boards, url, sitting, foot, onAnswer, enough, onEnd }: { boards: TryPosition[]; url: string; sitting: Sitting; foot?: (a: FinishAnswer) => string | null; onAnswer: (a: FinishAnswer) => void; enough: () => boolean; onEnd: () => void }) {
  const [left] = useState(() => boards.filter(b => !sitting.answered.has(b.ref)))
  const [i, setI] = useState(0)
  const p = left[i]
  if (!p) return null
  return (
    <Try<FinishAnswer>
      key={p.ref}
      position={p}
      checkUrl={url}
      foot={foot}
      onAnswer={a => {
        if (sitting.answered.has(p.ref) || a.result === 'unread') return
        sitting.answered.add(p.ref)
        if (a.result === 'held') sitting.held++
        onAnswer(a)
      }}
      onNext={() => {
        window.scrollTo({ top: 0 })
        if (enough() || i === left.length - 1) onEnd()
        else setI(i + 1)
      }}
    />
  )
}

function NoBoards() {
  return (
    <Station
      focusKey="no-boards"
      title="No new positions to ask about yet."
      board={null}
      actions={
        <Link className="course-btn course-btn-primary" data-main href="/games">
          Analyze more games
        </Link>
      }
    >
      <p className="ls-say">This chapter goes on with positions from your next games.</p>
    </Station>
  )
}

const Back = ({ base }: { base: string }) => (
  <Link className="course-btn course-btn-primary" data-main href={base}>
    Back to your path
  </Link>
)

const NOT_CHECKED = "The engine didn't answer, so this board doesn't count."

export function FinishPractice({ finish, url, base, sitting, onEnd, onProve }: { finish: FinishShown; url: string; base: string; sitting: Sitting; onEnd: (next: FinishShown) => void; onProve: () => void }) {
  const [begun, setBegun] = useState(finish.phase === 'practice' && (finish.started || sitting.answered.size > 0))
  if (finish.phase !== 'practice') {
    return (
      <Station focusKey="practice-done" title="Practice is done." board={null} actions={finish.phase === 'check' ? <Next onNext={onProve}>Go to Prove it</Next> : <Back base={base} />}>
        <p className="ch-lead">{finish.phase === 'learned' ? "You've learned this chapter." : finish.phase === 'check' ? 'Prove it is open.' : <OpensOn on={finish.on} />}</p>
      </Station>
    )
  }
  if (finish.boards.every(b => sitting.answered.has(b.ref))) return <NoBoards />
  if (!begun) {
    return (
      <Station focusKey="practice-start" title="Some of these you got right." board={null} actions={<Next onNext={() => setBegun(true)}>Start</Next>}>
        <p className="ch-lead">Every board is from one of your games, and nothing says which ones.</p>
        <p className="ls-say">Practice ends once you have kept everything safe, and missed nothing big, on enough of them.</p>
      </Station>
    )
  }
  return (
    <Boards
      boards={finish.boards}
      url={url}
      sitting={sitting}
      foot={a => (a.result === 'unread' ? NOT_CHECKED : null)}
      onAnswer={() => undefined}
      enough={() => sitting.held >= finish.need}
      onEnd={() => {
        const over = sitting.held >= finish.need || sitting.answered.has(finish.boards[finish.boards.length - 1].ref)
        if (!over) return window.location.assign(`${window.location.pathname}?step=practice`)
        onEnd({ phase: 'waiting', on: inThreeDays(), again: false })
      }}
    />
  )
}

function OpensOn({ on }: { on: string }) {
  return <>Prove it opens on {useDay(on)}.</>
}

export function FinishProve({ steps, finish, url, base, sitting, onEnd, onPractice }: { steps: ChapterSteps; finish: FinishShown; url: string; base: string; sitting: Sitting; onEnd: (next: FinishShown) => void; onPractice: () => void }) {
  const [begun, setBegun] = useState(false)
  const missed = useRef(false)
  const day = useDay(finish.phase === 'waiting' ? finish.on : null)
  const back = useDay(finish.phase === 'check' ? inThreeDays() : null)

  if (finish.phase === 'practice') {
    return (
      <Station focusKey="prove-later" title="Practice comes first." eyebrow={steps.habit} board={null} actions={<Next onNext={onPractice}>Go to Practice</Next>}>
        <p className="ch-lead">Prove it opens three days after you finish it.</p>
      </Station>
    )
  }
  if (finish.phase === 'waiting') {
    return (
      <Station focusKey="prove-waits" title={`Come back on ${day}.`} eyebrow={steps.habit} board={null} actions={<Back base={base} />}>
        <p className="ch-lead">{finish.again ? 'Only the boards you missed come back.' : 'Five boards, with other dangers mixed in.'}</p>
        <p className="ls-say">{finish.again ? 'Keep everything safe on them and miss nothing big, and this chapter is learned.' : 'Keep everything safe on each one and miss nothing big, and this chapter is learned.'}</p>
        <p className="ls-quiet">The wait is on purpose: it shows what stayed with you.</p>
      </Station>
    )
  }
  if (finish.phase === 'learned') {
    const { status, message } = steps.proof
    return (
      <Station focusKey="prove-learned" title="Learned." eyebrow={steps.title} board={null} actions={<Back base={base} />}>
        <p className="ch-lead">Days after practice, you kept everything safe on every board.</p>
        {status === 'unavailable' ? null : <p className="ls-say">{message}</p>}
      </Station>
    )
  }
  if (finish.boards.every(b => sitting.answered.has(b.ref))) return <NoBoards />
  if (!begun) {
    return (
      <Station focusKey="prove-start" title="Keep everything safe." eyebrow={steps.habit} board={null} actions={<Next onNext={() => setBegun(true)}>Start</Next>}>
        <p className="ch-lead">{finish.started ? 'These are the boards you have left.' : `${finish.boards.length < 5 ? 'A few' : 'Five'} boards, with other dangers mixed in.`}</p>
        <p className="ls-say">Missing a big chance counts as a miss too, and a missed board comes back in three days.</p>
      </Station>
    )
  }
  return (
    <Boards
      boards={finish.boards}
      url={url}
      sitting={sitting}
      foot={a => (a.result === 'held' ? null : a.result === 'unread' ? NOT_CHECKED : `This board comes back on ${back}.`)}
      onAnswer={a => {
        if (a.result !== 'held') missed.current = true
      }}
      enough={() => false}
      onEnd={() => {
        if (finish.boards.some(b => !sitting.answered.has(b.ref))) return window.location.assign(`${window.location.pathname}?step=prove`)
        onEnd(missed.current || finish.owed ? { phase: 'waiting', on: inThreeDays(), again: true } : { phase: 'learned', at: new Date().toISOString() })
      }}
    />
  )
}
