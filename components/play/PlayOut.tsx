'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, RotateCcw, Undo2 } from 'lucide-react'
import PieceMark from '@/components/training/PieceMark'
import MoveName from '@/components/workbench/study/MoveName'
import '@/components/workbench/study/study.css'
import './play.css'
import type { BoardShape } from '@/components/board/BoardArrows'
import { takeFocusIfLost } from '@/components/training/focus'
import { askMove, type AskFailure } from '@/lib/play/ask'
import { OUTCOME_WORDS, other, sideToMove } from '@/lib/play/game'
import { keepGame, keptGame } from '@/lib/play/keep'
import { backIsThere, noteArrival, plainPress } from '@/lib/play/return'
import type { PlaySetup } from '@/lib/play/setup'
import { canTakeBack, engineFailed, engineMove, initialState, retry, stateAfter, takeBack, userMove, type PlayState } from '@/lib/play/session'
import { TOO_MANY_REQUESTS_MESSAGE } from '@/lib/ratelimit-message'
import { moveLabel } from '@/lib/review/moments'
import { byKeyboard, useKeyboardMark } from '@/lib/use-keyboard-mark'
import { uuid } from '@/lib/uuid'
import PlayBoard from './PlayBoard'

interface Card { label: string | null; move: string | null; result?: boolean; sentence: string }

const FAILED: Record<AskFailure, string> = {
  unavailable: 'Maia didn’t answer.',
  busy: TOO_MANY_REQUESTS_MESSAGE,
  signed_out: 'You’ve been signed out.',
  gone: 'This game is no longer in your library.',
}

const SLOW_MS = 8_000

const ended = (result: string) => result.replace(/^Drawn/, 'drew').replace(/^(Won|Lost)/, w => w.toLowerCase())

function cardFor(setup: PlaySetup, s: PlayState, why: AskFailure, slow: boolean, choosing: boolean): Card {
  const at = (i: number) => moveLabel(setup.startPly + i + 1, s.sans[i])
  const last = s.sans.length - 1
  const thinking = slow ? 'Maia is taking longer than usual.' : 'Maia is thinking.'
  const theirs = last >= 0 && sideToMove(s.fen) === setup.userColor
  if (s.status === 'over') {
    const { result, how } = OUTCOME_WORDS[s.outcome!]
    return { label: how, move: result, result: true, sentence: setup.result ? `In your game you ${ended(setup.result)}.` : '' }
  }
  if (s.status === 'failed') return { label: last >= 0 ? 'You played' : null, move: last >= 0 ? at(last) : null, sentence: FAILED[why] }
  if (last < 0) {
    const mine = s.status === 'user'
    return {
      label: setup.after ? (mine ? 'In the game you played' : 'In the game they played') : null,
      move: setup.after && moveLabel(setup.startPly + 1, setup.after.san),
      sentence: !mine ? thinking : choosing ? 'Choose a piece.' : 'Make your move on the board.',
    }
  }
  return theirs
    ? { label: 'Maia played', move: at(last), sentence: choosing ? 'Choose a piece.' : s.sans[last].endsWith('+') ? 'You’re in check.' : 'Your move.' }
    : { label: 'You played', move: at(last), sentence: thinking }
}

function sheetRows(startPly: number, sans: readonly string[]): Array<[number, string, string]> {
  const rows: Array<[number, string, string]> = []
  sans.forEach((san, i) => {
    const ply = startPly + i + 1
    if (ply % 2 || !rows.length) rows.push([Math.ceil(ply / 2), ply % 2 ? san : '…', ply % 2 ? '' : san])
    else rows[rows.length - 1][2] = san
  })
  return rows
}

