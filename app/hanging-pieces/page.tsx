import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import CloseSection from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Drill from '@/components/hanging-pieces/Drill'
import { QUESTIONS } from '@/components/hanging-pieces/boards'
import Lines from '@/components/hanging-pieces/Lines'
import s from '@/components/hanging-pieces/hanging.module.css'
import { publicPageMetadata } from '@/lib/public-page-metadata'
import { PUBLIC_PATHS } from '@/lib/site'

const STUDY = '/where-chess-games-are-lost'

export const metadata = publicPageMetadata(
  '/hanging-pieces',
  'How to stop hanging pieces in chess: 7 real boards',
  'Before you let go of a piece, ask who can take it there, what you get back and what it was protecting. Try it on 7 boards from real chess games, free.',
)

export default function HangingPiecesPage() {
  ReactDOM.preload?.('/fonts/eb-garamond-latin.woff2', { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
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
      <Drill>
        <h1 id="hanging-title">How to stop<br />hanging pieces</h1>
        <p>Before you let go of a piece, ask:</p>
        <ol>
          {QUESTIONS.map(q => <li key={q}>{q}</li>)}
        </ol>
      </Drill>

      <section className={`${s.part} ${s.wood}`} aria-labelledby="what-title">
        <div className={s.what}>
          <h2 id="what-title">What is a hanging piece in chess?</h2>
          <div>
            <p>A piece that can be taken for less than it is worth.</p>
            <p>An unprotected piece hangs only once something can take it. Some players call a hanging piece “en prise”.</p>
          </div>
        </div>
        <Lines />
      </section>

      <section className={`${s.part} ${s.more}`} aria-label="More about hanging pieces">
        <div>
          <h2>Is it because I play too fast?</h2>
          <p>Mostly not. Players rated under 1000 take about as long over a blunder as over a usual move.</p>
          <p>About 7 seconds against about 6, in 48,829 lost Lichess games that turned on one blunder of some kind.</p>
          {(PUBLIC_PATHS as readonly string[]).includes(STUDY) && <p><Link href={STUDY}>Where chess games are lost</Link></p>}
        </div>
        <div>
          <h2>Where are the seven boards from?</h2>
          <p>Real games on Lichess between players rated under 1000.</p>
          <p>Every move you are asked about was played. Stockfish checked every capture on every board.</p>
        </div>
      </section>

      <div className={s.close}><CloseSection title="Find the pieces you leave hanging." tenOnly /></div>
    </main>
  )
}
