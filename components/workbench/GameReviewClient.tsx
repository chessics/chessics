'use client'

import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  forwardRef,
} from 'react'
import dynamic from 'next/dynamic'
import { Chess } from 'chess.js'
import type { BoardShape } from './ChessBoard'
import { costlyMoment, keyMoment, keyMomentSentences, keyMomentTitle, type KeyMoment } from '@/lib/review/key-moment'
import { hasEngineEvals } from '@/lib/diagnosis/sittings'
import { missedChances } from '@/lib/review/missed-chances'
import { mistakePlies, moveNote, stepMistake } from '@/lib/review/move-note'
import { turningMoveWhy } from '@/lib/review/turning-move-why'
import { bringBoardIntoView, bringPanelIntoView } from '@/lib/review/board-into-view'
import { groupChains, groupSentence, middleLabel } from '@/lib/review/chain-groups'
import { withJudgement } from '@/lib/review/judgement'
import VisibilityList from '@/components/workbench/review/VisibilityList'
import type { VisibilityClaim } from '@/lib/review/visibility'
import { chainAtRoot, reviewChainVerdict } from '@/lib/review/chain-roots'
import { evalWords, evalReceipt, evalToWhitePercent } from '@/lib/review/eval-words'
import { useLitSquares, LitProse, type LitSquares } from '@/components/board/lit-squares'
import { formatTimeControl } from '@/lib/review/time-control'
import { reviewBoardSize } from '@/lib/review/board-size'
import type { TrainingReturn } from '@/lib/review/training-return'
import { moveListKey, tabStopPly } from '@/lib/review/move-list-keys'
import { scrollListToMove } from '@/lib/review/move-list-scroll'
import { reviewClock, stripMarks, timeStripBars } from '@/lib/review/clock-view'
import { formatClock } from '@/lib/clock/format'
import EvalGraph from './EvalGraph'
import TimeStrip from './TimeStrip'
import RelatedGameBoards from './RelatedGameBoards'
import type { RelatedBoard } from '@/lib/review/related-games'
import SlideBoards from './SlideBoards'
import { takeOverHref, takeOverPlies } from '@/lib/review/take-over'
import type { PlayMode } from '@/lib/play/setup'
import Recorder from './review/Recorder'
import CapturedTrays from './review/CapturedTrays'
import IncidentReport from './review/IncidentReport'
import WalkPanel from './review/WalkPanel'
import ReviewHeader from './review/ReviewHeader'
import PhaseSummary from './review/PhaseSummary'
import './review/review-page.css'
import { materialByPly } from '@/lib/review/material'
import { clockHeat } from '@/lib/review/clock-heat'
import { incidentReport, momentBrush } from '@/lib/review/incident'
import { recorderMarks } from '@/lib/review/recorder/marks'
import { reviewStanding } from '@/lib/review/words'
import { reviewKeyAction, REVIEW_KEY_HINT } from '@/lib/review/review-keys'
import type { MarkKind } from '@/lib/review/recorder/types'
import { replyExerciseStop, stopBoard, walkIndex, walkSentence, walkStops, type WalkAction, type WalkInput } from '@/lib/review/walk'
import type { ReplyExerciseProps } from '@/lib/review/their-reply'
import type {
  Game,
  Move,
  GameAnalysis,
  CausalChain,
  CausalChainNode,
  MoveClassification,
} from '@/lib/supabase/types'

const ChessBoard = dynamic(() => import('./ChessBoard'), { ssr: false })
const ReplyExercise = dynamic(() => import('./ReplyExercise'), { ssr: false })

const STARTING_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const CLASS_COLOR: Record<MoveClassification, string> = {
  blunder: 'var(--blunder)',
  mistake: 'var(--mistake)',
  inaccuracy: 'var(--inaccuracy)',
  good: 'var(--good)',
  excellent: 'var(--good)',
  brilliant: 'var(--brilliant)',
}

const CLASS_SYMBOL: Record<MoveClassification, string> = {
  blunder: '??',
  mistake: '?',
  inaccuracy: '?!',
  good: '!',
  excellent: '!!',
  brilliant: '★',
}

function getMoveSquares(
  fen: string,
  san: string
): { from: string; to: string } | null {
  try {
    const chess = new Chess(fen)
    const mv = chess.move(san)
    return mv ? { from: mv.from, to: mv.to } : null
  } catch {
    return null
  }
}

function incidentStart(game: Game, moves: Move[], chains: ChainWithNodes[]): { ply: number; shape: BoardShape[] } | null {
  const clock = reviewClock(game.pgn, moves)
  const moment = keyMoment({ recorder: true, result: game.result, userColor: game.user_color, chains, moves, spent: clock?.spent, pgn: game.pgn })
  const row = moment ? moves.find((m) => m.ply_number === moment.ply) : undefined
  if (!moment || !row) return null
  const sq = getMoveSquares(row.fen_before, row.san)
  return { ply: moment.ply, shape: sq ? [{ orig: sq.from, dest: sq.to, brush: momentBrush(moment.kind) }] : [] }
}

function formatDate(iso: string | null, timeZone: string | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  })
}

export type ChainWithNodes = CausalChain & { nodes: CausalChainNode[] }

function MomentCard({ moment, why, children, replayHref, id, lit, showPositionBefore, words, title }: {
  moment: KeyMoment
  title?: string
  why?: string | null
  words?: readonly string[]
  children?: React.ReactNode
  replayHref?: string | null
  id: string
  lit: LitSquares
  showPositionBefore: (ply: number, brush: string) => void
}) {
  const sentences = words ? [...words] : keyMomentSentences(moment)
  if (why) sentences.push(why)
  const brush = moment.kind === 'won' ? 'brass' : moment.kind === 'decided' ? 'chain_root' : 'chain_blunder'
  return (
    <section
      className="review-moment"
      data-testid={id}
      aria-labelledby={`${id}-title`}
    >
      <h2
        id={`${id}-title`}
        style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--brass)', letterSpacing: '0.04em' }}
      >
        {title ?? keyMomentTitle(moment)}
      </h2>
      <p
        style={{
          margin: '8px 0 6px',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 'clamp(1.6rem, 3vw, 2.3rem)',
          color: 'var(--text)',
          fontWeight: 600,
        }}
      >
        {moment.san}
      </p>
      {sentences.map((sentence) => (
        <p key={sentence} style={{ margin: '0 0 4px', fontSize: 14, color: 'var(--text)', lineHeight: 1.6 }}>
          <LitProse text={sentence} lit={lit} />
        </p>
      ))}
      {children}
      <div className="review-moment-actions">
        <button
          className="editorial-action"
          type="button"
          onClick={() => showPositionBefore(moment.ply, brush)}
        >
          Show the position
        </button>
        {replayHref && <a href={replayHref}>Play it again from move {moment.moveNumber}</a>}
      </div>
    </section>
  )
}