export default function PlayOut({ setup }: { setup: PlaySetup }) {
  const [s, setS] = useState<PlayState>(() => initialState(setup, 0))
  const [why, setWhy] = useState<AskFailure>('unavailable')
  const [announce, setAnnounce] = useState('')
  const [slow, setSlow] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [left, setLeft] = useState<{ id: string; told: string; moves: PlayState['moves'] } | null>(null)
  const [opened, setOpened] = useState(false)
  const live = useRef(s)
  const game = useRef({ id: '',  told: '' })
  const sheet = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)

  const here = `${setup.gameId}:${setup.startPly}`
  const q = setup.devQuery ? `?${setup.devQuery}` : ''
  const moveUrl = setup.mode === 'live' ? '/api/play/move' : `/api/dev/play/move${q}`
  const endUrl = setup.mode === 'live' ? '/api/play/end' : `/api/dev/play/end${q}`

  const put = useCallback((next: PlayState) => {
    if (next === live.current) return
    live.current = next
    setS(next)
    if (game.current.id) keepGame(game.current.id, next.moves)
  }, [])
  const body = useCallback((st: PlayState, more = {}) => ({
    play_id: game.current.id, game_id: setup.gameId, start_ply: setup.startPly, moves: st.moves, ...more,
  }), [setup.gameId, setup.startPly])

  const tell = useCallback(() => {
    const st = live.current
    if (!game.current.id || !canTakeBack(setup, st)) return
    const text = JSON.stringify(body(st, { outcome: st.outcome ?? 'abandoned' }))
    if (text === game.current.told) return
    game.current.told = text
    if (!navigator.sendBeacon?.(endUrl, new Blob([text], { type: 'application/json' }))) {
      fetch(endUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: true }).catch(() => undefined)
    }
  }, [body, endUrl, setup])

  useKeyboardMark()
  useEffect(() => {
    noteArrival(setup.back.href)
    const now = performance.now()
    const kept = keptGame(here)
    const back = kept && stateAfter(setup, kept.moves, now)
    game.current = { id: back ? kept.id : uuid(), told: '' }
    if (back?.outcome) game.current.told = JSON.stringify(body(back, { outcome: back.outcome }))
    live.current = back || initialState(setup, now)
    setS(live.current)
    setOpened(true)
    if (back) keepGame(kept.id, back.moves)
    fetch(moveUrl).catch(() => undefined)
  }, [setup, moveUrl, body, here])

  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') tell() }
    window.addEventListener('pagehide', tell)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', tell)
      document.removeEventListener('visibilitychange', hidden)
      tell()
    }
  }, [tell])
  useEffect(() => { if (opened && s.status === 'over') tell() }, [opened, s.status, tell])

  useEffect(() => {
    if (!opened || s.status !== 'engine') return
    const gone = new AbortController()
    let timer: number | undefined
    void askMove(moveUrl, body(s), gone.signal).then(got => {
      if (!got || gone.signal.aborted) return
      const fail = (reason: AskFailure) => { setWhy(reason); put(engineFailed(live.current)); setAnnounce(FAILED[reason]) }
      if (!got.ok) { fail(got.why); return }
      timer = window.setTimeout(() => {
        const before = live.current
        const next = engineMove(setup, before, got.answer.move.uci, performance.now())
        if (next === before) fail('unavailable')
        else put(next)
      }, Math.max(0, s.since + got.answer.think_ms - performance.now()))
    })
    return () => { gone.abort(); window.clearTimeout(timer) }
  }, [opened, s, moveUrl, body, put, setup])

  useEffect(() => {
    setSlow(false)
    if (!opened || s.status !== 'engine') return
    const timer = window.setTimeout(() => { setSlow(true); setAnnounce('Maia is taking longer than usual.') }, SLOW_MS)
    return () => window.clearTimeout(timer)
  }, [opened, s])

  const card = cardFor(setup, s, why, slow, choosing)
  const said = opened && (s.status === 'over' || (s.status === 'user' && s.sans.length > 0)) ? [card.label, card.move].join(s.status === 'over' ? '. ' : ' ') + `. ${card.sentence}` : ''
  useEffect(() => { if (said) setAnnounce(said) }, [said])

  useEffect(() => {
    if (page.current && getComputedStyle(page.current).getPropertyValue('--one-column').trim() === '1') page.current.scrollIntoView({ block: 'start', behavior: 'auto' })
    if (byKeyboard()) takeFocusIfLost(page.current?.querySelector<HTMLElement>('[data-play-board]') ?? null, document.activeElement, document)
  }, [])

  useEffect(() => { sheet.current?.scrollTo(sheet.current.scrollWidth, sheet.current.scrollHeight) }, [s.sans.length])
  const toBoard = () => requestAnimationFrame(() => takeFocusIfLost(page.current?.querySelector<HTMLElement>('[data-play-board]') ?? null, document.activeElement, document))

  const onTakeBack = () => {
    const before = live.current
    if (!canTakeBack(setup, before)) return
    if (before.status === 'over') game.current = { id: uuid(), told: '' }
    put(takeBack(setup, before, performance.now()))
    setAnnounce('Taken back. Your move.')
  }
  const onStartOver = () => {
    if (!live.current.moves.length) return
    tell()
    setLeft({ ...game.current, moves: live.current.moves })
    game.current = { id: uuid(), told: '' }
    const next = initialState(setup, performance.now())
    put(next)
    setAnnounce(next.status === 'user' ? 'Back at the start. Your move.' : 'Back at the start. Maia is thinking.')
  }

  const onUndo = () => {
    const back = left && stateAfter(setup, left.moves, performance.now())
    setLeft(null)
    if (!back) return
    game.current = { id: left.id, told: left.told }
    put(back)
    setAnnounce('Back in the game you left.')
  }
  const onAskAgain = () => { put(retry(live.current, performance.now())); toBoard() }

  const maia = other(setup.userColor)
  const turn = s.status === 'over' ? null : sideToMove(s.fen)
  const over = s.status === 'over'
  const first = s.status === 'user' && !s.sans.length
  const shapes = useMemo((): BoardShape[] => first && setup.after ? [{ orig: setup.after.from, dest: setup.after.to, brush: 'mistake' }] : [], [first, setup.after])
  const undo = canTakeBack(setup, s)
  const undoes = left !== null && !undo
  const rows = sheetRows(setup.startPly, s.sans)

  return (
    <div className="study-frame">
      <div ref={page} className="study play" data-status={s.status}>
        <header className="study-head">
          <a className="play-back" href={setup.back.href} onClick={e => {
            if (!plainPress(e) || !backIsThere()) return
            e.preventDefault()
            window.history.back()
          }}><ArrowLeft size={16} aria-hidden /><span>{setup.back.label}</span></a>
          <h1>Playing from move {Math.floor(setup.startPly / 2) + 1}</h1>
          <p>{setup.engine === 'maia2'
            ? setup.opponentRated ? `Maia is a computer at your opponent’s level, ${setup.level}.` : `Maia is a computer that plays like a person rated ${setup.level}.`
            : 'A stand-in is playing, not Maia.'}</p>
        </header>

        <div className="study-stage">
          <div className="study-board">
            <div className="play-turn" aria-hidden>
              <span data-at={turn === maia ? 'top' : 'bottom'}>{turn && <PieceMark piece="k" color={turn} />}</span>
            </div>
            <div className="study-squares board-placeholder">
              <PlayBoard fen={s.fen} orientation={setup.userColor} lastMove={s.lastMove} canMove={opened && s.status === 'user'} size="100%"
                promote onChoosing={setChoosing} shapes={shapes} onAnnounce={setAnnounce}
                onMove={uci => { setAnnounce(''); setLeft(null); put(userMove(setup, live.current, uci, performance.now())) }} />
            </div>
          </div>
        </div>

        <div className="study-page">
          <section className="play-card" data-testid="play-card">
            <p className="play-label">{card.label}</p>
            {card.move && <h2 key={card.move + s.sans.length} data-result={card.result || undefined}><MoveName name={card.move} /></h2>}
            {card.sentence && <p className="play-sentence">{card.sentence}</p>}
          </section>
          {rows.length > 0 && (
            <div className="play-sheet">
              <div className="sheet-sides" aria-hidden><span /><span>White{setup.userColor === 'white' && ' (you)'}</span><span>Black{setup.userColor === 'black' && ' (you)'}</span></div>
              <div ref={sheet} className="sheet-moves" role="list" aria-label="Moves played" tabIndex={0}>
                {rows.map(([n, white, black], i) => {
                  const lastRow = i === rows.length - 1
                  return (
                    <div key={n} role="listitem" className="sheet-row"><span>{n}</span>
                      <span data-last={(lastRow && !black) || undefined}>{white}</span><span data-last={(lastRow && !!black) || undefined}>{black}</span></div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="study-foot">
          <button type="button" className="study-step" aria-disabled={!(undo || undoes) || undefined} onClick={undoes ? onUndo : onTakeBack}><Undo2 size={18} aria-hidden />{undoes ? 'Undo' : 'Take back'}</button>
          {s.status === 'failed' && why === 'signed_out'
            ? <a key="in" className="study-primary" href={`/login?${new URLSearchParams({ next: window.location.pathname + window.location.search })}`}
                onClick={() => keepGame(game.current.id, live.current.moves, here)}>Sign in</a>
            : s.status === 'failed' && why === 'gone' ? <a key="games" className="study-primary" href="/games">Your games</a>
            : s.status === 'failed'
              ? <button key="ask" type="button" className="study-primary" onClick={onAskAgain}>Ask again</button>
              : <button key="over" type="button" className={over ? 'study-primary' : 'study-step'} aria-disabled={!s.moves.length || undefined} onClick={onStartOver}><RotateCcw size={18} aria-hidden />{over ? 'Play again' : 'Start over'}</button>}
        </div>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="play-announcement">{announce}</p>
    </div>
  )
}
