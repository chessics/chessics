'use client'

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import { boardText } from '@/lib/board/board-text'
import type { CourseAnswer } from '@/lib/course/answer'
import { lastNow, type KeptBoard } from '@/lib/course/kept'
import type { NextChapter } from '@/lib/course/pages'
import type { PathBoard } from '@/lib/course/path-boards'
import { play } from '@/lib/course/landing-square'
import { couldAlready, letNow } from '@/lib/course/lets'
import { chapterDoor } from '@/lib/course/place'
import type { ChapterSteps, TryPosition } from '@/lib/course/steps'
import { ARROW } from './GameBoards'
import { Board } from './shared'
import { Station } from './Station'
import { usePlaces } from './usePlaces'
import { usePlayed, type Played, type PlayFrame } from './usePlayed'

export function keptNow(p: TryPosition, { chapter, yours, game }: CourseAnswer): KeptBoard[] {
  const drawn = (m: { from: string; to: string; san: string }) => ({ from: m.from, to: m.to, san: m.san })
  return yours ? [{ fen: p.fen, color: p.color, moveNumber: p.moveNumber, yours: drawn(yours), game: game.repeats ? { ...drawn(game), ...letNow(chapter, p.fen, game.san, game.reply?.san ?? null) } : null, ...lastNow(chapter, p.fen, p.lastMove) }] : []
}

const red = (m: Way): BoardShape => ({ orig: m.from, dest: m.to, brush: 'mistake', width: ARROW })
const near = ({ from, to }: Way) => Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) < 2 && Math.abs(Number(from[1]) - Number(to[1])) < 2
const blue = (m: Way): BoardShape => ({ orig: m.from, dest: m.to, brush: 'held', width: near(m) ? ARROW * 0.6 : ARROW })
const pale = (m: Way): BoardShape => ({ orig: m.from, dest: m.to, brush: 'unchecked', width: ARROW })
interface Way {
  from: string
  to: string
}

const DEALT_MS = 850

export function keptFrames({ fen, yours, game, last }: KeptBoard, brief = false, dealt = false): PlayFrame[] {
  const wait = brief ? 0.75 : 1
  const first = dealt ? DEALT_MS : 450 * wait
  const held = play(fen, yours.san)
  const slip = game && play(fen, game.san)
  const took = slip && game.reply ? play(slip.after, game.reply) : null
  const arrows = [...(game ? [red(game)] : []), blue(yours)]
  return [
    ...(last ? [{ fen: last.fen, shapes: [], hold: first }] : []),
    { fen, lastMove: last, shapes: [], hold: last ? 650 * wait : first },
    ...(slip ? [{ fen, lastMove: last, shapes: [red(slip)], hold: 420 * wait }, { fen: slip.after, lastMove: slip, shapes: [red(slip)], hold: 450 * wait }] : []),
    ...(slip && took ? [{ fen: took.after, lastMove: took, shapes: [red(slip), pale(took)], hold: 850 * wait }] : []),
    { fen, lastMove: last, shapes: arrows, hold: 560, cut: slip !== null },
    ...(held ? [{ fen: held.after, lastMove: held, shapes: arrows, hold: 0 }] : []),
  ]
}

const onSlip = (board: KeptBoard | undefined, { frame }: Played) => Boolean(board?.game) && !frame.shapes.some(s => s.brush === 'held')

function PlayedStage({ id, color, label, text, played: { frame, over, stage, onReady, finish } }: { id: string; color: 'white' | 'black'; label: string;  text: string; played: Played }) {
  return (
    <div className={`path-stage ch-stage${over && frame.shapes.length > 1 && frame.shapes[1].brush === 'held' ? ' is-rest' : ''}`} ref={stage} onClick={over ? undefined : finish}>
      <p className="course-sr">{boardText(text)}</p>
      <Board key={id} fen={frame.fen} color={color} lastMove={frame.lastMove} shapes={frame.shapes} quick={frame.cut} onReady={onReady} label={label} />
    </div>
  )
}

const KeptStage = ({ board: { fen, color, game }, played }: { board: KeptBoard; played: Played }) => (
  <PlayedStage id={fen} color={color} text={fen} played={played} label={`The position from ${color}'s side. ${game ? 'Red is your move in the game, blue' : 'Blue is'} your move now.`} />
)