interface EvalBarProps {
  cp: number | null
  height: number
  flipped: boolean
  words: string | null
}

function EvalBar({ cp, height, flipped, words }: EvalBarProps) {
  const whitePercent = evalToWhitePercent(cp)

  return (
    <div
      title={words ?? '—'}
      style={{
        width: 12,
        height,
        flexShrink: 0,
        position: 'relative',
        background: 'var(--eval-black)',
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          [flipped ? 'top' : 'bottom']: 0,
          left: 0,
          right: 0,
          height: `${whitePercent}%`,
          background: 'var(--eval-white)',
          transition: 'height 0.3s cubic-bezier(0.4,0,0.2,1)',
        }}
      />
    </div>
  )
}

interface MoveCellProps {
  move: Move
  isActive: boolean
  onClick: () => void
  tabIndex: number
  clockMs?: number
  quiet?: boolean
  mark?: MarkKind | null
}

const MARK_WORD: Record<MarkKind, string> = {
  blunder: 'blunder', mistake: 'mistake', missed_chance: 'missed chance', opponent_blunder: 'opponent’s blunder',
}

const MoveCell = forwardRef<HTMLButtonElement, MoveCellProps>(
  ({ move, isActive, onClick, tabIndex, clockMs, quiet = false, mark = null }, ref) => {
    const cls = move.classification
    const color = cls ? CLASS_COLOR[cls] : undefined
    const sym = cls ? CLASS_SYMBOL[cls] : undefined

    return (
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        tabIndex={tabIndex}
        data-ply={move.ply_number}
        aria-current={isActive ? 'step' : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          padding: '4px 8px',
          background: isActive
            ? 'rgb(var(--accent-rgb) / 0.18)'
            : 'transparent',
          border: 'none',
          cursor: 'pointer',
          width: '100%',
          textAlign: 'left',
          transition: 'background 0.1s',
        }}
        onMouseEnter={(e) => {
          if (!isActive)
            e.currentTarget.style.background = 'rgb(var(--accent-rgb) / 0.08)'
        }}
        onMouseLeave={(e) => {
          if (!isActive) e.currentTarget.style.background = 'transparent'
        }}
      >
        {quiet ? (
          <>
            <span aria-hidden className={`move-mark${mark ? ` move-mark-${mark}` : ''}`} />
            {mark && <span className="sr-only">{`${MARK_WORD[mark]}, `}</span>}
          </>
        ) : color && (
          <span
            aria-hidden
            style={{
              width: 6,
              height: 6,
              background: color,
              flexShrink: 0,
            }}
          />
        )}
        <span
          style={{
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 12,
            color: isActive ? 'var(--gold)' : 'var(--text)',
            fontWeight: isActive ? 500 : 400,
            letterSpacing: -0.3,
          }}
        >
          {move.san}
        </span>
        {!quiet && sym && cls && (cls === 'blunder' || cls === 'mistake') && (
          <span style={{ fontSize: 9, color: 'var(--text-muted)', lineHeight: 1, marginLeft: 1 }}>
            {sym}
          </span>
        )}
        {clockMs !== undefined && (
          <span
            data-clock={clockMs}
            style={{
              marginLeft: 'auto',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 10,
              color: 'var(--text-muted)',
              letterSpacing: -0.2,
              whiteSpace: 'nowrap',
            }}
          >
            <span className="sr-only">, </span>
            {formatClock(clockMs)}
            <span className="sr-only"> left</span>
          </span>
        )}
      </button>
    )
  }
)
MoveCell.displayName = 'MoveCell'

