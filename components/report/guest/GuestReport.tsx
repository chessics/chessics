'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { countNoun } from '@/lib/count-noun'
import { MORE_GAMES, type Wish } from '@/lib/auth/wanted'
import { REPORT_COLUMN_WIDE } from '@/components/report/column'
import type { BlunderReport, PlayedBoard } from '@/lib/report/blunder-report'
import { inPlayOrder } from '@/lib/report/game-strip'
import { CROP, gameOfKey, plyOfKey, windowOn } from '@/lib/report/sheet'
import type { ReportGame } from '@/components/report/ReportView'
import MoveArrow from '@/components/report/sheet/MoveArrow'
import ReportSheet from '@/components/report/sheet/ReportSheet'
import PlainSheet from '@/components/report/sheet/PlainSheet'
import { useSeen } from '@/components/report/sheet/use-seen'
import ChessBoard from '@/components/workbench/ChessBoard'
import { mineUci, type Mine } from './AskBoard'
import SignUpForm from './SignUpForm'
import './guest.css'

const MOST = 100

interface Ask {
  title: ReactNode
  board: PlayedBoard | null
  mine: Mine | null
  wish: Wish
}

export default function GuestReport({ id, headline, line, tail, games, affected, blunders, accuracy, signedIn, children }: {
  id: string
  headline: string | null
  line: string | null
  tail: string | null
  games: ReportGame[]
  affected: readonly string[]
  blunders: BlunderReport | null
  accuracy: number | null
  signedIn: boolean
  children?: ReactNode
}) {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [drawn, setDrawn] = useState<{ key: string; mine: Mine } | null>(null)
  const [offered, setOffered] = useState(true)
  const page = useRef<HTMLElement>(null)

  useEffect(() => {
    const look = () => setOffered(Array.from(page.current?.querySelectorAll('.guest-action a, .stage-better[data-drawn] .editorial-action, .join [type=submit]') ?? []).some((el) => {
      const { top, bottom, height } = el.getBoundingClientRect()
      return height > 0 && bottom > 56 && top < innerHeight - height / 2
    }))
    look()
    addEventListener('scroll', look, { passive: true })
    addEventListener('resize', look)
    return () => { removeEventListener('scroll', look); removeEventListener('resize', look) }
  }, [drawn])

  const about = (key: string, mine: Mine | null): Ask => ({
    title: mine ? <><span>You chose {mine.san}.</span> <span>Was it the better move?</span></> : `See what to play instead of ${blunders!.boards[key]!.san}`,
    board: blunders!.boards[key]!,
    mine,
    wish: { gameId: gameOfKey(key), ply: plyOfKey(key), ...(mine ? { drew: mineUci(mine) } : {}) },
  })
  const review = (gameId: string, ply: number | null) => {
    const who = games.find((g) => g.id === gameId)?.opponent
    setAsk({ title: `Sign up to review your game${who ? ` against ${who}` : ''}`, board: (ply !== null && blunders?.boards[`${gameId}:${ply}`]) || null, mine: null, wish: { gameId, ply } })
  }
  const keep: Ask = { title: 'Sign up to keep this report', board: null, mine: null, wish: null }
  const door = (what: Ask) => ({
    href: '/signup',
    onClick: (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
      e.preventDefault()
      setAsk(what)
    },
  })
  const worst = useMemo(() => [...games].filter((g) => g.accuracy !== null).sort((a, b) => a.accuracy! - b.accuracy!)[0] ?? null, [games])
  const main = (key: string | null, by: 'headline' | 'board') => !signedIn && key && (
    <div className="guest-action" data-by={by}><Link {...door(about(key, drawn?.key === key ? drawn.mine : null))} className="editorial-action">Sign up free to see the better moves</Link></div>
  )

  const shared = {
    id, headline, line, tail, games,
    meta: (
      <p className="sheet-meta guest-meta"><span>
        <span data-long={signedIn ? undefined : ''}>{countNoun(games.filter((g) => g.evaluated).length, 'game')} analyzed. Guest reports are kept for 7 days.</span>
        {!signedIn && <span data-short="">This report is kept for 7 days.</span>}
        {!signedIn && <> <Link {...door(keep)} className="sheet-link">Sign up to keep <span data-long="">yours</span><span data-short="">it</span></Link></>}
      </span></p>
    ),
    facts: accuracy === null ? null : <dl className="sheet-facts"><div><dt>Accuracy</dt><dd>{accuracy}%</dd></div></dl>,
  }
  const toReview = !blunders && worst
  const join = !signedIn && <More games={games} affected={affected} review={!!toReview} wish={toReview ? { gameId: worst.id, ply: null } : MORE_GAMES} />

  return (
    <>
      <header className="guest-top" data-beside={blunders ? '' : undefined}>
        <div className={REPORT_COLUMN_WIDE}>
          <Link href="/" className="font-logo">chessics</Link>
          <nav aria-label="Account">
            {signedIn ? <Link href="/games" className="sheet-link">Your games</Link> : <>
              <Link href="/login" className="sheet-link">Sign in</Link>
              <Link {...door(drawn ? about(drawn.key, drawn.mine) : keep)} className="guest-join" data-on={offered ? undefined : ''}>Sign up free</Link>
            </>}
          </nav>
        </div>
      </header>
      <main ref={page} className="guest-page" data-beside={blunders ? '' : undefined}>
        <div className={REPORT_COLUMN_WIDE}>
          {blunders ? (
            <>
              <ReportSheet {...shared} report={blunders} reviewLinks={false} guest={{
                action: (key) => main(key, 'headline'),
                better: signedIn ? null : {
                  ask: 'What should you have played?', send: 'Sign up free to see the better move', sendDrawn: 'Sign up free to check your move',
                  go: (key, mine) => setAsk(about(key, mine)),
                  offer: (key) => main(key, 'board'),
                  onDrawn: (key, mine) => setDrawn(mine && { key, mine }),
                },
                onReview: signedIn ? null : review,
              }} />
              {join}
            </>
          ) : (
            <PlainSheet {...shared} affected={affected} needsMoreGames={false} guest onReview={signedIn ? undefined : review}>{children}{join}</PlainSheet>
          )}
        </div>
      </main>
      {ask && <Join ask={ask} games={games} affected={affected} onClose={() => setAsk(null)} />}
    </>
  )
}

