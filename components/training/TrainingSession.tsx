'use client'

import { usePrefs } from '@/lib/settings/store'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { useBoardSize } from './useBoardSize'
import { showTrainingAnswer, showTrainingBoard } from './showTrainingAnswer'
import { X } from 'lucide-react'
import TrainingBoard, { type DrawnArrow } from './TrainingBoard'
import LosingBranch from './LosingBranch'
import { keepAboveFoot } from './keepAboveFoot'
import { selectedAfterRemoval } from '@/lib/training/brief'
import CounterfactualReplay from './CounterfactualReplay'
import Reveal from './Reveal'
import TrainingIntro, { IntroSteps } from './TrainingIntro'
import SignedOutTraining from './SignedOutTraining'
import SessionEnd from './SessionEnd'
import PieceMark, { pieceOn } from './PieceMark'
import type { SessionSummary } from '@/lib/training/summary'
import type { PublicPosition } from '@/lib/training/position-payload'
import {
  commitUrl,
  nextUrl,
  type CommitResponse,
  type NextResponse,
  type TrainingMode,
} from '@/lib/training/api-types'
import { nextButtonLabel, planReveal, type RevealKind } from '@/lib/training/reveal'
import { INTRO_KEY, takeEarlyNext } from '@/lib/training/early-next'
import { alternativeReplay } from '@/lib/training/replay'
import { playHref } from '@/lib/play/links'
import { dropAnswer, keepAnswer, keptAnswer } from '@/lib/training/keep-answer'
import type { Goal } from '@/lib/training/reason'
import { announcement } from '@/lib/training/announce'
import { arrowUci } from '@/lib/training/keyboard-board'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import ReasonChips from './ReasonChips'
import { useFocusWhenLost } from './focus'
import {
  loadSession as loadStoredSession,
  markAnswered,
  newSession as newStoredSession,
  type SessionStore,
  type StoredSession,
} from '@/lib/training/session-store'
import './training.css'
import './train-stage.css'
import { failureMessage } from '@/lib/ratelimit-message'
import { uuid } from '@/lib/uuid'
import { useKeyboardMark } from '@/lib/use-keyboard-mark'

type Phase =
  | { name: 'loading' }
  | { name: 'board'; position: PublicPosition }
  | { name: 'committing'; position: PublicPosition; show?: boolean }
  | { name: 'intro' }
  | { name: 'punish'; position: PublicPosition; commit: CommitResponse; chosen: string | null; kind: RevealKind; watched: boolean; seen?: boolean; from?: string }
  | { name: 'reveal'; position: PublicPosition; commit: CommitResponse; chosen: string | null; kind: RevealKind; watched: boolean; seen?: boolean; from?: string }
  | { name: 'threat' | 'alternative' | 'counterfactual'; position: PublicPosition; commit: CommitResponse; chosen: string | null; kind: RevealKind; watched: boolean; seen?: boolean; from?: string }
  | { name: 'done'; openLoop: string; summary?: SessionSummary }
  | { name: 'signin' }
  | { name: 'error'; message: string }

type Shown = Omit<Extract<Phase, { name: 'reveal' }>, 'name' | 'seen'>

const COMMIT_NOT_RECORDED = 'The commit was not recorded, so the answer stays hidden.'

function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === '1'
  } catch {
    return false
  }
}

function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_KEY, '1')
  } catch {
  }
}

function sessionStore(): SessionStore | null {
  try {
    return sessionStorage
  } catch {
    return null
  }
}

const loadSession = (report: string | null) => loadStoredSession(sessionStore(), Date.now(), () => uuid(), report)
const newSession = (report: string | null) => newStoredSession(sessionStore(), Date.now(), () => uuid(), report)

type NextFetch = { kind: 'ok'; body: NextResponse } | { kind: 'signin' } | { kind: 'error' }

async function fetchNext(mode: TrainingMode, s: StoredSession, report: string | null): Promise<NextFetch> {
  try {
    const url = nextUrl(mode, s.id, s.startedAt, report)
    const res = await (takeEarlyNext(url) ?? fetch(url, { cache: 'no-store' }))
    if (res.status === 401) return { kind: 'signin' }
    if (!res.ok) return { kind: 'error' }
    return { kind: 'ok', body: (await res.json()) as NextResponse }
  } catch {
    return { kind: 'error' }
  }
}