export function TrainingReturnLine({ when }: { when?: TrainingReturn }) {
  if (when == null) return null
  const training = <a className="text-gold underline" href="/train">training</a>
  if (when === 'new') return <p className="text-sm text-text-muted">This position is ready to practise in {training}.</p>

  const date = new Date(when)
  const due = when <= Date.now()
  return (
    <p className="text-sm text-text-muted">
      {due ? 'This position has been due in ' : 'This position is due in '}{training}{due ? ' since ' : ' on '}
      <time dateTime={date.toISOString()}>
        {date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
      </time>.
    </p>
  )
}

export interface GameReviewProps {
  game: Game
  moves: Move[]
  analysis: GameAnalysis | null
  causalChains: ChainWithNodes[]
  showMoveWhy?: boolean
  relatedBoards?: RelatedBoard[]
  showSlideBoards?: boolean
  showEvalGraph?: boolean
  trainingReturn?: TrainingReturn
  initialChainRootPly?: number | null
  takeOver?: PlayMode | null
  visibility?: VisibilityClaim[]
  showRecorder?: boolean
  replyExercise?: ReplyExerciseProps | null
}

export default function GameReviewClient({
  game,
  moves: storedMoves,
  analysis: storedAnalysis,
  causalChains: storedChains,
  showMoveWhy = false,
  relatedBoards = [],
  showSlideBoards = false,
  showEvalGraph = false,
  trainingReturn = null,
  initialChainRootPly = null,
  takeOver = null,
  visibility = [],

  showRecorder = false,
  replyExercise = null,
}: GameReviewProps) {
  const timeZone = useDisplayTimeZone()
  const evaluated = useMemo(() => hasEngineEvals(storedMoves), [storedMoves])
  const analysis = evaluated ? storedAnalysis : null
  const causalChains = useMemo(() => evaluated ? storedChains : [], [evaluated, storedChains])
  const moves = useMemo(() => evaluated ? storedMoves : storedMoves.map(m => ({
    ...m, eval_before: null, eval_after: null, eval_delta: null, classification: null, is_key_moment: false,
  })), [evaluated, storedMoves])
  const [start] = useState(() => (showRecorder && initialChainRootPly === null ? incidentStart(game, moves, causalChains) : null))
  const [currentPly, setCurrentPly] = useState(start ? Math.max(0, start.ply - 1) : 0)
  const [previewPly, setPreviewPly] = useState<number | null>(start ? start.ply : null)
  const [activeChainId, setActiveChainId] = useState<string | null>(null)
  const [boardShapes, setBoardShapes] = useState<BoardShape[]>(start ? start.shape : [])
  const lit = useLitSquares()
  const shownShapes = useMemo(() => lit.shapesWith(boardShapes), [lit, boardShapes])

  const totalPlies = moves.length
  const orientation = game.user_color ?? 'white'
  const isFlipped = orientation === 'black'

  const currentFen = useMemo(() => {
    if (currentPly === 0) return moves[0]?.fen_before ?? STARTING_FEN
    return moves[currentPly - 1]?.fen_after ?? STARTING_FEN
  }, [currentPly, moves])

  const currentEval = useMemo(() => {
    if (currentPly === 0) return moves[0]?.eval_before ?? null
    return moves[currentPly - 1]?.eval_after ?? null
  }, [currentPly, moves])

  const currentWords = evalWords(currentEval, game.user_color)
  const currentReceipt = evalReceipt(currentEval)

  const lastMoveSquares = useMemo((): [string, string] | null => {
    if (currentPly === 0 || !moves[currentPly - 1]) return null
    const m = moves[currentPly - 1]
    const sq = getMoveSquares(m.fen_before, m.san)
    return sq ? [sq.from, sq.to] : null
  }, [currentPly, moves])

  const goTo = useCallback(
    (ply: number) => {
      setPreviewPly(null)
      setCurrentPly(Math.max(0, Math.min(ply, totalPlies)))
      setActiveChainId(null)
      setBoardShapes([])
    },
    [totalPlies]
  )

  const goForward = useCallback(() => goTo(currentPly + 1), [currentPly, goTo])
  const goBackward = useCallback(
    () => goTo(currentPly - 1),
    [currentPly, goTo]
  )
  const goToStart = useCallback(() => goTo(0), [goTo])
  const goToEnd = useCallback(() => goTo(totalPlies), [goTo, totalPlies])

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      const action = reviewKeyAction({
        key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey,
        defaultPrevented: e.defaultPrevented, tag: (e.target as HTMLElement | null)?.tagName,
      })
      if (!action) return
      e.preventDefault()
      if (action === 'forward') goForward()
      else if (action === 'back') goBackward()
      else if (action === 'start') goToStart()
      else goToEnd()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [goForward, goBackward, goToStart, goToEnd])

  const moveListRef = useRef<HTMLDivElement>(null)
  const selectedPly = previewPly ?? currentPly
  const selectedMove = moves[selectedPly - 1]
  const positionLabel = selectedMove
    ? `${previewPly === null ? 'After' : 'Before'} ${Math.ceil(selectedPly / 2)}${selectedPly % 2 ? '.' : '…'} ${selectedMove.san}`
    : 'Starting position'
  const listStop = tabStopPly(selectedPly, totalPlies)
  const onMoveListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const next = moveListKey(e.key, currentPly, totalPlies)
    if (next === null) return
    e.preventDefault()
    e.stopPropagation()
    goTo(next)
  }
  useEffect(() => {
    const list = moveListRef.current
    if (!list || !list.contains(document.activeElement)) return
    list.querySelector<HTMLButtonElement>(`button[data-ply="${listStop}"]`)?.focus({ preventScroll: true })
  }, [listStop])

  const setActiveMoveRef = useCallback(
    (node: HTMLButtonElement | null) => {
      const list = moveListRef.current
      if (node && list) scrollListToMove(list, node, 'auto')
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedPly]
  )

  const { standAloneIds, rootBlunderIds, alreadyLostIds, notRealIds } = useMemo(() => {
    const ids = { standAloneIds: new Set<string>(), rootBlunderIds: new Set<string>(), alreadyLostIds: new Set<string>(), notRealIds: new Set<string>() }
    for (const c of causalChains) {
      const v = reviewChainVerdict(c, moves, game.user_color)
      if (v === 'real') continue
      ids.notRealIds.add(c.id)
      if (v === 'stands_alone') ids.standAloneIds.add(c.id)
      else if (v === 'root_blunder') ids.rootBlunderIds.add(c.id)
      else ids.alreadyLostIds.add(c.id)
    }
    return ids
  }, [causalChains, moves, game.user_color])
  const chainGroups = useMemo(
    () => groupChains(causalChains, standAloneIds, { rootBlunder: rootBlunderIds, alreadyLost: alreadyLostIds }),
    [causalChains, standAloneIds, rootBlunderIds, alreadyLostIds]
  )
  const realChainCount = chainGroups.filter((g) => g.kind === 'chain').length
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set())
  const [activeNodePly, setActiveNodePly] = useState<number | null>(null)

  const clock = useMemo(() => reviewClock(game.pgn, moves), [game.pgn, moves])
  const playable = useMemo(
    () => (takeOver ? takeOverPlies(game.pgn, game.user_color) : null),
    [takeOver, game.pgn, game.user_color]
  )
  const takeOverLink = takeOverHref(takeOver, game.id, currentPly, playable)
  const judgedMoves = useMemo(() => withJudgement(moves), [moves])
  const chances = useMemo(
    () => missedChances(moves, game.user_color, showRecorder ? { result: game.result } : undefined),
    [moves, game.user_color, showRecorder, game.result]
  )
  const chancePlies = useMemo(() => new Set(chances.map((c) => c.replyPly)), [chances])
  const mistakes = useMemo(() => mistakePlies(judgedMoves, game.user_color, chancePlies), [judgedMoves, game.user_color, chancePlies])
  const timeBars = useMemo(
    () =>
      clock
        ? timeStripBars({ moves, clock, userColor: game.user_color, marks: stripMarks(causalChains, judgedMoves, notRealIds) })
        : null,
    [clock, moves, judgedMoves, game.user_color, causalChains, notRealIds]
  )

  const boardRowRef = useRef<HTMLDivElement>(null)

  const showPositionBefore = useCallback(
    (ply: number, brush: string) => {
      setPreviewPly(ply)
      setCurrentPly(Math.max(0, ply - 1))
      setActiveChainId(null)
      const moveData = moves.find((m) => m.ply_number === ply)
      const sq = moveData ? getMoveSquares(moveData.fen_before, moveData.san) : null
      setBoardShapes(sq ? [{ orig: sq.from, dest: sq.to, brush }] : [])
      bringBoardIntoView(boardRowRef.current)
    },
    [moves]
  )

  const openChainAt = useCallback(
    (rootPly: number) => {
      const chain = chainAtRoot(causalChains.filter((c) => !alreadyLostIds.has(c.id)), rootPly, notRealIds)
      if (!chain) {
        if (moves.some((m) => m.ply_number === rootPly)) showPositionBefore(rootPly, 'chain_blunder')
        return
      }
      const alone = notRealIds.has(chain.id)
      const ply = standAloneIds.has(chain.id) ? chain.terminal_blunder_ply : chain.root_move_ply
      showPositionBefore(ply, alone ? 'chain_blunder' : 'chain_root')
      setActiveChainId(chain.id)
      setActiveNodePly(ply)
    },
    [causalChains, standAloneIds, notRealIds, alreadyLostIds, showPositionBefore, moves]
  )

  useEffect(() => {
    if (initialChainRootPly === null) return
    openChainAt(initialChainRootPly)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChainRootPly])

  const { moment, slip, why } = useMemo(() => {
    const input = {
      recorder: showRecorder,
      result: game.result,
      userColor: game.user_color,
      chains: causalChains,
      moves,
      spent: clock?.spent,
      pgn: game.pgn,
    }
    const moment = keyMoment(input)
    return {
      moment,
      why: showMoveWhy && moment && moment.kind !== 'won' && game.user_color
        ? turningMoveWhy(moves, moment.ply, game.user_color) : null,
      slip: game.result === 'win' ? costlyMoment(input) : null,
    }
  }, [game.result, game.user_color, game.pgn, causalChains, moves, clock, showMoveWhy, showRecorder])

  const handleChainNodeClick = useCallback(
    (ply: number, chainId: string, brush: string) => {
      showPositionBefore(ply, brush)
      setActiveChainId(chainId)
      setActiveNodePly(ply)
    },
    [showPositionBefore]
  )

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; white: Move; black: Move | null }> = []
    let i = 0
    while (i < judgedMoves.length) {
      const w = judgedMoves[i]
      if (w.ply_number % 2 === 0) {
        pairs.push({ num: Math.ceil(w.ply_number / 2), white: w, black: null })
        i++
      } else {
        pairs.push({
          num: Math.ceil(w.ply_number / 2),
          white: w,
          black: judgedMoves[i + 1] ?? null,
        })
        i += 2
      }
    }
    return pairs
  }, [judgedMoves])

  const resultLabel =
    game.result === 'win' ? 'Win' : game.result === 'loss' ? 'Loss' : 'Draw'
  const resultBg =
    game.result === 'win'
      ? 'rgb(var(--good-rgb) / 0.14)'
      : game.result === 'loss'
        ? 'rgb(var(--blunder-rgb) / 0.12)'
        : 'rgb(var(--text-rgb) / 0.06)'
  const resultColor =
    game.result === 'win'
      ? 'var(--good)'
      : game.result === 'loss'
        ? 'var(--blunder)'
        : 'var(--text-muted)'

  const [boardSize, setBoardSize] = useState(reviewBoardSize(0))
  useEffect(() => {
    const el = boardRowRef.current
    if (!el) return
    const measure = () => setBoardSize(reviewBoardSize(el.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const judgedSelected = selectedPly > 0 ? judgedMoves[selectedPly - 1] : undefined
  const note =
    judgedSelected && analysis
      ? moveNote({
          move: judgedSelected,
          userColor: game.user_color,
          spentMs: clock?.spent.get(judgedSelected.ply_number),
          missedChance: chancePlies.has(judgedSelected.ply_number),
        })
      : null
  const prevMistake = stepMistake(mistakes, selectedPly, -1)
  const nextMistake = stepMistake(mistakes, selectedPly, 1)
  const goToMistake = (ply: number | null) => {
    if (ply === null) return
    showPositionBefore(ply, 'chain_blunder')
  }

  const material = useMemo(
    () => (showRecorder ? materialByPly(moves.map(m => ({ ply_number: m.ply_number, san: m.san, fen_before: m.fen_before, fen_after: m.fen_after }))) : null),
    [showRecorder, moves]
  )
  const heat = useMemo(
    () => (showRecorder ? clockHeat({ pgn: game.pgn, moves, userColor: game.user_color }) : null),
    [showRecorder, game.pgn, moves, game.user_color]
  )
  const markByPly = useMemo(
    () => new Map<number, MarkKind>(showRecorder ? recorderMarks(judgedMoves, game.user_color).map((m) => [m.ply, m.kind] as [number, MarkKind]) : []),
    [showRecorder, judgedMoves, game.user_color]
  )
  const incident = useMemo(
    () => (showRecorder ? incidentReport({ moment, why, moves: judgedMoves, userColor: game.user_color, heat }) : null),
    [showRecorder, moment, why, judgedMoves, game.user_color, heat]
  )
  const incidentView = useMemo(
    () => incident && {
      ...incident,
      sentences: incident.sentences.map(reviewStanding),
      slide: incident.slide && { ...incident.slide, sentence: reviewStanding(incident.slide.sentence) },
    },
    [incident]
  )
  const chancesView = useMemo(() => chances.map((c) => ({ ...c, sentence: reviewStanding(c.sentence) })), [chances])
  const walkInput = useMemo<WalkInput>(
    () => ({ moment, moves, userColor: game.user_color, result: game.result, pgn: game.pgn, slide: incident?.slide ?? null }),
    [moment, moves, game.user_color, game.result, game.pgn, incident]
  )
  const stops = useMemo(() => (showRecorder ? walkStops(walkInput) : []), [showRecorder, walkInput])
  const exerciseTurnPly = replyExercise
    ? moves.find(m => m.fen_after === replyExercise.prompt.fen && m.san === replyExercise.prompt.turningSan)?.ply_number ?? null
    : null
  const exerciseAt = replyExerciseStop(stops, exerciseTurnPly)
  const [scanStop, setScanStop] = useState<number | null | undefined>(undefined)
  const [walkAt, setWalkAt] = useState<number | null>(null)
  const [exerciseOpen, setExerciseOpen] = useState(false)
  const walkOpener = useRef<HTMLButtonElement>(null)
  const walkHeading = useRef<HTMLHeadingElement>(null)
  const walkStop = walkAt === null ? null : stops[walkAt] ?? null

  const showStop = useCallback(
    (i: number) => {
      const stop = stops[i]
      if (!stop || !moment) return
      setWalkAt(i)
      const view = stopBoard(stop, moment)
      if (view.mode === 'before') showPositionBefore(view.ply, view.brush)
      else {
        goTo(view.ply)
        bringBoardIntoView(boardRowRef.current)
      }
      requestAnimationFrame(() => bringPanelIntoView(walkHeading.current?.closest<HTMLElement>('.review-walk') ?? null))
    },
    [stops, moment, showPositionBefore, goTo]
  )
  const leaveWalk = useCallback(() => {
    setWalkAt(null)
    setExerciseOpen(false)
    walkOpener.current?.focus()
  }, [])
  const onWalkAction = useCallback(
    (action: WalkAction) => {
      if (walkAt === null) return
      const next = walkIndex(action, walkAt, stops.length)
      if (next === null) leaveWalk()
      else if (next !== walkAt) showStop(next)
    },
    [walkAt, stops.length, leaveWalk, showStop]
  )
  const openWalk = useCallback(() => {
    setExerciseOpen(false)
    showStop(0)
  }, [showStop])
  const walkOpen = walkAt !== null
  useEffect(() => {
    if (walkOpen) walkHeading.current?.focus({ preventScroll: true })
  }, [walkOpen])
  useEffect(() => {
    if (walkAt === null || exerciseOpen) return
    const active = document.activeElement
    if (!active || active === document.body) walkHeading.current?.focus({ preventScroll: true })
  }, [walkAt, exerciseOpen])
  useEffect(() => {
    if (!walkStop || !moment || exerciseOpen) return
    const view = stopBoard(walkStop, moment)
    const showing = view.mode === 'before'
      ? previewPly === view.ply
      : previewPly === null && currentPly === view.ply
    if (!showing) setWalkAt(null)
  }, [walkStop, moment, exerciseOpen, previewPly, currentPly])
  const closeExercise = useCallback(() => {
    setExerciseOpen(false)
    const reply = stops.findIndex(s => s.role === 'reply')
    if (reply >= 0) showStop(reply)
    requestAnimationFrame(() => walkHeading.current?.focus({ preventScroll: true }))
  }, [stops, showStop])

  const phases = (
    analysis &&
          (analysis.opening_accuracy !== null ||
            analysis.middlegame_accuracy !== null ||
            analysis.endgame_accuracy !== null) && (
            <section className="review-phases" aria-labelledby="review-phases-title">
              <h2 id="review-phases-title">Accuracy by phase</h2>
              <div className="review-phase-values"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 8,
              }}
            >
              {(
                [
                  { label: 'Opening', val: analysis.opening_accuracy },
                  { label: 'Middlegame', val: analysis.middlegame_accuracy },
                  { label: 'Endgame', val: analysis.endgame_accuracy },
                ] as const
              ).map(({ label, val }) => (
                <div
                  key={label}
                  style={{
                    padding: '14px 8px 12px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      fontSize: 20,
                      fontWeight: 700,
                      fontFamily: 'JetBrains Mono, monospace',
                      color:
                        val === null
                          ? 'var(--text-dim)'
                          : val >= 85
                            ? 'var(--good)'
                            : val >= 65
                              ? 'var(--gold)'
                              : 'var(--mistake)',
                      lineHeight: 1,
                    }}
                  >
                    {val !== null ? `${val.toFixed(0)}%` : '—'}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: 'var(--text-dim)',
                      marginTop: 4,
                      letterSpacing: '0.06em',

                    }}
                  >
                    {label}
                  </div>
                </div>
              ))}
              </div>
            </section>
          )
  )

  const unanalysed = (
    !analysis && (
          <div
            className="review-unanalysed"
            style={{
              padding: '24px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              textAlign: 'center',
            }}
          >
            <p
              style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}
            >
              This game hasn&apos;t been analyzed yet.
            </p>
            <p
              style={{
                color: 'var(--text-dim)',
                fontSize: 12,
                margin: '6px 0 16px',
              }}
            >
              Move through the game with the board controls above.
            </p>
            {!game.is_analyzed && <a
              href="/games"
              data-testid="analyze-from-games"
              style={{
                display: 'inline-block',
                padding: '8px 20px',
                background: 'var(--gold)',
                color: 'var(--on-accent)',
                textDecoration: 'none',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Analyze it from your games
            </a>}
          </div>
        )
  )

  const header = (
        <div
          className="review-header"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <h1 style={{ fontWeight: 500, color: 'var(--text)', margin: 0 }}>
                  vs {game.opponent_username || 'Unknown'}
                </h1>
                <span
                  style={{
                    padding: '2px 9px',
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: '0.04em',
                    background: resultBg,
                    color: 'var(--text)',
                    border: `1px solid ${resultColor}`,
                  }}
                >
                  {resultLabel}
                </span>
              </div>
              <div
                style={{
                  marginTop: 5,
                  display: 'flex',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {formatDate(game.played_at, timeZone)}
                </span>
                {game.time_control && (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {formatTimeControl(game.time_control)}
                  </span>
                )}
                <span
                  style={{
                    fontSize: 11,
                    color: 'var(--text-dim)',
                    textTransform: 'capitalize',
                  }}
                >
                  {orientation}
                </span>
              </div>
              {game.opening_name && (
                <p
                  style={{
                    marginTop: 5,
                    fontSize: 12,
                    color: 'var(--text-dim)',
                  }}
                >
                  {game.opening_name}
                </p>
              )}
            </div>

            {analysis?.overall_accuracy !== null &&
              analysis?.overall_accuracy !== undefined && (
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div
                    style={{
                      fontSize: 26,
                      fontWeight: 700,
                      color: 'var(--gold)',
                      fontFamily: 'JetBrains Mono, monospace',
                      lineHeight: 1,
                    }}
                  >
                    {analysis.overall_accuracy.toFixed(0)}
                    <span style={{ fontSize: 14 }}>%</span>
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: 'var(--text-dim)',
                      marginTop: 3,
                      letterSpacing: '0.08em',
                    }}
                  >
                    accuracy
                  </div>
                </div>
              )}
          </div>

          {(game.user_rating_at_time ?? game.opponent_rating_at_time) && (
            <div
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--border)',
                display: 'flex',
                gap: 16,
                fontSize: 12,
              }}
            >
              {game.user_rating_at_time && (
                <span style={{ color: 'var(--text-muted)' }}>
                  You:{' '}
                  <strong style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono, monospace' }}>
                    {game.user_rating_at_time}
                  </strong>
                </span>
              )}
              {game.opponent_rating_at_time && (
                <span style={{ color: 'var(--text-muted)' }}>
                  Opp:{' '}
                  <strong style={{ color: 'var(--text)', fontFamily: 'JetBrains Mono, monospace' }}>
                    {game.opponent_rating_at_time}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>
  )

  if (showRecorder) {
    const walkSaidRaw = walkStop ? walkSentence(walkStop, walkInput) : null
    const walkSaid = walkSaidRaw === null ? null : reviewStanding(walkSaidRaw)
    const walkLabel = walkStop?.role === 'before_turn' && moment
      ? `Before ${Math.ceil(moment.ply / 2)}${moment.ply % 2 ? '.' : '…'} ${moment.san}`
      : positionLabel
    const atIncidentPosition = !!incident && previewPly === incident.ply
    const redesignNote =
      judgedSelected && analysis && !walkStop && !atIncidentPosition
        ? moveNote({ move: judgedSelected, userColor: game.user_color, missedChance: chancePlies.has(judgedSelected.ply_number) })
        : null
    return (
      <div className="review-layout review-redesign" data-review="recorder">
        <ReviewHeader
          opponent={game.opponent_username || 'Unknown'}
          resultLabel={resultLabel}
          result={game.result === 'win' || game.result === 'loss' ? game.result : 'draw'}
          date={formatDate(game.played_at, timeZone)}
          timeControl={game.time_control ? formatTimeControl(game.time_control) : null}
          colour={orientation === 'black' ? 'Black' : 'White'}
          opening={game.opening_name || null}
          userRating={game.user_rating_at_time || null}
          opponentRating={game.opponent_rating_at_time || null}
          accuracy={analysis?.overall_accuracy ?? null}
        />

        <div className="review-left">
          {exerciseOpen && replyExercise && (
            <div className="review-walk-exercise" data-testid="walk-exercise">
              <ReplyExercise prompt={replyExercise.prompt} commitAction={replyExercise.commitAction} embedded onContinue={closeExercise} />
              <button type="button" className="review-incident-quiet" onClick={closeExercise}>Back to the walk</button>
            </div>
          )}
          <div className="review-board-block" hidden={exerciseOpen}>
            <div ref={boardRowRef} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', overflow: 'hidden', scrollMarginTop: 'var(--review-scroll-inset, 0px)' }}>
              {evaluated && <EvalBar cp={currentEval} height={boardSize} flipped={isFlipped} words={currentWords} />}
              <div className="board-placeholder" style={{ width: boardSize, height: boardSize, flexShrink: 0 }}>
                <ChessBoard
                  fen={currentFen}
                  orientation={orientation}
                  lastMove={lastMoveSquares}
                  shapes={shownShapes}
                  size={boardSize}
                />
              </div>
            </div>
            <div className="review-trays">
              <CapturedTrays moves={moves} ply={currentPly} userColor={game.user_color} />
            </div>
            <div className="review-transport">
              <div className="review-transport-read">
                <p className="review-position" aria-live="polite">{walkLabel}</p>
                {currentWords && currentReceipt ? (
                  <details className="review-eval">
                    <summary>{reviewStanding(currentWords)}</summary>
                    <span className="review-eval-receipt">{currentReceipt}</span>
                  </details>
                ) : (
                  <span className="review-eval-none">—</span>
                )}
              </div>
              <div className="review-transport-keys">
                {(
                  [
                    { label: '⏮', fn: goToStart, title: REVIEW_KEY_HINT.start, name: 'First position' },
                    { label: '←', fn: goBackward, title: REVIEW_KEY_HINT.back, name: 'Previous move' },
                    { label: '→', fn: goForward, title: REVIEW_KEY_HINT.forward, name: 'Next move' },
                    { label: '⏭', fn: goToEnd, title: REVIEW_KEY_HINT.end, name: 'Last position' },
                  ] as const
                ).map(({ label, fn, title, name }) => (
                  <button key={label} type="button" onClick={fn} title={title} aria-label={name} className="review-nav-btn review-redesign-nav">
                    <span aria-hidden>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {walkStop && walkAt !== null ? (
              <WalkPanel ref={walkHeading} stops={stops} index={walkAt} sentence={walkSaid} lit={lit}
                onAction={onWalkAction}
                onExercise={walkAt === exerciseAt ? () => setExerciseOpen(true) : null} />
            ) : (
              <>
                {redesignNote && (
                  <div className="review-note" data-tone={redesignNote.tone}>
                    <p className="review-note-title">{redesignNote.title}</p>
                    <p className="review-note-text">{reviewStanding(redesignNote.text)}</p>
                  </div>
                )}
                {mistakes.length > 0 && (
                  <div className="review-mistake-steps" role="group" aria-labelledby="review-steps-caption">
                    <span id="review-steps-caption" className="review-steps-caption">Your mistakes and missed chances</span>
                    <button type="button" onClick={() => goToMistake(prevMistake)} aria-disabled={prevMistake === null || undefined}>
                      ← Previous
                    </button>
                    <button type="button" onClick={() => goToMistake(nextMistake)} aria-disabled={nextMistake === null || undefined}>
                      Next →
                    </button>
                  </div>
                )}
              </>
            )}

          </div>

          {takeOverLink && (
            <div className="review-take-over" style={{ paddingLeft: 22 }}>
              <a href={takeOverLink} data-testid="take-over" className="review-redesign-take-over">Play on from here</a>
            </div>
          )}
        </div>

        <div className="review-right">
          <Recorder
            gameId={game.id}
            moves={moves}
            pgn={game.pgn}
            userColor={game.user_color}
            result={game.result}
            chains={causalChains}
            material={material}
            heat={heat}
            currentPly={currentPly}
            onSeek={(ply) => goTo(ply)}
            onScanEnd={setScanStop}
          />

          <IncidentReport
            incident={incidentView}
            chances={chancesView}
            hasPly={(ply) => moves[ply - 1]?.ply_number === ply}
            lit={lit}
            showPositionBefore={showPositionBefore}
            replayHref={moment ? takeOverHref(takeOver, game.id, moment.ply - 1, playable) : null}
            atIncident={!!incident && previewPly === incident.ply}
            sanAt={(ply) => moves.find((m) => m.ply_number === ply)?.san ?? null}
            scanStop={scanStop}
            walk={incident && stops.length > 0 ? { open: walkOpen, onOpen: openWalk, openerRef: walkOpener } : null}
            maiaSlot={visibility.length > 0 ? (
              <details className="review-maia-tray">
                <summary>Missed moves at this rating</summary>
                <VisibilityList claims={visibility} inTray
                  onShow={ply => showPositionBefore(ply, 'chain_blunder')} />
              </details>
            ) : null}
          />

          <section className="review-scoresheet" aria-labelledby="review-moves-title">
            <h2 id="review-moves-title">Moves</h2>
            <div
              ref={moveListRef}
              className="review-moves"
              role="group"
              aria-label="Moves. Use the arrow keys to step through them, Home and End for the start and the end."
              onKeyDown={onMoveListKey}
              style={{ padding: '3px 0', maxHeight: 300, overflowY: 'auto' }}
            >
              {movePairs.length === 0 && (
                <p style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text-dim)' }}>No moves loaded.</p>
              )}
              {movePairs.map(({ num, white, black }) => (
                <div key={num} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 1fr', alignItems: 'center' }}>
                  <span style={{ padding: '0 6px', fontSize: 11, color: 'var(--text-dim)', fontFamily: 'JetBrains Mono, monospace', textAlign: 'right', lineHeight: '26px' }}>
                    {num}.
                  </span>
                  <MoveCell
                    move={white}
                    quiet
                    mark={markByPly.get(white.ply_number) ?? null}
                    isActive={selectedPly === white.ply_number}
                    onClick={() => goTo(white.ply_number)}
                    tabIndex={listStop === white.ply_number ? 0 : -1}
                    ref={selectedPly === white.ply_number ? setActiveMoveRef : undefined}
                  />
                  {black ? (
                    <MoveCell
                      move={black}
                      quiet
                      mark={markByPly.get(black.ply_number) ?? null}
                      isActive={selectedPly === black.ply_number}
                      onClick={() => goTo(black.ply_number)}
                      tabIndex={listStop === black.ply_number ? 0 : -1}
                      ref={selectedPly === black.ply_number ? setActiveMoveRef : undefined}
                    />
                  ) : (
                    <div />
                  )}
                </div>
              ))}
            </div>
          </section>

          {analysis && (analysis.opening_accuracy !== null || analysis.middlegame_accuracy !== null || analysis.endgame_accuracy !== null) && (
            <PhaseSummary opening={analysis.opening_accuracy} middlegame={analysis.middlegame_accuracy} endgame={analysis.endgame_accuracy} />
          )}

          {slip && (
            <MomentCard moment={slip} id="costly-move" lit={lit} showPositionBefore={showPositionBefore}
              title={incidentReport({ moment: slip, why: null, moves: judgedMoves, userColor: game.user_color, heat })?.title}
              words={incidentReport({ moment: slip, why: null, moves: judgedMoves, userColor: game.user_color, heat })?.sentences.map(reviewStanding)} />
          )}

          {unanalysed}
          <TrainingReturnLine when={trainingReturn} />
        </div>
      </div>
    )
  }

  return (
    <div
      className="review-layout"
    >
        {header}

      <div
        className="review-left"
      >
        {moment && (
          <a className="review-moment-link" href="#key-moment-title">
            {keyMomentTitle(moment)} · {moment.san}
          </a>
        )}
        <div ref={boardRowRef} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', overflow: 'hidden', scrollMarginTop: 'var(--review-scroll-inset, 0px)' }}>
          {evaluated && <EvalBar cp={currentEval} height={boardSize} flipped={isFlipped} words={currentWords} />}
          <div className="board-placeholder" style={{ width: boardSize, height: boardSize, flexShrink: 0 }}>
            <ChessBoard
              fen={currentFen}
              orientation={orientation}
              lastMove={lastMoveSquares}
              shapes={shownShapes}
              size={boardSize}
            />
          </div>
        </div>

        <p className="review-position" aria-live="polite">{positionLabel}</p>

        {note && (
          <div className="review-note" data-tone={note.tone} aria-live="polite">
            <p className="review-note-title">{note.title}</p>
            <p className="review-note-text">{note.text}</p>
          </div>
        )}
        {mistakes.length > 0 && (
          <div className="review-mistake-steps" role="group" aria-label="Step through your mistakes">
            <button type="button" onClick={() => goToMistake(prevMistake)} disabled={prevMistake === null}>
              ← Previous mistake
            </button>
            <span className="review-mistake-count">
              {mistakes.length} {mistakes.length === 1 ? 'mistake' : 'mistakes'} in this game
            </span>
            <button type="button" onClick={() => goToMistake(nextMistake)} disabled={nextMistake === null}>
              Next mistake →
            </button>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            rowGap: 8,
            paddingLeft: 22,
          }}
        >
          {currentWords && currentReceipt ? (
            <details className="review-eval" style={{ fontSize: 12, minWidth: 48 }}>
              <summary style={{ cursor: 'pointer', color: 'var(--text)' }}>{currentWords}</summary>
              <span
                style={{
                  display: 'block',
                  marginTop: 4,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 11,
                  color: 'var(--text-muted)',
                }}
              >
                {currentReceipt}
              </span>
            </details>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--text-dim)', minWidth: 48 }}>—</span>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            {(
              [
                { label: '⏮', fn: goToStart, title: 'Start', name: 'First position' },
                { label: '←', fn: goBackward, title: 'Prev (←)', name: 'Previous move' },
                { label: '→', fn: goForward, title: 'Next (→)', name: 'Next move' },
                { label: '⏭', fn: goToEnd, title: 'End', name: 'Last position' },
              ] as const
            ).map(({ label, fn, title, name }) => (
              <button
                key={label}
                type="button"
                onClick={fn}
                title={title}
                aria-label={name}
                className="review-nav-btn"
                style={{
                  width: 34,
                  height: 34,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: 13,
                  transition: 'border-color 0.15s, color 0.15s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--gold)'
                  e.currentTarget.style.color = 'var(--gold)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)'
                  e.currentTarget.style.color = 'var(--text-muted)'
                }}
              >
                <span aria-hidden>{label}</span>
              </button>
            ))}
          </div>

          <span
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 11,
              color: 'var(--text-dim)',
              minWidth: 48,
              textAlign: 'right',
            }}
          >
            {currentPly}/{totalPlies}
          </span>
        </div>

        {showEvalGraph && (
          <EvalGraph moves={moves} userColor={game.user_color} momentPly={moment?.ply ?? null}
            currentPly={currentPly} width={boardSize} onSelect={goTo} />
        )}

        {timeBars && (
          <div style={{ paddingLeft: 22 }}>
            <TimeStrip bars={timeBars} currentPly={currentPly} width={boardSize} onSelect={goTo} />
          </div>
        )}

        {takeOverLink && (
          <div className="review-take-over" style={{ paddingLeft: 22 }}>
            <a
              href={takeOverLink}
              data-testid="take-over"
              style={{
                fontSize: 13,
                color: 'var(--brass)',
                textDecoration: 'none',
                borderBottom: '1px solid var(--border-strong)',
                paddingBottom: 1,
              }}
            >
              Take over from here
            </a>
          </div>
        )}

      </div>

      <div
        className="review-right"
      >
        {phases}

        {moment && (
          <MomentCard
            moment={moment}
            why={why}
            replayHref={takeOverHref(takeOver, game.id, moment.ply - 1, playable)}
            id="key-moment"
            lit={lit}
            showPositionBefore={showPositionBefore}
          >
            {showSlideBoards && moment.kind === 'decided' && moment.terminal && game.user_color && (
              <SlideBoards moves={moves} orientation={game.user_color} rootPly={moment.ply} terminalPly={moment.terminal.ply} />
            )}
            {relatedBoards.length > 0 && <RelatedGameBoards boards={relatedBoards} />}
          </MomentCard>
        )}

        {chances.length > 0 && (
          <section className="review-chances" aria-labelledby="review-chances-title">
            <h2 id="review-chances-title">Chances you missed</h2>
            <ul className="space-y-2">
              {chances.map(chance => (
                <li key={chance.replyPly} className="text-sm text-text">
                  <p><LitProse text={chance.sentence} lit={lit} /></p>
                  {moves[chance.replyPly - 1]?.ply_number === chance.replyPly && (
                    <button type="button" className="min-h-11 text-gold underline"
                      onClick={() => showPositionBefore(chance.replyPly, 'chain_blunder')}>
                      Show move {chance.moveNumber}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <VisibilityList claims={visibility}
          onShow={ply => { if (moves.some(m => m.ply_number === ply)) showPositionBefore(ply, 'chain_blunder') }} />

        <section className="review-scoresheet" aria-labelledby="review-moves-title">
          <h2 id="review-moves-title">Moves</h2>
        <div
          ref={moveListRef}
          className="review-moves"
          role="group"
          aria-label="Moves. Use the arrow keys to step through them, Home and End for the start and the end."
          onKeyDown={onMoveListKey}
          style={{
            padding: '3px 0',
            maxHeight: 300,
            overflowY: 'auto',
          }}
        >
          {movePairs.length === 0 && (
            <p
              style={{
                padding: '12px 16px',
                fontSize: 13,
                color: 'var(--text-dim)',
              }}
            >
              No moves loaded.
            </p>
          )}
          {movePairs.map(({ num, white, black }) => (
            <div
              key={num}
              style={{
                display: 'grid',
                gridTemplateColumns: '28px 1fr 1fr',
                alignItems: 'center',
              }}
            >
              <span
                style={{
                  padding: '0 6px',
                  fontSize: 11,
                  color: 'var(--text-dim)',
                  fontFamily: 'JetBrains Mono, monospace',
                  textAlign: 'right',
                  lineHeight: '26px',
                }}
              >
                {num}.
              </span>
              <MoveCell
                move={white}
                isActive={selectedPly === white.ply_number}
                onClick={() => goTo(white.ply_number)}
                tabIndex={listStop === white.ply_number ? 0 : -1}
                clockMs={clock?.remaining.get(white.ply_number)}
                ref={
                  selectedPly === white.ply_number ? setActiveMoveRef : undefined
                }
              />
              {black ? (
                <MoveCell
                  move={black}
                  isActive={selectedPly === black.ply_number}
                  onClick={() => goTo(black.ply_number)}
                  tabIndex={listStop === black.ply_number ? 0 : -1}
                  clockMs={clock?.remaining.get(black.ply_number)}
                  ref={
                    selectedPly === black.ply_number
                      ? setActiveMoveRef
                      : undefined
                  }
                />
              ) : (
                <div />
              )}
            </div>
          ))}
        </div>
        </section>

        {slip && (
          <MomentCard moment={slip} id="costly-move" lit={lit} showPositionBefore={showPositionBefore} />
        )}

        {chainGroups.length > 0 && (
          <div
            className="review-chains"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  letterSpacing: '0.1em',

                  color: 'var(--gold)',
                  fontWeight: 600,
                }}
              >
                How it slipped
              </span>
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--text-dim)',
                  marginLeft: 'auto',
                }}
              >
                {realChainCount > 0 && (
                  <>
                    {realChainCount} chain
                    {realChainCount !== 1 ? 's' : ''} detected
                  </>
                )}
              </span>
            </div>

            <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {chainGroups.map((group, groupIdx) => {
                const sentence = groupSentence(group)
                const open = expandedGroups.has(group.key)
                const isActive = group.chainIds.includes(activeChainId ?? '')
                const nodeButton = (
                  move: { ply: number; san: string; moveNumber: number },
                  kind: 'root' | 'mid' | 'terminal',
                  chainId: string
                ) => {
                  const brush = kind === 'root' ? 'chain_root' : kind === 'terminal' ? 'chain_blunder' : 'chain_mid'
                  const pressed = isActive && activeNodePly === move.ply
                  return (
                    <button
                      key={`${kind}-${move.ply}`}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => handleChainNodeClick(move.ply, chainId, brush)}
                      className="chain-node"
                      style={{
                        minWidth: 84,
                        padding: '8px 10px',
                        background: pressed ? 'var(--surface-2)' : 'var(--surface-3)',
                        border: `1px solid ${
                          kind === 'root'
                            ? 'rgb(var(--accent-rgb) / 0.45)'
                            : kind === 'terminal'
                              ? 'rgb(var(--blunder-rgb) / 0.45)'
                              : 'var(--border)'
                        }`,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          display: 'block',
                          fontSize: 9,
                          letterSpacing: '0.06em',
                          color: kind === 'root' ? 'var(--gold-dim)' : kind === 'terminal' ? 'var(--text)' : 'var(--text-dim)',
                          fontWeight: 600,
                          marginBottom: 3,
                        }}
                      >
                        {kind === 'root' ? 'Root' : kind === 'terminal' ? 'Blunder' : 'Move'} · move {move.moveNumber}
                      </span>
                      <span
                        style={{
                          display: 'block',
                          fontFamily: 'JetBrains Mono, monospace',
                          fontSize: 14,
                          fontWeight: 600,
                          color: kind === 'root' ? 'var(--gold)' : 'var(--text)',
                        }}
                      >
                        {move.san}
                      </span>
                    </button>
                  )
                }
                const arrow = (key: string) => (
                  <span key={key} aria-hidden style={{ padding: '0 6px', fontSize: 12, color: 'var(--text-dim)', alignSelf: 'center' }}>
                    →
                  </span>
                )

                return (
                  <div key={group.key} data-chain-group={group.key}>
                    {groupIdx > 0 && <div style={{ height: 1, background: 'var(--border)', marginBottom: 16 }} />}
                    <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
                      <LitProse text={sentence} lit={lit} />
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: 6 }}>
                      {group.kind === 'alone' ? (
                        nodeButton(group.blunder, 'terminal', group.blunder.chainId)
                      ) : (
                        <>
                          {nodeButton(group.root, 'root', group.chainIds[0])}
                          {arrow('a1')}
                          {group.middle.length > 0 && (
                            <>
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() =>
                                  setExpandedGroups((prev) => {
                                    const next = new Set(prev)
                                    if (next.has(group.key)) next.delete(group.key)
                                    else next.add(group.key)
                                    return next
                                  })
                                }
                                style={{
                                  padding: '8px 10px',
                                  background: 'none',
                                  border: '1px dashed var(--border-strong)',
                                  color: 'var(--text-muted)',
                                  fontSize: 12,
                                  cursor: 'pointer',
                                }}
                              >
                                {middleLabel(group.middle.length)}
                              </button>
                              {open && group.middle.map((m) => nodeButton(m, 'mid', group.chainIds[0]))}
                              {arrow('a2')}
                            </>
                          )}
                          {group.blunders.map((b) => nodeButton(b, 'terminal', b.chainId))}
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {unanalysed}
        <TrainingReturnLine when={trainingReturn} />
      </div>
    </div>
  )
}
