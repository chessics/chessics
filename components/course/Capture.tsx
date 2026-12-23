'use client'

import { useCallback, useState, type ReactNode } from 'react'
import type { TryPosition } from '@/lib/course/steps'
import { captureSentence, gradeCapture, haulAnswer, type CaptureOption, type CaptureTask } from '@/lib/course/landing-grade'
import { framesOf, lifted } from '@/lib/course/landing-flow'
import { DrawStation, PlayBoard, Station, type Side } from './Station'

export const PIECES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function TheCheck({ who, wins, id }: { who?: string | null; wins?: string | null; id?: string }) {
  return (
    <dl className="ls-check" id={id}>
      {([['Who can take it there?', who], ['What do they win?', wins]] as const).map(([q, a]) => (
        <div key={q} data-asked={a ? undefined : true}>
          <dt>{q}</dt>
          <dd>{a ? <span key={a}>{a}</span> : null}</dd>
        </div>
      ))}
    </dl>
  )
}

export function FindStation({
  task,
  orientation,
  eyebrow,
  title,
  focusKey,
  lastMove,
  turned,
  level,
  children,
  onFound,
}: {
  task: CaptureTask
  orientation: Side
  eyebrow?: ReactNode
  title: string
  focusKey: string | null
  lastMove: TryPosition['lastMove']
  turned?: boolean
  level?: 'h1' | 'h2'
  children?: ReactNode
  onFound: (option: CaptureOption, shown: boolean) => void
}) {
  const [misses, setMisses] = useState(0)
  const [say, setSay] = useState<string | null>(null)
  const commit = useCallback(
    (uci: string | null) => {
      const option = uci === null ? task.captures.find(c => c.wins) : task.captures.find(c => c.from === uci.slice(0, 2) && c.to === uci.slice(2, 4))
      if (option?.wins) return onFound(option, uci === null)
      if (uci === null) return
      setMisses(misses + 1)
      setSay(captureSentence(task, gradeCapture(task, uci), misses + 1))
    },
    [task, misses, onFound]
  )
  return (
    <DrawStation
      eyebrow={eyebrow}
      title={title}
      focusKey={focusKey}
      level={level}
      fen={task.fen}
      orientation={orientation}
      movingSide={task.fen.split(' ')[1] === 'w' ? 'white' : 'black'}
      lastMove={lastMove}
      resetKey={misses}
      turned={turned}
      target={task.square}
      onCommit={commit}
      showMe
    >
      <TheCheck />
      <p className="ls-say ls-feedback" role="status">
        {say}
      </p>
      {children}
    </DrawStation>
  )
}

export function TakenStation({ task, option, line, orientation, eyebrow, title, focusKey, level, children, actions }: { task: CaptureTask; option: CaptureOption;  line?: readonly string[]; orientation: Side; eyebrow?: ReactNode; title: string; focusKey: string; level?: 'h1' | 'h2'; children?: ReactNode; actions: ReactNode }) {
  const [done, setDone] = useState(false)
  const taker = PIECES[lifted(task.fen, option.from)?.piece ?? 'p']
  return (
    <Station
      focusKey={`${focusKey}-${done}`}
      level={level}
      eyebrow={eyebrow}
      title={done ? title : `${option.san}.`}
      playing={!done}
      board={
        <PlayBoard
          start={{ fen: task.fen, lastMove: null }}
          frames={framesOf(task.fen, line ?? [option.san])}
          orientation={orientation}
          shapes={[{ orig: option.from, dest: option.to, brush: 'unchecked' }]}
          label={`${option.san} takes the ${task.piece}.`}
          onStage={s => setDone(s === 'done')}
        />
      }
      actions={actions}
    >
      <TheCheck who={`The ${taker} on ${option.from}.`} wins={done && option.haul ? haulAnswer(option.haul) : null} />
      {done ? <div className="ls-in">{children}</div> : null}
    </Station>
  )
}