function KeptMoves({ board: { moveNumber: n, yours, game, attacked }, slip }: { board: KeptBoard; slip: boolean }) {
  return (
    <div className={`ch-was${slip ? ' is-slip' : ''}`} aria-live="polite">
      {game ? (
        <p>
          In the game{' '}
          <b className="is-played">
            {n}
            {game.san}
          </b>
          {game.let ? ` let them ${game.let}.` : null}
        </p>
      ) : attacked ? (
        <p>They attacked your {attacked}.</p>
      ) : null}
      <p>
        {game ? 'This time you' : 'You'} played{' '}
        <b className="is-held">
          {n}
          {yours.san}
        </b>
        .
      </p>
    </div>
  )
}

const MOST = 5
const FEWEST = 4

function KeptBoards({ boards, at, played, onShow }: { boards: readonly KeptBoard[]; at: number; played: Played; onShow: (i: number) => void }) {
  return (
    <div className="ch-kept" data-n={boards.length} style={{ ['--n' as string]: Math.max(boards.length, FEWEST) } as CSSProperties}>
      <KeptStage board={boards[at]} played={played} />
      <ul className="ch-more" aria-label="The boards you got right">
        {boards.map((b, i) => (
          <li key={b.fen} style={{ ['--i' as string]: i } as CSSProperties}>
            <button type="button" aria-pressed={i === at} aria-label={`Show ${b.moveNumber}${b.yours.san}`} onClick={() => onShow(i)}>
              <Board fen={b.fen} color={b.color} coordinates={false} shapes={[{ ...blue(b.yours), width: near(b.yours) ? ARROW : ARROW * 2 }]} label="" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function seenFrames(b: PathBoard, theirs = false): PlayFrame[] {
  const first = theirs && b.lastMove
  const lit = first || { from: b.from, to: b.to }
  const took = b.threat && play(b.after, b.threat.san)
  const already = first && b.threat && couldAlready(b.fen, first, b.threat) ? [pale(b.threat)] : []
  const now: PlayFrame = { fen: b.fen, lastMove: b.lastMove, shapes: already, hold: first ? 900 : 700 }
  const rest: PlayFrame = { fen: b.after, lastMove: lit, shapes: [red(b), ...(b.threat ? [pale(b.threat)] : [])], hold: 0 }
  return [
    ...(first ? [{ fen: first.fen, shapes: [], hold: 750 }] : []),
    ...(already.length ? [{ ...now, shapes: [], hold: 500 }] : []),
    now,
    { ...now, shapes: [red(b), ...already], hold: 380 },
    ...(already.length ? [] : [{ ...rest, shapes: [red(b)], hold: 450 }]),
    ...(took ? [{ ...rest, hold: 500 }, { fen: took.after, lastMove: took, shapes: rest.shapes, hold: 900 }, { ...rest, cut: true }] : already.length ? [rest] : []),
  ]
}

const theirNumber = (n: string) => (n.endsWith('...') ? n.slice(0, -2) : `${parseInt(n, 10) - 1}...`)

function SeenMove({ board: b, theirs, late }: { board: PathBoard; theirs: boolean; late: boolean }) {
  const { threat } = b
  const piece = threat && threat.takes !== 'mate' ? threat : null
  const first = theirs && b.lastMove
  const already = first && piece && couldAlready(b.fen, first, piece)
  return (
    <div className={`ch-was${theirs ? ' is-theirs' : ''}${first && late ? ' is-slip' : ''}`}>
      {first ? (
        <p>
          {already ? 'After' : 'They played'}{' '}
          <b>
            {theirNumber(b.moveNumber)}
            {first.san}
          </b>
          {already ? ` they could take your ${piece.takes}.` : '.'}
        </p>
      ) : null}
      <p>
        {first ? 'Your' : 'In the game'}{' '}
        <b className="is-played">
          {b.moveNumber}
          {b.san}
        </b>{' '}
        {piece ? `let them take ${already ? 'it' : `your ${piece.takes}`}.` : 'was your move.'}
      </p>
      {threat && !piece ? <p>{threat.sentence}</p> : null}
    </div>
  )
}

const NO_FRAMES: PlayFrame[] = [{ fen: '', shapes: [], hold: 0 }]

export function useSeen(b: PathBoard | undefined, theirs: boolean): { board: ReactNode; words: ReactNode } {
  const frames = useMemo(() => (b ? seenFrames(b, theirs) : NO_FRAMES), [b, theirs])
  const id = b ? `${b.gameId}:${b.ply}` : ''
  const played = usePlayed(frames, id)
  if (!b) return { board: null, words: null }
  const move = `${b.moveNumber}${b.san}`
  const after = theirs && b.lastMove ? `their ${theirNumber(b.moveNumber)}${b.lastMove.san} and your ${move}` : move
  return {
    board: <PlayedStage id={id} color={b.color} text={b.after} played={played} label={`Your game after ${after}, from ${b.color}'s side. Red is your move${b.threat ? ', and the pale arrow is what they can play' : ''}.`} />,
    words: <SeenMove board={b} theirs={theirs} late={!played.frame.shapes.some(s => s.brush === 'mistake')} />,
  }
}

export function SetEnd({
  focusKey,
  title,
  says,
  kept,
  steps,
  actions,
  named = false,
  ordered = false,
  brief = false,
  children,
}: {
  focusKey: string
  title: string
  says?: ReactNode
  named?: boolean
  kept: readonly KeptBoard[]
  steps: ChapterSteps
  actions: ReactNode
  ordered?: boolean
  brief?: boolean
  children?: ReactNode
}) {
  const boards = useMemo(() => (ordered ? kept : [...kept.filter(b => b.game), ...kept.filter(b => !b.game)]).slice(0, MOST), [kept, ordered])
  const [{ at, press }, setShown] = useState({ at: 0, press: 0 })
  const only = boards[at] as KeptBoard | undefined
  const quick = brief || press > 0
  const dealt = press === 0 && boards.length > 1
  const frames = useMemo(() => (only ? keptFrames(only, quick, dealt) : NO_FRAMES), [only, quick, dealt])
  const played = usePlayed(frames, only?.fen ?? '', press)
  const seen = useSeen(only ? undefined : steps.seeIt[0], steps.key === 'lastmove')
  return (
    <Station
      focusKey={focusKey}
      title={title}
      eyebrow={
        says ? <span className="ch-news">{says}</span> : named && only ? gotRight(boards, true) : null
      }
      board={boards.length > 1 ? <KeptBoards boards={boards} at={at} played={played} onShow={i => setShown(was => ({ at: i, press: was.press + 1 }))} /> : only ? <KeptStage board={only} played={played} /> : seen.board}
      actions={actions}
    >
      {only ? <KeptMoves board={only} slip={onSlip(only, played)} /> : seen.words}
      {children}
    </Station>
  )
}

export const gotRight = (kept: readonly KeptBoard[], line = false) => (kept.length === 1 ? `You got this ${line ? 'board' : 'one'} right.` : `You got these ${line ? 'boards ' : ''}right.`)

type Row = readonly [name: string, says: string]

export const ruleOf = (steps: Pick<ChapterSteps, 'rule'>) => steps.rule.replace(/'/g, '’')

export function Panel({ row: [name, says], look = '', children }: { row: Row; look?: '' | ' is-rule' | ' is-extra'; children?: ReactNode }) {
  return (
    <dl className={`ls-check ch-then${children ? ' has-board' : look}`}>
      <div>
        <dt>{name}</dt>
        <dd>{says}</dd>
        {children ? <dd className="ch-then-board">{children}</dd> : null}
      </div>
    </dl>
  )
}

const TRAIN: Row = ['Next: Train', 'Positions from your own games.']

export function NextPanel({ next, base, rule }: { next: NextChapter | null; base: string;  rule?: string }) {
  const door = useDoor(next, base)
  if (!next) return (rule ? <Panel row={['The rule', rule]} look=" is-rule" /> : <Panel row={TRAIN} />)
  const b = next.board
  return (
    <Panel row={[`Next: chapter ${next.n}`, next.habit]}>
      {b ? (
        <Link href={door.href} tabIndex={-1} aria-hidden="true">
          <Board fen={b.fen} color={b.color} coordinates={false} shapes={[{ ...red(b), width: ARROW * 1.6 }, ...(b.reply ? [{ ...pale(b.reply), width: ARROW * 1.6 }] : [])]} label="" />
        </Link>
      ) : null}
    </Panel>
  )
}

function useDoor(next: NextChapter | null, base: string) {
  const at = usePlaces()[next?.slug ?? ''] ?? 0
  return next ? chapterDoor(next, Math.min(at, 2), base, next.ready) : { label: 'Go to Train', href: '/train' }
}

export function NextDoor({ next, base }: { next: NextChapter | null; base: string }) {
  const door = useDoor(next, base)
  return (
    <Link className="course-btn course-btn-primary" data-main href={door.href}>
      {door.label}
    </Link>
  )
}

export const Analyze = () => (
  <Link className="course-btn ch-analyze" href="/analyze">
    Analyze games
  </Link>
)

export const MoreGames = ({ children }: { children: string }) => (
  <>
    <Link className="ls-link ch-wide" href="/analyze">
      Analyze more games
    </Link>
    <span className="ch-narrow">Analyze more games</span> {children}
  </>
)
