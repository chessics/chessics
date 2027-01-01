import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import GameReviewTool from '@/components/game-review/GameReviewTool'
import ExampleReview from '@/components/game-review/ExampleReview'
import Close from '@/components/game-review/Close'
import Badge from '@/components/workbench/study/Badge'
import SourceLink from '@/components/layout/SourceLink'
import { publicPageMetadata } from '@/lib/public-page-metadata'
import type { StudyGrade } from '@/lib/review/moments'

export const metadata = publicPageMetadata(
  '/game-review',
  'Free chess game review, no account needed',
  'Review a chess game free with Stockfish. Enter your Chess.com or Lichess username, or paste a PGN, and see the move where the game turned. No account, no daily limit.',
)

const MARKS: ReadonlyArray<[StudyGrade, string, string]> = [
  ['excellent', 'Excellent', 'Kept everything you had.'],
  ['good', 'Good', 'Gave up less than 5 points.'],
  ['inaccuracy', 'Inaccuracy', 'Gave up 5 to 10 points.'],
  ['miss', 'Miss', 'Let your opponent’s slip go.'],
  ['mistake', 'Mistake', 'Gave up 10 to 20 points.'],
  ['blunder', 'Blunder', 'Gave up 20 points or more, or left a piece to be taken.'],
]

export default function GameReviewPage() {
  ReactDOM.preload?.('/fonts/eb-garamond-latin.woff2', { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  return (
    <main className="gr-page">
      <GameReviewTool />
      <ExampleReview />
      <div className="gr-about">
        <section className="gr-split" aria-labelledby="gr-marks-title">
          <div>
            <h2 id="gr-marks-title">What each mark means</h2>
            <p>A move is graded by the winning chance it gave up, in points out of 100.</p>
          </div>
          <dl className="gr-marks">
            {MARKS.map(([kind, name, text]) => <div key={kind}><dt><Badge kind={kind} />{name}</dt><dd>{text}</dd></div>)}
          </dl>
        </section>
        <section className="gr-split" aria-labelledby="gr-how-title">
          <div>
            <h2 id="gr-how-title">How it checks a game</h2>
            <p>It reads games from Chess.com and Lichess, or any PGN. No Chess960 or other variants.</p>
          </div>
          <div className="gr-facts">
            <div>
              <h3>Stockfish runs on your device</h3>
              <p>Your browser gets the game and checks it itself. The game is never sent to Chessics.</p>
            </div>
            <div>
              <h3>How deep it looks</h3>
              <p>Every position to depth 14, then the costly moves again to depth 18, or a little less on a slow phone. The engine is Stockfish 19, <a href="/engine/Copying.txt">free software under the GPL</a>.</p>
            </div>
          </div>
        </section>
      </div>
      <Close id="gr-close-title" title="Find the mistakes you repeat">
        <p>One game can’t show you a habit. Chessics can check your last 10 games together, free and without an account.</p>
        <Link href="/analyze-chess-games" className="gr-primary">Check 10 games</Link>
        <Link href="/example" className="gr-quiet">See an example report</Link>
      </Close>
      <footer className="gr-foot">
        <Link href="/about">How it works</Link>
        <Link href="/privacy">Privacy</Link>
        <SourceLink />
        <p>Not affiliated with Chess.com or Lichess.</p>
      </footer>
    </main>
  )
}
