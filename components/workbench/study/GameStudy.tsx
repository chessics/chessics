'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Chess } from 'chess.js'
import { ArrowRight, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { useLitSquares } from '@/components/board/lit-squares'
import { hasEngineEvals } from '@/lib/diagnosis/sittings'
import { chainAtRoot, reviewChainVerdict } from '@/lib/review/chain-roots'
import { followEnd } from '@/lib/review/board-fact'
import { reviewSlides } from '@/lib/review/slide'
import { evalWords } from '@/lib/review/eval-words'
import { withGrades } from '@/lib/review/grades'
import { keyMoment } from '@/lib/review/key-moment'
import { betterLineOf, betterSentence, gradeGroups, howItEnded, isOwn, keyPlies, moveLabel, moveMarks, readMove, verdict, type GradeGroup } from '@/lib/review/moments'
import { REVIEW_KEY_HINT, reviewKeyAction } from '@/lib/review/review-keys'
import type { BetterMove } from '@/lib/review/better-move'
import { askBetterMoveAt } from '@/lib/review/ask-better-move'
import { accuracyFigures } from '@/lib/review/solo/accuracy'
import { estimateFigure, estimatesOf, isEstimate } from '@/lib/review/played-like-view'
import { takeOverHref, takeOverPlies } from '@/lib/review/take-over'
import { formatTimeControl } from '@/lib/review/time-control'
import { reviewStanding } from '@/lib/review/words'
import { prefersReducedMotion } from '@/lib/motion'
import { takeFocusIfLost } from '@/components/training/focus'
import { plainPress, reviewAt } from '@/lib/play/return'
import { byKeyboard, useKeyboardMark } from '@/lib/use-keyboard-mark'
import NearYou, { PlayedNearYou } from '@/components/maia/NearYou'
import { TrainingReturnLine, type GameReviewProps } from '../GameReviewClient'
import type { Better } from './BetterButton'
import GameLine from './GameLine'
import MomentCard from './MomentCard'
import MoveSheet from './MoveSheet'
import Stats from './Stats'
import StudyBoard from './StudyBoard'
import Summary, { GRADE_WORDS } from './Summary'
import './study.css'

const ReplyExercise = dynamic(() => import('../ReplyExercise'), { ssr: false })

const VIEWS = ['Summary', 'Moments', 'Moves', 'Stats'] as const
type View = typeof VIEWS[number]

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const HOLD_MS = 520
const TRACE_LEAD = 180
const TRACE_MS = 1200
const TRACE_MIN = 200
const TRACE_MAX = 340
const STEP_MS = 850
const REST_MS = 170

interface Stage {
  ply: number
  focus: number
  mode: 'after' | 'moving' | 'before' | 'better' | 'line' | 'following' | 'thread'
  stamped: boolean
  played?: boolean
  via?: number
  landed?: boolean
  step?: number
  drew?: boolean
}
const still = (ply: number): Stage => ({ ply, focus: ply, mode: 'after', stamped: false })

function moveOn(fen: string, move: string): { from: string; to: string; san: string; fen: string } | null {
  try {
    const board = new Chess(fen)
    const made = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
      ? board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }) : board.move(move)
    return made ? { from: made.from, to: made.to, san: made.san, fen: board.fen() } : null
  } catch {
    return null
  }
}