function arrowSan(fen: string, a: DrawnArrow): string {
  try {
    return new Chess(fen).move({ from: a.from, to: a.to, promotion: a.promotion ?? 'q' })?.san ?? arrowUci(a)
  } catch {
    return arrowUci(a)
  }
}

export function revealPlayHref(mode: TrainingMode, commit: CommitResponse): string | null {
  const from = commit.play_from
  if (!from || typeof from.game_id !== 'string' || !Number.isInteger(from.ply) || from.ply < 0) return null
  return playHref(mode === 'live' ? 'live' : 'fixture', from.game_id, from.ply, 'train')
}

export default function TrainingSession({ mode, signedIn = true, report = null }: { mode: TrainingMode; signedIn?: boolean; report?: string | null }) {
  const [session, setSession] = useState<StoredSession | null>(null)
  const [phase, setPhase] = useState<Phase>(signedIn ? { name: 'loading' } : { name: 'signin' })
  const [arrows, setArrows] = useState<DrawnArrow[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [boardMessage, setBoardMessage] = useState<string | null>(null)
  const [goal, setGoal] = useState<Goal | null>(null)
  const [upcoming, setUpcoming] = useState<NextResponse | null>(null)
  const asking = useRef<Promise<NextFetch> | null>(null)
  const answered = useRef(false)
  const [showStakes, setShowStakes] = useState(true)
  const [showHelp, setShowHelp] = useState(false)
  const [pointed, setPointed] = useState<number | null>(null)
  const [unsaved, setUnsaved] = useState<PublicPosition | null>(null)
  const startedAt = useRef(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  useKeyboardMark()
  const size = useBoardSize(wrapRef, 'above-bar')

  useEffect(() => {
    if (phase.name === 'reveal' && scrollBack.current !== null) {
      window.scrollTo({ top: scrollBack.current, behavior: 'auto' })
      scrollBack.current = null
    } else if (phase.name === 'reveal') showTrainingAnswer(wrapRef.current)
    else if (phase.name !== 'committing' && phase.name !== 'intro' && phase.name !== 'loading') showTrainingBoard(wrapRef.current)
  }, [phase.name])

  const restored = useRef<{ shown: Shown; y: number } | null>(null)
  const scrollBack = useRef<number | null>(null)
  const begin = (s: StoredSession) => {
    answered.current = s.answered
    restored.current = keptAnswer<Shown>(s.id, document.referrer)
    setSession(s)
  }

  useEffect(() => {
    if (!signedIn) setPhase({ name: 'signin' })
    else if (introSeen()) begin(loadSession(report))
    else setPhase({ name: 'intro' })
  }, [signedIn, report])

  const startFromIntro = () => {
    markIntroSeen()
    begin(loadSession(report))
  }

  const show = useCallback((body: NextResponse) => {
    setArrows([])
    setSelected(null)
    setBoardMessage(null)
    setGoal(null)
    setUnsaved(null)
    setShowHelp(false)
    if ('done' in body) return setPhase({ name: 'done', openLoop: body.open_loop, summary: body.summary })
    startedAt.current = performance.now()
    setShowStakes(!answered.current)
    setPhase({ name: 'board', position: body.position })
  }, [])

  const loadNext = useCallback(async (s: StoredSession) => {
    setPhase({ name: 'loading' })
    setArrows([])
    setSelected(null)
    setUpcoming(null)
    const early = asking.current
    asking.current = null
    let r = early ? await early : await fetchNext(mode, s, report)
    if (early && r.kind === 'error') r = await fetchNext(mode, s, report)
    if (r.kind === 'signin') return setPhase({ name: 'signin' })
    if (r.kind === 'error') return setPhase({ name: 'error', message: 'The next position did not load.' })
    show(r.body)
  }, [mode, show, report])

  const askAhead = useCallback((s: StoredSession) => {
    const after = fetchNext(mode, s, report)
    asking.current = after
    after.then(r => {
      if (asking.current === after && r.kind === 'ok') setUpcoming(r.body)
    })
  }, [mode, report])

  useEffect(() => {
    if (!session) return
    const back = restored.current
    restored.current = null
    if (!back) { loadNext(session); return }
    askAhead(session)
    scrollBack.current = back.y
    setPhase({ name: 'reveal', ...back.shown, seen: true })
  }, [session, loadNext, askAhead])

  const commit = useCallback(
    async (chosen: string | null) => {
      const position = phase.name === 'board' ? phase.position : phase.name === 'error' ? unsaved : null
      if (!position || !session) return
      const timeToCommit = Math.round(performance.now() - startedAt.current)
      setBoardMessage(null)
      setUnsaved(position)
      setShowHelp(false)
      setPhase({ name: 'committing', position, show: chosen === null })
      try {
        const res = await fetch(commitUrl(mode, position.position_id), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({
            session_id: session.id,
            chosen_move: chosen,
            drawn_moves: arrows.map(a => ({ from: a.from, to: a.to })),
            time_to_commit_ms: timeToCommit,
            ...(position.ask_reason ? { declared_goal: goal } : {}),
          }),
        })
        if (res.status === 401) return setPhase({ name: 'signin' })
        if (!res.ok) return setPhase({ name: 'error', message: failureMessage(res.status, COMMIT_NOT_RECORDED) })
        const result = (await res.json()) as CommitResponse
        setUnsaved(null)
        answered.current = true
        markAnswered(sessionStore(), session, report)
        askAhead(session)
        const kind = planReveal(chosen, result)
        const canPlay = kind === 'punish' && result.refutation_line.length > 0 && result.eval_cp !== null
        const shown = { position, commit: result, chosen, kind, watched: false }
        setPhase(canPlay ? { name: 'punish', ...shown } : { name: 'reveal', ...shown })
      } catch {
        setPhase({ name: 'error', message: COMMIT_NOT_RECORDED })
      }
    },
    [phase, session, mode, arrows, goal, unsaved, report, askAhead]
  )

  const needsReason = (phase.name === 'board' || phase.name === 'committing') && phase.position.ask_reason === true && goal === null

  useEffect(() => {
    if (phase.name !== 'board') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.repeat && !needsReason && selected !== null && arrows[selected]) {
        e.preventDefault()
        commit(arrowUci(arrows[selected]))
        return
      }
      if (e.key !== 'Enter' || e.repeat || needsReason || keyBelongsToControl(e.target)) return
      if (selected !== null && arrows[selected]) {
        e.preventDefault()
        commit(arrowUci(arrows[selected]))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase.name, selected, arrows, commit, needsReason])

  const onDraw = (a: DrawnArrow) => {
    setShowHelp(false)
    const existing = arrows.findIndex(p => p.from === a.from && p.to === a.to)
    if (existing >= 0) {
      setSelected(existing)
      return
    }
    setArrows([...arrows, a])
    setSelected(arrows.length)
  }

  useEffect(() => {
    if (selected !== null) keepAboveFoot(wrapRef.current?.querySelector<HTMLElement>('.training-candidates .is-chosen'))
  }, [selected])

  const removeArrow = (i: number) => {
    setPointed(null)
    setArrows(arrows.filter((_, j) => j !== i))
    setSelected(selectedAfterRemoval(arrows.length, selected, i))
    refocus.current = onKeyboard.current
  }

  const next = useCallback(() => {
    dropAnswer()
    if (upcoming) {
      setUpcoming(null)
      asking.current = null
      show(upcoming)
    } else if (session) loadNext(session)
  }, [upcoming, session, show, loadNext])

  const restart = () => {
    dropAnswer()
    setUpcoming(null)
    asking.current = null
    begin(newSession(report))
  }

  const lastMoveShown = usePrefs().prefs.intro === 'on'
  const orientation = (p: PublicPosition) => p.side_to_move
  const answering = phase.name === 'board' || phase.name === 'committing' ? phase.position : phase.name === 'error' ? unsaved : null
  const committing = phase.name === 'committing'
  const showing = phase.name === 'committing' && phase.show === true
  const chosen = selected !== null ? arrows[selected] : undefined
  const alternative = phase.name === 'reveal' || phase.name === 'alternative'
    ? alternativeReplay(phase.commit, phase.chosen)
    : null
  const titleRef = useFocusWhenLost<HTMLHeadingElement>(phase.name === 'board' ? phase.position.position_id : null)

  const onKeyboard = useRef(false)
  const refocus = useRef(false)
  useEffect(() => {
    const key = () => (onKeyboard.current = true)
    const pointer = () => (onKeyboard.current = false)
    window.addEventListener('keydown', key, true)
    window.addEventListener('pointerdown', pointer, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('pointerdown', pointer, true)
    }
  }, [])
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    wrapRef.current?.querySelector<HTMLElement>('.training-candidates .is-chosen .training-candidate, .training-grid:not(:has(.training-candidates)) [data-keyboard-board]')?.focus({ preventScroll: true })
  }, [arrows])

  const boardUp = phase.name === 'board' && !phase.position.ask_reason ? phase.position.position_id : null
  useEffect(() => {
    if (boardUp && onKeyboard.current) wrapRef.current?.querySelector<HTMLElement>('[data-keyboard-board]')?.focus({ preventScroll: true })
  }, [boardUp])

  return (
    <div ref={wrapRef} className="training-root training-session" style={{ '--board': `${size}px` } as React.CSSProperties}>
      <p className="sr-only" aria-live="polite" data-testid="training-announcement">
        {phase.name === 'board' && boardMessage ? boardMessage : announcement(phase)}
      </p>
      {answering && (
        <div className="training-grid" data-stage="answer" data-committing={showing ? 'show' : committing ? 'move' : undefined}>
          <TrainingBoard
            key={answering.position_id}
            fen={answering.fen}
            previousMove={lastMoveShown ? answering.previous_move : undefined}
            orientation={orientation(answering)}
            arrows={arrows}
            selected={pointed !== null && arrows[pointed] ? pointed : selected}
            onDraw={onDraw}
            onSelectArrow={setSelected}
            size={size}
            locked={needsReason}
            onConfirm={() => {
              if (phase.name === 'board' && !needsReason && selected !== null && arrows[selected]) commit(arrowUci(arrows[selected]))
            }}
            onAnnounce={setBoardMessage}
          />
          <div className="training-panel" key={`panel-${answering.position_id}`}>
            <header className="training-ask">
              <h1
                ref={titleRef}
                tabIndex={-1}
                className="training-title focus-landing"
              >
                Your move.
              </h1>
              <button
                className="training-btn training-btn-quiet training-help-toggle"
                disabled={committing}
                onClick={() => setShowHelp(v => !v)}
                aria-expanded={showHelp}
                aria-label={showHelp ? 'Hide help' : 'How it works'}
                aria-controls={showHelp ? 'training-help' : undefined}
              >
                <span className="label-wide">{showHelp ? 'Hide help' : 'How it works'}</span>
                <span className="training-help-mark" aria-hidden>?</span>
              </button>
              <p className="training-side">
                <PieceMark piece="k" color={answering.side_to_move} />
                <span>
                  You’re {answering.side_to_move === 'white' ? 'White' : 'Black'}.
                  {answering.previous_move && <span className="training-previous"> They played <span className="training-san">{answering.previous_move.san}</span>.</span>}
                </span>
              </p>
              {showStakes && (
                <p className="training-stakes">
                  From {report ? 'this report’s' : 'your own'} games, just before the slide.
                </p>
              )}
            </header>

            {showHelp ? (
              <div className="training-tray" id="training-help">
                <IntroSteps />
              </div>
            ) : (
              <div className="training-tray">
                {answering.ask_reason && (
                  <ReasonChips
                    positionId={answering.position_id}
                    goal={goal}
                    disabled={committing}
                    onPick={setGoal}
                  />
                )}
                {needsReason ? null : arrows.length === 0 ? (
                  <div className="training-instructions">
                    <p className="training-instructions-main">Find a move that holds.</p>
                    {showStakes && <p className="training-hint">Drag a piece to draw your move.</p>}
                  </div>
                ) : (
                  <>
                    <ul className="training-candidates" aria-label="Candidate moves">
                      {arrows.map((a, i) => {
                        const mark = pieceOn(answering.fen, a.from)
                        const san = arrowSan(answering.fen, a)
                        return (
                          <li
                            key={`${a.from}${a.to}`}
                            className={i === selected ? 'is-chosen' : undefined}
                            onPointerEnter={e => e.pointerType === 'mouse' && setPointed(i)}
                            onPointerLeave={() => setPointed(null)}
                          >
                            <button className="training-candidate" disabled={committing} onClick={() => setSelected(i)} aria-pressed={i === selected}>
                              {mark && <PieceMark {...mark} />}
                              {san}
                            </button>
                            <button className="training-remove" disabled={committing} onClick={() => removeArrow(i)} aria-label={`Remove ${san}`}>
                              <X size={16} aria-hidden />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
              </div>
            )}

            <div className="training-actions">
              {phase.name === 'error' && <p className="training-problem">{phase.message}</p>}
              <button
                className="training-btn training-btn-primary"
                disabled={!chosen || committing}
                aria-keyshortcuts="Enter Control+Enter Meta+Enter"
                onClick={() => chosen && commit(arrowUci(chosen))}
              >
                <span>{committing && !showing ? 'Committing' : 'Commit'}</span>
                {chosen && <span className="training-btn-move">{arrowSan(answering.fen, chosen)}</span>}
              </button>
              <button className="training-btn training-btn-quiet training-show" disabled={committing} onClick={() => commit(null)}>
                Just show me
              </button>
            </div>
          </div>
        </div>
      )}

      {phase.name === 'punish' && (
        <div className="training-grid">
          <LosingBranch
            fen={phase.position.fen}
            orientation={orientation(phase.position)}
            rootMoveUci={phase.commit.root_move_uci ?? phase.chosen ?? ''}
            line={phase.commit.refutation_line}
            evals={phase.commit.refutation_evals}
            startEvalCp={phase.commit.eval_cp ?? 0}
            size={size}
            context={phase.kind === 'punish' && !phase.watched ? 'same-move' : 'watch'}
            onDone={from => setPhase({ ...phase, name: 'reveal', watched: true, from })}
          />
        </div>
      )}

      {phase.name === 'reveal' && (
        <Reveal
          fen={phase.position.fen}
          orientation={orientation(phase.position)}
          kind={phase.kind}
          commit={phase.commit}
          chosenMove={phase.chosen}
          stage
          size={size}
          onNext={next}
          watched={phase.watched}
          seen={phase.seen}
          from={phase.from}
          nextLabel={nextButtonLabel(upcoming)}
          onWatch={() => setPhase({ ...phase, name: 'punish', seen: true })}
          onWatchAlternative={alternative ? () => setPhase({ ...phase, name: 'alternative', seen: true }) : undefined}
          onThreat={() => setPhase({ ...phase, name: 'threat', seen: true })}
          playHref={revealPlayHref(mode, phase.commit)}
          onPlay={() => {
            const { position, commit, chosen, kind, watched, from } = phase
            if (session) keepAnswer(session.id, { position, commit, chosen, kind, watched, from } satisfies Shown, window.scrollY)
          }}
          share={phase.commit.shareable ? { mode, positionId: phase.position.position_id } : null}
          onCounterfactual={phase.commit.counterfactual ? () => setPhase({ ...phase, name: 'counterfactual', seen: true }) : undefined}
        />
      )}

      {phase.name === 'counterfactual' && phase.commit.counterfactual && (
        <CounterfactualReplay
          cf={phase.commit.counterfactual}
          orientation={orientation(phase.position)}
          size={size}
          onDone={() => setPhase({ ...phase, name: 'reveal' })}
        />
      )}

      {phase.name === 'alternative' && alternative && (
        <div className="training-grid">
          <LosingBranch
            fen={phase.position.fen}
            orientation={orientation(phase.position)}
            {...alternative}
            evals={[]}
            size={size}
            context="alternative"
            onDone={from => setPhase({ ...phase, name: 'reveal', from })}
          />
        </div>
      )}

      {phase.name === 'threat' && phase.chosen && phase.commit.reason?.checks?.threat && (
        <div className="training-grid">
          <LosingBranch
            fen={phase.position.fen}
            orientation={orientation(phase.position)}
            rootMoveUci={phase.chosen}
            line={[phase.commit.reason.checks.threat.move]}
            evals={[phase.commit.reason.checks.threat.eval_after_cp]}
            startEvalCp={phase.commit.reason.checks.evals.before?.cp ?? phase.commit.eval_cp ?? 0}
            size={size}
            context="threat"
            onDone={from => setPhase({ ...phase, name: 'reveal', from })}
          />
        </div>
      )}

      {phase.name === 'intro' && <TrainingIntro onStart={startFromIntro} size={size} />}

      {phase.name === 'loading' && (
        <div className="training-grid">
          <div className="board-placeholder training-loading-board" aria-hidden />
          <div className="training-panel">
            <p className="training-hint training-loading">Setting up the board</p>
          </div>
        </div>
      )}

      {phase.name === 'done' && <SessionEnd openLoop={phase.openLoop} summary={phase.summary} onAgain={restart} size={size} report={report} mode={mode} />}

      {phase.name === 'signin' && <SignedOutTraining size={size} />}

      {phase.name === 'error' && !answering && (
        <div className="training-done">
          <p className="training-open-loop">{phase.message}</p>
          <div className="training-actions">
            <button className="training-btn training-btn-primary" onClick={next}>
              Try again
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
