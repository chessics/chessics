import type { ReactNode } from 'react'
import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import GuestAnalysis from '@/components/landing/GuestAnalysis'
import { Footer } from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Hundred from '@/components/analyze-games/Hundred'
import Report from '@/components/analyze-games/Report'
import Simul from '@/components/analyze-games/Simul'
import data from '@/components/analyze-games/games.json'
import { fenOf, standing } from '@/components/analyze-games/play'
import { publicPageMetadata } from '@/lib/public-page-metadata'
import s from '@/components/analyze-games/analyze-games.module.css'
import hall from '@/components/analyze-games/simul.module.css'
import end from '@/components/analyze-games/hundred.module.css'

export const metadata = publicPageMetadata(
  '/analyze-chess-games',
  'Analyze 10 to 100 chess games at once, free',
  'Enter a Chess.com or Lichess username. Stockfish checks your last 10 games together and shows the mistake you repeat, with the board from each game. No account needed.',
  { url: '/simul/card.jpg', alt: 'Ten chess boards in a dark hall, four of them lit. One player left a piece hanging in 4 of 10 games.' },
)

const FACTS: ReadonlyArray<[string, ReactNode]> = [
  ['Which games', 'Your newest rapid and blitz games. Bullet and daily games are left out.'],
  ['How long it takes', '10 games usually take under a minute. 100 games take longer.'],
  ['What is a repeated mistake', 'The same mistake in 3 or more games. In a report on 10 games, 2 is enough.'],
  ['What it needs', 'Your username. It reads your public games, so it never asks for your chess password.'],
  ['How long it is kept', 'A report without an account is kept for 7 days. In an account it stays.'],
  ['Only one game', <Link key="one" href="/game-review">Review one game free</Link>],
]

const PIECE: Record<string, string> = { N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' }
const theirs = (line: string) => line.replace('take your ', 'take the ').replace('piece you had', 'piece they had')

export default function AnalyzeChessGamesPage() {
  ReactDOM.preload?.('/fonts/eb-garamond-latin.woff2', { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  const hung = data.games.flatMap((g, i) => (g.hung ? [{ ...g.hung, game: i + 1 }] : []))
  const words = [
    ...hung.map((h) => <h2 key={h.game}>{theirs(h.says)}</h2>),
    <h2 key="line">{theirs(data.text.line)}</h2>,
  ]
  return (
    <main className={landing.page}>
      <header className={`${landing.top} ${s.top}`}>
        <Link href="/" className={landing.logo} aria-label="Chessics home">chessics</Link>
        <nav aria-label="Main navigation">
          <Link href="/about">How it works</Link>
          <Link href="/login" className={landing.signIn}>Sign in</Link>
          <Link href="/signup" className={landing.signUp}>Create account</Link>
        </nav>
      </header>
      <Simul count={`Left hanging in ${data.text.count} of 10 games`} marks={hung.map((h) => ({ game: `Game ${h.game}`, label: `${PIECE[h.san[0]!] ?? 'Pawn'}, move ${h.move}`, piece: PIECE[h.san[0]!] ?? 'Pawn', href: `#game-${h.game}` }))} words={words}
        report={<Report title={data.text.headline} games={data.games.map((g) => ({ fen: fenOf(standing(g.plies)), side: g.side as 'white' | 'black' }))} />}>
        <section className={hall.first} data-step="" aria-labelledby="many-title">
          <h1 id="many-title">Analyze your last 10 chess games at once</h1>
          <div className={hall.ask}>
            <p className={hall.found}><span>These are one player’s last 10 games.</span> <span>They left a piece hanging in {data.text.count} of them.</span></p>
            <p>Stockfish checks yours and shows the mistake you repeat.</p>
            <GuestAnalysis tenOnly here />
          </div>
        </section>
      </Simul>

      <section className={s.how} aria-labelledby="how-title">
        <h2 id="how-title">How it checks your games</h2>
        <dl>{FACTS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      </section>

      <Hundred>
        <section className={end.ask} aria-labelledby="end-title">
          <h2 id="end-title">Start with 10&nbsp;games, go&nbsp;up&nbsp;to&nbsp;100</h2>
          <p>25 games need an account, and 50 or 100 need a confirmed email. All of it is free.</p>
          <GuestAnalysis tenOnly here />
        </section>
        <Footer />
      </Hundred>
    </main>
  )
}