function More({ games, affected, review, wish }: { games: ReportGame[]; affected: readonly string[]; review: boolean; wish: Wish }) {
  const field = useSeen<HTMLDivElement>()
  const played = useMemo(() => inPlayOrder(games), [games])
  return (
    <section className="join" aria-labelledby="join-title">
      <div className="join-why">
        {review
          ? <h2 id="join-title">Sign up to review these games</h2>
          : <h2 id="join-title"><span>This report covers {countNoun(games.length, 'game')}.</span> <span>An account can report on your newest {MOST}.</span></h2>}
        {review && <p className="join-also">An account can report on your newest {MOST}.</p>}
        <div ref={field} className="join-hundred" aria-hidden="true">
          {Array.from({ length: MOST }, (_, i) => {
            const g = played[i]
            return <i key={i} style={{ '--i': i } as CSSProperties} data-game={g ? '' : undefined} data-blunder={g && affected.includes(g.id) ? '' : undefined} />
          })}
        </div>
      </div>
      <SignUpForm wish={wish} />
    </section>
  )
}

function Join({ ask, games, affected, onClose }: { ask: Ask; games: ReportGame[]; affected: readonly string[]; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const { board, mine } = ask
  const shown = mine ?? board
  const corner = board && shown && windowOn(shown.to, shown.from, board.orientation)
  useEffect(() => {
    const el = box.current!
    if (!el.open) el.showModal()
    el.querySelector<HTMLElement>(matchMedia('(pointer: fine)').matches ? '[name=email]' : 'h2')?.focus()
  }, [])
  return (
    <dialog ref={box} className="join-box" aria-labelledby="join-box-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
      <div className="join-inside" data-board={board ? '' : undefined}>
        {board && (
          <div className="join-board" aria-hidden="true">
            <div style={{ '--col': corner![0], '--row': corner![1], '--crop': CROP } as CSSProperties}>
              <ChessBoard fen={board.fen} orientation={board.orientation} size="100%" viewOnly coordinates={false} />
              <svg className="stage-marks" viewBox="0 0 8 8">
                <MoveArrow from={shown!.from} to={shown!.to} side={board.orientation} tone={mine ? 'mine' : 'yours'} still />
              </svg>
            </div>
          </div>
        )}
        <h2 id="join-box-title" tabIndex={-1}>{ask.title}</h2>
        {!board && (
          <div className="join-ten" aria-hidden="true">
            {inPlayOrder(games).map((g) => <i key={g.id} data-blunder={affected.includes(g.id) ? '' : undefined}>{g.result === 'win' ? 'W' : null}</i>)}
          </div>
        )}
        <SignUpForm wish={ask.wish} />
        <button type="button" className="pager-step join-close" aria-label="Close" onClick={() => box.current?.close()}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
        </button>
      </div>
    </dialog>
  )
}