export default function GameStudy({
  game, moves: storedMoves, analysis: storedAnalysis, causalChains, trainingReturn = null,
  initialChainRootPly = null, initialPly = null, initialCard = null, initialList = null, drew = null, showBetter: cameFor = false, takeOver = null, nearYou, replyExercise = null, betterMoveUrl = null, askBetterMove = betterMoveUrl ? askBetterMoveAt(betterMoveUrl) : null, engineChoices = null, guest = false,
}: GameReviewProps) {
  const timeZone = useDisplayTimeZone()
  const color = game.user_color
  const orientation = color ?? 'white'
  const evaluated = useMemo(() => hasEngineEvals(storedMoves), [storedMoves])
  const analysis = useMemo(() => evaluated && storedAnalysis ? { ...storedAnalysis, ...accuracyFigures(storedMoves, color) } : null, [evaluated, storedAnalysis, storedMoves, color])
  const moves = useMemo(() => evaluated ? withGrades(storedMoves, engineChoices ? new Set(engineChoices) : undefined) : storedMoves.map(m => ({
    ...m, eval_before: null, eval_after: null, eval_delta: null, classification: null,
  })), [evaluated, storedMoves, engineChoices])
  const total = moves.length

  const moment = useMemo(() => evaluated ? keyMoment({
    recorder: true, result: game.result, userColor: color, chains: causalChains, moves, pgn: game.pgn,
  }) : null, [evaluated, game.result, color, causalChains, moves, game.pgn])
  const slides = useMemo(() => evaluated ? reviewSlides(causalChains, moves, color, new Set(engineChoices ?? [])) : [], [evaluated, causalChains, moves, color, engineChoices])
  const keys = useMemo(() => evaluated ? keyPlies(moves, color, moment, slides) : [], [evaluated, moves, color, moment, slides])
  const groups = useMemo(() => evaluated ? gradeGroups(moves, color) : [], [evaluated, moves, color])
  const said = useMemo(() => {
    const text = verdict({ moves, color, result: game.result, pgn: game.pgn, moment })
    return guest && evaluated && text?.ply === null && !keys.length ? { ...text, text: `No mistakes or blunders. ${text.text}` } : text
  }, [moves, color, game.result, game.pgn, moment, guest, evaluated, keys])
  const marks = useMemo(() => moveMarks(moves, color, moment, slides), [moves, color, moment, slides])
  const estimates = useMemo(() => estimatesOf(game, moves), [game, moves])
  const badges = useMemo(() => new Map(Array.from(marks, ([ply, mark]) => [ply, mark.kind] as const)), [marks])

  const door = useMemo(() => {
    if (initialCard !== null) return moves.some(m => m.ply_number === initialCard) ? initialCard : null
    if (initialChainRootPly === null) return null
    const verdicts = new Map(causalChains.map(c => [c.id, reviewChainVerdict(c, moves, color)]))
    const shown = causalChains.filter(c => verdicts.get(c.id) !== 'already_lost')
    const chain = chainAtRoot(shown, initialChainRootPly, new Set(shown.filter(c => verdicts.get(c.id) !== 'real').map(c => c.id)))
    const ply = chain && verdicts.get(chain.id) === 'stands_alone' ? chain.terminal_blunder_ply : initialChainRootPly
    return moves.some(m => m.ply_number === ply) ? ply : null
  }, [initialCard, initialChainRootPly, causalChains, moves, color])
  const moments = useMemo(() => door === null || keys.includes(door) ? keys : [...keys, door].sort((a, b) => a - b), [keys, door])

  const mine = useMemo(() => {
    const slip = door !== null && door === initialChainRootPly ? moves[door - 1] : null
    const made = slip && drew ? moveOn(slip.fen_before, drew) : null
    return made && made.san !== slip!.san ? made : null
  }, [door, initialChainRootPly, drew, moves])

  const back = initialPly !== null && initialPly <= total ? initialPly : null

  const [view, setView] = useState<View>(door !== null ? 'Moments' : evaluated && back === null ? 'Summary' : 'Moves')
  const [from, setFrom] = useState<'left' | 'right'>('right')
  const [stage, setStage] = useState<Stage>(() => door === null ? back !== null ? still(back) : { ...still(guest ? total : 0), focus: 0 } : initialCard !== null ? still(door) : { ply: door - 1, focus: door, mode: 'before', stamped: false, drew: !!mine })
  const [picked, setPicked] = useState<GradeGroup | null>(() => door === null ? null : groups.find(g => g.grade === initialList && g.plies.includes(door)) ?? null)
  const [pointed, setPointed] = useState<GradeGroup | null>(null)
  const [exercise, setExercise] = useState(false)
  const timers = useRef<number[]>([])
  const primary = useRef<HTMLButtonElement>(null)
  const squares = useRef<HTMLDivElement>(null)
  const { ply, focus, mode, stamped } = stage
  useKeyboardMark()

  const hush = useCallback(() => { timers.current.forEach(t => window.clearTimeout(t)); timers.current = [] }, [])
  useEffect(() => hush, [hush])

  const go = useCallback((to: number) => {
    hush()
    const at = Math.max(0, Math.min(total, to))
    setStage({ ...still(at), stamped: !prefersReducedMotion() })
  }, [hush, total])
  const scrub = useCallback((to: number) => {
    hush()
    const at = Math.max(0, Math.min(total, to))
    if (prefersReducedMotion()) { setStage(still(at)); return }
    setStage({ ...still(at), mode: 'moving' })
    timers.current.push(window.setTimeout(() => setStage({ ...still(at), stamped: true }), REST_MS))
  }, [hush, total])

  const present = useCallback((to: number) => {
    hush()
    if (prefersReducedMotion()) { setStage(still(to)); return }
    setStage({ ply: to - 1, focus: to, mode: 'before', stamped: false })
    timers.current.push(window.setTimeout(() => setStage({ ply: to, focus: to, mode: 'after', stamped: true, played: true }), HOLD_MS))
  }, [hush])

  useEffect(() => { if (door !== null && initialCard === null && !mine && !cameFor) present(door) }, [door, initialCard, mine, cameFor, present])

  const followed = useMemo(() => focus > 0 ? followEnd(moves, focus) - focus : 0, [moves, focus])
  const follow = () => {
    if (mode === 'following') { go(focus); return }
    hush()
    const at = focus
    const step = (k: number) => setStage({ ply: at + k, focus: at, mode: 'following', stamped: false })
    step(0)
    for (let k = 1; k <= followed; k++) timers.current.push(window.setTimeout(() => step(k), STEP_MS * (k - 0.5)))
  }

  const trace = (root: number, end: number) => {
    hush()
    if (prefersReducedMotion()) { setStage({ ...still(end), stamped: false, via: root }); return }
    const span = end - root
    const step = Math.max(TRACE_MIN, Math.min(TRACE_MAX, Math.round(TRACE_MS / span)))
    setStage({ ply: root, focus: root, mode: 'thread', stamped: false })
    for (let k = 1; k < span; k++) timers.current.push(window.setTimeout(() => setStage({ ply: root + k, focus: root, mode: 'thread', stamped: false }), TRACE_LEAD + (k - 1) * step))
    timers.current.push(window.setTimeout(() => setStage({ ...still(end), stamped: true, played: true, via: root }), TRACE_LEAD + (span - 1) * step))
  }
  const backTo = (root: number) => { hush(); setStage({ ...still(root), stamped: !prefersReducedMotion() }) }

  const list = picked?.plies ?? moments
  const onList = list.indexOf(focus)
  const next = list.find(p => p > focus) ?? null
  const prev = [...list].reverse().find(p => p < focus) ?? null

  const turnTo = (to: View) => {
    if (to === view) return
    setFrom(VIEWS.indexOf(to) > VIEWS.indexOf(view) ? 'right' : 'left')
    setView(to)
    setPointed(null)
    if (to === 'Summary') setPicked(null)
    if (to === 'Moments' && focus === 0 && moments.length) present(moments[0])
    else if (mode !== 'after' && mode !== 'moving') go(focus)
  }
  const openMove = (to: number) => {
    if (view === 'Summary' || view === 'Stats') { setFrom(view === 'Summary' ? 'right' : 'left'); setView('Moments') }
    setPointed(null)
    present(to)
  }
  const settle = () => {
    if (squares.current && squares.current.offsetParent === null) { setFrom(view === 'Summary' ? 'right' : 'left'); setView('Moves') }
  }
  const openList = (group: GradeGroup | null) => {
    setPicked(group)
    setFrom('right')
    setView('Moments')
    setPointed(null)
    present((group?.plies ?? moments)[0])
  }
  useEffect(() => {
    if (view === 'Moments' && !latest.current.drew && document.activeElement === document.body) {
      const to = guest ? study.current?.querySelector<HTMLElement>('[data-testid=better-move]') : null
      ;(to ?? primary.current)?.focus({ preventScroll: true, focusVisible: byKeyboard() } as FocusOptions)
    }
  }, [view, picked, guest])
  const study = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (back !== null && byKeyboard()) takeFocusIfLost(study.current?.querySelector<HTMLElement>('[data-testid=take-over]') ?? null, document.activeElement, document)
  }, [back])
  const landed = useRef(false)
  useEffect(() => {
    if (!landed.current) { landed.current = true; if (door === null && back === null) return }
    if (!study.current || getComputedStyle(study.current).getPropertyValue('--one-column').trim() !== '1') return
    if (view === 'Summary' || view === 'Stats') window.scrollTo({ top: 0, behavior: 'auto' })
    else study.current.scrollIntoView({ block: 'start', behavior: 'auto' })
  }, [view, door, back])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exercise) return
      const action = reviewKeyAction({
        key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey,
        defaultPrevented: e.defaultPrevented, tag: (e.target as HTMLElement | null)?.tagName,
      })
      if (!action) return
      e.preventDefault()
      go(action === 'forward' ? ply + 1 : action === 'back' ? ply - 1 : action === 'start' ? 0 : total)
      if (view === 'Summary') { setFrom('right'); setView('Moves') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, ply, total, view, exercise])

  const at = ply > 0 ? moves[ply - 1] : null
  const fenHere = at?.fen_after ?? moves[0]?.fen_before ?? START
  const cp = at ? at.eval_after : moves[0]?.eval_before ?? null
  const rawWords = evaluated ? evalWords(cp, color) : null
  const words = rawWords && reviewStanding(rawWords)
  const lastMove = useMemo((): [string, string] | null => {
    const made = at && moveOn(at.fen_before, at.san)
    return made ? [made.from, made.to] : null
  }, [at])
  const reading = useMemo(() => focus > 0 ? readMove(moves, focus, color, moment, slides) : null, [moves, focus, color, moment, slides])
  const kind = badges.get(focus) ?? null
  const quiet = !picked && !moments.includes(focus) && (kind === 'good' || kind === 'excellent' || kind === null)
  const badge = mode === 'after' && focus > 0 ? kind : null
  const [found, setFound] = useState<Record<number, BetterMove | 'asking'>>({})
  const slip = !!askBetterMove && focus > 0 && isOwn(focus, color) && !!marks.get(focus)?.stop && kind !== 'chance' && kind !== 'lead'
  const answer = slip ? found[focus] : undefined
  const better = useMemo(() => answer && answer !== 'asking' && 'uci' in answer ? moveOn(moves[focus - 1].fen_before, answer.uci) : null, [answer, moves, focus])
  const then = useMemo(() => answer && answer !== 'asking' && 'uci' in answer ? betterLineOf(moves, focus, color, answer.line) : null, [answer, moves, focus, color])
  const playLine = () => {
    hush()
    const at = focus
    const step = (k: number) => setStage({ ply: at - 1, focus: at, mode: 'line', stamped: false, step: k })
    const first = stage.landed && then!.moves.length > 1 ? 2 : 1
    step(first)
    for (let k = first + 1; k <= then!.moves.length; k++) timers.current.push(window.setTimeout(() => step(k), STEP_MS * (k - first)))
  }
  const maia = Object.keys(nearYou ?? {}).length > 0
  const shares = answer && answer !== 'asking' && 'uci' in answer ? answer.near : undefined
  const showBetter = (at: number, atOnce = false) => {
    hush()
    const board = (landed: boolean) => setStage({ ply: at - 1, focus: at, mode: 'better', stamped: false, landed })
    if (atOnce || prefersReducedMotion()) { board(true); return }
    board(false)
    timers.current.push(window.setTimeout(() => board(true), HOLD_MS))
  }
  const latest = useRef(stage)
  latest.current = stage
  const pressBetter = async (arriving = false) => {
    if (mode === 'better' || mode === 'line') { go(focus); return }
    if (better) { showBetter(focus); return }
    if (!stage.drew) go(focus)
    const asked = focus
    setFound(f => ({ ...f, [asked]: 'asking' }))
    const reply = await askBetterMove!(asked).catch((): BetterMove => ({ failed: true }))
    setFound(f => ({ ...f, [asked]: reply }))
    if ('uci' in reply && latest.current.focus === asked && (latest.current.mode === 'after' || latest.current.drew || (arriving && latest.current.mode === 'before'))) showBetter(asked, arriving && initialCard !== null)
  }
  const answered = useRef(false)
  useEffect(() => {
    if (answered.current || !(mine || cameFor)) return
    if (!slip) { if (!mine && door !== null) present(door); return }
    answered.current = true
    void pressBetter(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the page opens
  }, [])
  const betterHere: Better | null = slip ? {
    state: (mode === 'better' || mode === 'line') && better ? 'shown' : answer === 'asking' ? 'asking' : answer && 'none' in answer ? 'none' : answer && 'failed' in answer ? 'failed' : 'ready',
    sentence: better && (mine?.san === better.san && focus === door ? `Your ${better.san} was the better move.`
      : mine && focus === door ? `The engine’s move was ${better.san}. You chose ${mine.san}.` : betterSentence(moves, focus, color, better.san, guest, then?.why)), press: () => void pressBetter(),
    lead: !!stage.drew,
  } : null
  const lit = useLitSquares()
  const lineAt = mode === 'line' && then ? then.moves[(stage.step ?? 1) - 1] : null
  const instead = mode === 'better' && stage.landed ? better : null
  const insteadMove = useMemo((): [string, string] | null => instead && [instead.from, instead.to], [instead])
  const fen = lineAt?.fen_after ?? instead?.fen ?? fenHere
  const lineMove = useMemo((): [string, string] | null => {
    const made = lineAt && moveOn(lineAt.fen_before, lineAt.san)
    return made ? [made.from, made.to] : null
  }, [lineAt])
  const threadRoot = mode === 'thread' ? focus : stage.via ?? null
  const ghost = useMemo(() => {
    const root = threadRoot !== null ? moves[threadRoot - 1] : null
    return root ? moveOn(root.fen_before, root.san) : null
  }, [threadRoot, moves])
  const mineHere = mine && focus === door && (stage.drew || (mode === 'better' && mine.san !== better?.san)) ? mine : null
  const slipMove = useMemo(() => (mode === 'better' || stage.drew) && focus > 0 ? moveOn(moves[focus - 1].fen_before, moves[focus - 1].san) : null, [mode, stage.drew, focus, moves])
  const shapes = useMemo(
    () => lit.shapesWith([
      ...(stage.drew && slipMove ? [{ orig: slipMove.from, dest: slipMove.to, brush: 'mistake' }] : []),
      ...(mineHere ? [{ orig: mineHere.from, dest: mineHere.to, brush: 'unchecked' }] : []),
      ...(mode === 'better' && better ? [
        ...(slipMove ? [{ orig: slipMove.from, dest: slipMove.to, brush: 'mistake', weight: 0.7 }] : []),
        { orig: better.from, dest: better.to, brush: 'better' },
      ] : []),
      ...(ghost ? [{ orig: ghost.from, dest: ghost.to, brush: 'thread' }] : []),
    ]),
    [lit, mode, better, slipMove, ghost, mineHere, stage.drew],
  )
  const slideHere = slides.find(s => s.root === focus || s.end === focus) ?? null
  const segment = slideHere ? { from: slideHere.root, to: mode === 'thread' ? ply : slideHere.end } : null
  const lineMarks = useMemo(() => {
    const plies = pointed?.plies ?? list
    const shown = slideHere && !pointed && !plies.includes(slideHere.end) ? [...plies, slideHere.end].sort((a, b) => a - b) : plies
    return shown.map(p => ({ ply: p, kind: badges.get(p) ?? 'good' as const, thread: marks.get(p)?.thread }))
  }, [pointed, list, badges, marks, slideHere])

  const playable = useMemo(() => takeOver ? takeOverPlies(game.pgn, color) : null, [takeOver, game.pgn, color])
  const retryHref = view === 'Moments' && focus > 0 && isOwn(focus, color) && marks.get(focus)?.stop && kind !== 'chance' && kind !== 'lead'
    ? takeOverHref(takeOver, game.id, focus - 1, playable, focus) : null

  const playHref = view === 'Moves' && ply > 0 && mode !== 'better' && mode !== 'line' ? takeOverHref(takeOver, game.id, ply, playable) : null

  const leave = (to: Parameters<typeof reviewAt>[1]) => (e: React.MouseEvent) => {
    if (plainPress(e)) window.history.replaceState(window.history.state, '', reviewAt(window.location.href, to))
  }

  const exercisePly = replyExercise
    ? moves.find(m => m.fen_after === replyExercise.prompt.fen && m.san === replyExercise.prompt.turningSan)?.ply_number ?? null : null

  const result = howItEnded(game.result, game.pgn, moves[total - 1]?.san ?? null)
  const played = (mode === 'line' ? then?.moves.slice(0, stage.step) ?? [] : mode !== 'following' && mode !== 'thread' ? [] : moves.slice(focus, ply))
    .map((m, i) => i === 0 || m.ply_number % 2 ? moveLabel(m.ply_number, m.san) : m.san)
  const facts: Array<[string, string]> = []
  if (game.played_at) facts.push(['Played', new Date(game.played_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })])
  if (game.time_control) facts.push(['Time control', formatTimeControl(game.time_control) ?? game.time_control])
  if (color) facts.push(['You had', color === 'white' ? 'White' : 'Black'])
  if (game.user_rating_at_time) facts.push(['Your rating', String(game.user_rating_at_time)])
  if (game.opponent_rating_at_time) facts.push(['Their rating', String(game.opponent_rating_at_time)])

  if (exercise && replyExercise) return (
    <div className="study-exercise" data-testid="walk-exercise">
      <ReplyExercise prompt={replyExercise.prompt} commitAction={replyExercise.commitAction} embedded onContinue={() => setExercise(false)} />
      <button type="button" onClick={() => setExercise(false)}>Back to the game</button>
    </div>
  )

  const summary = view === 'Summary'
  const stepping = view === 'Moments' && moments.length > 0
  const walk = summary && total > 0
  return (
    <div className="study-frame">
      <div ref={study} className="study" data-review="recorder" data-view={view} data-maia={maia || shares ? '' : undefined}>
        <header className="study-head">
          <h1>vs {game.opponent_username || 'Unknown'}</h1>
          {result && <span>{result}</span>}
          {game.opening_name && <p>{game.opening_name}</p>}
        </header>

        <nav className="study-tabs" aria-label="Game review">
          {VIEWS.map(name => (
            <button key={name} type="button" aria-current={name === view ? 'page' : undefined} onClick={() => turnTo(name)}>{name}</button>
          ))}
          <span aria-hidden style={{ transform: `translateX(${VIEWS.indexOf(view) * 100}%)` }} />
        </nav>

        <div className="study-stage" ref={squares}>
          <StudyBoard fen={fen} orientation={orientation} lastMove={lineMove ?? insteadMove ?? lastMove} held={!!instead} shapes={shapes} badge={badge} thread={!!marks.get(focus)?.thread} theirs={!!marks.get(focus)?.theirs} stamped={stamped} played={!!stage.played} cp={cp} words={words} />
        </div>

        <GameLine moves={moves} color={color} ply={ply} focus={focus} marks={lineMarks} segment={segment} tracing={mode === 'thread'} words={words} onScrub={scrub} onSettle={settle} onMark={openMove} still={initialCard !== null || back !== null} />

        <div className="study-page" key={view} data-from={from}>
          {!evaluated && total > 0 && (
            <p className="study-unanalysed">This game hasn&apos;t been analyzed yet.
              {!game.is_analyzed && <a href="/games" data-testid="analyze-from-games">Analyze it from your games</a>}</p>
          )}
          {summary && evaluated && (
            <>
              <Summary said={said} groups={groups} accuracy={analysis?.overall_accuracy ?? null} playedLike={isEstimate(estimates.you) ? estimateFigure(estimates.you) : null}
                slide={slides[0] ? { label: moveLabel(slides[0].root, moves[slides[0].root - 1].san), kind: badges.get(slides[0].root) ?? 'inaccuracy', ply: slides[0].root } : null}
                onOpen={openMove} onPoint={setPointed} onChoose={openList} onStats={() => turnTo('Stats')} />
              <TrainingReturnLine when={trainingReturn} />
            </>
          )}
          {view === 'Moments' && (reading ? (
            <MomentCard reading={quiet ? { ...reading, sentence: null } : stage.drew ? { ...reading, sentence: `You chose ${mine!.san} instead of ${reading.san}.` } : reading} badge={kind} lit={lit}
              count={onList >= 0 && list.length > 1 ? `${onList + 1} of ${list.length}` : null}
              list={picked ? GRADE_WORDS[picked.grade][1] : null}
              onClear={() => { setPicked(null); if (moments.length && !moments.includes(focus)) present(moments[0]) }}
              better={betterHere}
              guest={guest} following={followed > 0 ? mode === 'following' || mode === 'thread' : null} line={played} onFollow={follow}
              then={(mode === 'better' || mode === 'line') && then ? { on: mode === 'line', play: playLine } : null}
              thread={!!marks.get(focus)?.thread}
              slide={reading.slide ? {
                role: reading.slide.role, via: stage.via ?? null,
                other: moveLabel(reading.slide.other, moves[reading.slide.other - 1].san), otherSan: moves[reading.slide.other - 1].san,
                go: () => reading.slide!.role === 'root' ? (mode === 'thread' ? backTo(focus) : trace(focus, reading.slide!.other)) : backTo(reading.slide!.other),
              } : null}
              about={() => {
                const m = moves[focus - 1]
                const made = moveOn(m.fen_before, m.san)
                return {
                  board: { fen: m.fen_after, side: color ?? 'white', last: made ? [made.from, made.to] : undefined },
                  facts: [`Game ${game.id}, ${moveLabel(focus, m.san)}`],
                }
              }}
              near={better && shares && betterHere?.state === 'shown'
                ? <PlayedNearYou near={shares} better={better.san} you={reading.san} top={shares.top && (moveOn(moves[focus - 1].fen_before, shares.top.uci)?.san ?? null)} />
                : slip && nearYou?.[focus] ? <NearYou near={nearYou[focus]} /> : null}
              onExercise={focus === exercisePly ? () => { hush(); setExercise(true) } : null} />
          ) : (
            <p className="study-empty">{moments.length ? 'Pick a moment on the line above.' : 'No mistakes or blunders in this game.'}</p>
          ))}
          {view === 'Moves' && (
            <MoveSheet moves={moves} color={color} ply={focus} marks={marks} onStep={go} better={betterHere} lit={lit}
              onPick={p => { if (marks.get(p)?.stop) present(p); else go(p) }} />
          )}
          {view === 'Stats' && (
            <Stats moves={moves} pgn={game.pgn} color={color} analysis={analysis} played={estimates} ply={ply} facts={facts} />
          )}
        </div>

        <div className="study-foot">
          {(summary || stepping) && (moments.length > 0 || summary) ? (
            <>
              {stepping && (!guest || list.length > 1) && (
                <button type="button" className="study-step" aria-label="Previous moment" aria-disabled={prev === null || undefined}
                  onClick={() => { if (prev !== null) present(prev) }}><ChevronLeft size={20} aria-hidden /></button>
              )}
              {stepping && retryHref && <a className="study-step study-retry" href={retryHref} onClick={leave({ card: focus, list: picked?.grade, better: mode === 'better' || mode === 'line' })} data-testid="try-again">Try again</a>}
              {walk && moments.length > 0 && (
                <button type="button" className="study-second" onClick={() => openList(null)}>{moments.length > 1 ? 'Key moments' : 'Key moment'}</button>
              )}
              <button ref={primary} key="primary" type="button" className="study-primary" onClick={() => {
                if (walk) { turnTo('Moves'); present(1) }
                else if (summary) { go(1); turnTo('Moves') }
                else if (next !== null) present(next)
                else { turnTo('Summary'); if (!guest) go(0) }
              }}>
                {walk ? 'Go through the game' : summary ? 'Replay the game' : next !== null ? 'Next' : guest ? 'See the summary' : 'Back to the summary'}
                {(summary || next !== null) && <ArrowRight size={18} aria-hidden />}
              </button>
            </>
          ) : (
            <>
            {([
              ['First position', REVIEW_KEY_HINT.start, ChevronFirst, 0],
              ['Previous move', REVIEW_KEY_HINT.back, ChevronLeft, ply - 1],
              ['Next move', REVIEW_KEY_HINT.forward, ChevronRight, ply + 1],
              ['Last position', REVIEW_KEY_HINT.end, ChevronLast, total],
            ] as const).map(([name, hint, Icon, to]) => (
              <button key={name} type="button" className="study-step" aria-label={name} title={hint}
                aria-disabled={to < 0 || to > total || to === ply || undefined} onClick={() => go(to)}><Icon size={20} aria-hidden /></button>
            ))}
            {view === 'Moves' && playable && (playHref
              ? <a className="study-primary study-play" href={playHref} onClick={leave({ ply })} data-testid="take-over">Play from here</a>
              : <span className="study-primary study-play" aria-disabled>Play from here</span>)}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
