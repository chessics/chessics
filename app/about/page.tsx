import { publicPageMetadata } from '@/lib/public-page-metadata'
import Link from 'next/link'
import { CONTACT_EMAIL } from '@/lib/site'
import ChessBoard from '@/components/workbench/ChessBoard'
import example from '@/app/example/example-report.json'
import { exampleBoard, type ExampleReport } from '@/lib/diagnosis/example'
import SourceLink from '@/components/layout/SourceLink'

export const metadata = publicPageMetadata(
  '/about',
  'How chess game review and training work',
  'How Chessics reviews one chess game or up to 100 with Stockfish, shows the mistakes you repeat, and lets you practice on positions from your own games.',
)

const INTRO =
  'Chessics is a free chess site that reviews your Chess.com and Lichess games. It can review one game, or check 10 to 100 games together and show the mistakes you repeat. Then you practice on positions from your own games.'

type Section = { heading: string; paragraphs: readonly string[]; link?: { href: string; text: string } }

const SECTIONS: readonly Section[] = [
  {
    heading: 'Review one game',
    paragraphs: [
      'Pick a game from Chess.com or Lichess, or paste a PGN. Stockfish checks every move, and the review shows where the game turned, grades each move, and shows a better move when you ask for it.',
      'You don’t need an account. Without one, your browser does the checking and the game is never sent to Chessics.',
    ],
    link: { href: '/game-review', text: 'Review one game' },
  },
  {
    heading: 'Review many games',
    paragraphs: [
      'Enter a username and Chessics checks your newest rapid and blitz games together. The report shows the mistakes that keep coming back, such as leaving a piece hanging or allowing checkmate, with the board from each game.',
      'Most blunders happen on their own. When a smaller slip came first and led to the blunder, the report shows that earlier move too.',
      'You can check 10 games without an account. With a free account you can check 25, and with a confirmed email 50 or 100.',
    ],
    link: { href: '/analyze-chess-games', text: 'Review many games' },
  },
  {
    heading: 'How training works',
    paragraphs: [
      'With a free account, you practice on positions from your own games.',
      'Training positions are taken from just before your mistake, and they are not labelled. You draw the move you would play, commit to it, and only then see what the engine preferred and what happened in your game.',
      'A position you miss comes back after 3 days, then 1 week, then 2 weeks. Get it right three times in a row and it’s learned, so it won’t come back.',
    ],
  },
  {
    heading: 'Play from here',
    paragraphs: [
      'With a free account, you can take a position from your own game and play it on against Maia, a chess engine trained on human games to play like a person.',
    ],
  },
  {
    heading: 'What the numbers mean',
    paragraphs: [
      'Every evaluation comes from Stockfish. Accuracy is worked out with Lichess’s formula.',
      '“Played like” estimates the rating you played at in one game. It starts from your own rating and comes with a range. When there isn’t enough to go on, such as in a very short game, it isn’t shown.',
    ],
  },
  {
    heading: 'Privacy',
    paragraphs: ['Vercel counts page visits without cookies, and you can turn that off in Settings, under Your data. Chessics also counts a few steps, such as starting an analysis. If you’re signed in, those are linked to your account.'],
  },
  {
    heading: 'Open source',
    paragraphs: ['Chessics is free software under the AGPL-3.0-or-later license. Anyone can read the code.'],
  },
]

export default function AboutPage() {
  const board = exampleBoard(example as unknown as ExampleReport)
  return (
    <main className="min-h-screen px-6 pt-20 pb-16 sm:px-16 sm:pt-28" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-xl flex flex-col gap-8">
        <a href="/" className="font-logo self-start" style={{ fontSize: 28, lineHeight: 1, color: 'var(--text)' }}>
          chess<span style={{ color: 'var(--gold)' }}>ics</span>
        </a>
        <h1 className="font-headline" style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 500, color: 'var(--text)' }}>
          How Chessics works
        </h1>
        <p className="text-base" style={{ color: 'var(--text)', lineHeight: 1.6 }}>
          {INTRO}
        </p>
        {SECTIONS.map((section) => (
          <section key={section.heading} className="flex flex-col gap-3">
            <hr className="hairline w-full" />
            <h2 className="font-headline" style={{ fontSize: 24, fontWeight: 500, color: 'var(--text)' }}>
              {section.heading}
            </h2>
            {section.paragraphs.map((p) => (
              <p key={p} className="text-base" style={{ color: 'var(--text-muted)', lineHeight: 1.6 }}>
                {p}
              </p>
            ))}
            {section.heading === 'Review many games' && board && (
              <figure>
                <div className="aspect-square w-full max-w-64" role="img" aria-label={board.label}>
                  <ChessBoard fen={board.fen} orientation={board.orientation} size="100%" coordinates={false}
                    viewOnly shapes={[{ orig: board.from, dest: board.to, brush: 'mistake' }]} />
                </div>
                <figcaption className="mt-2 text-sm text-text-muted">
                  {board.caption?.replace(/\.$/, '')}. The arrow shows the move played in the example report.
                </figcaption>
              </figure>
            )}
            {section.link && (
              <Link href={section.link.href} className="self-start text-base" style={{ color: 'var(--gold)', textDecoration: 'underline' }}>
                {section.link.text}
              </Link>
            )}
          </section>
        ))}
        <hr className="hairline w-full" />
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <a href="/" style={{ color: 'var(--gold)', textDecoration: 'underline' }}>
            Analyze my games
          </a>
          <a href="/example" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
            See an example report
          </a>
          <Link href="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
            Privacy policy
          </Link>
          <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
            Contact
          </a>
          <SourceLink />
        </div>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Not affiliated with Chess.com or Lichess.</p>
      </div>
    </main>
  )
}
