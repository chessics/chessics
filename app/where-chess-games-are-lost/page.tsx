import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import CloseSection from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Cite from '@/components/lost-games/Cite'
import { frontGame, unpack, type Packed } from '@/components/lost-games/games'
import LostGames from '@/components/lost-games/LostGames'
import Seconds from '@/components/lost-games/Seconds'
import study from '@/components/lost-games/study.json'
import games from '@/public/study/games/0.json'
import { publicPageMetadata } from '@/lib/public-page-metadata'
import { jsonLdScript, SITE_NAME, siteUrl } from '@/lib/site'
import s from '@/components/lost-games/lost-games.module.css'

const PATH = '/where-chess-games-are-lost'
export const metadata = publicPageMetadata(
  PATH,
  'Where chess games are lost: 718,484 losses studied',
  'In 718,484 lost Lichess chess games, 64% were lost on one blunder, half of them by move 21. See it for your rating, from under 1000 to 2200 and up.',
  { url: '/study/card.jpg', alt: 'A board of a hundred kings, half of them fallen. Most chess games are lost on one blunder: 64 of 100 lost games on Lichess.' },
)

const CSV = '/study/where-chess-games-are-lost.csv'
const all = study[0]!, low = study[1]!, high = study[study.length - 1]!
const n = (x: number) => x.toLocaleString('en-US')

const GAMES = games as ReadonlyArray<Packed | null>
const FIRST = frontGame(unpack(all.hundred), GAMES)

const METHOD: ReadonlyArray<[string, string]> = [
  ['Lost on one blunder', 'The move lost more than 2 pawns, and the player was more than half a pawn behind from there to the end. The smaller mistakes lost less, some of them a little at a time.'],
  ['The other kings', `${all.never} in 100 were never behind: the player ran out of time or resigned. 2 in 100 fell behind on the opponent’s move, and count here with the smaller mistakes.`],
  ['Who is missing', 'Only about 6% of Lichess games get analyzed, and players choose which. These are games someone wanted to look at.'],
  ['Which games', 'Rated blitz and rapid games from about the first four days of October 2026, with Lichess’s own computer analysis. The ratings are Lichess ratings, which are not the same as Chess.com ratings.'],
  ['The games you can open', 'Real games from the same file, one for nearly every king on red, lost on that move at that rating, with the names left out. We picked ones where one reply wins and the reason shows within three moves.'],
]

const MOVES = 72
const PEAK = Math.max(...study.slice(1).flatMap((b) => b.onBlunder.split(' ').map(Number)))
const hill = (b: (typeof study)[number]) => `M0 100${b.onBlunder.split(' ').slice(0, MOVES).map((v, i) => `L${i + .5} ${(100 - (96 * Number(v)) / PEAK).toFixed(1)}`).join('')}L${MOVES} 100Z`
const across = (move: number) => ({ '--m': (move - .5) / MOVES }) as React.CSSProperties

function datasetJsonLd(base = siteUrl()) {
  return {
    '@context': 'https://schema.org', '@type': 'Dataset', name: 'Where chess games are lost',
    description: `The move each of ${n(all.losses)} lost Lichess games was lost for good, and whether one blunder did it, by rating.`,
    url: new URL(PATH, base).toString(), creator: { '@type': 'Organization', name: SITE_NAME, url: new URL('/', base).toString() },
    isBasedOn: 'https://database.lichess.org/', temporalCoverage: '2026-10', isAccessibleForFree: true,
    distribution: { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: new URL(CSV, base).toString() },
  }
}

export default function WhereChessGamesAreLostPage() {
  ReactDOM.preload?.('/fonts/eb-garamond-latin.woff2', { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  return (
    <main className={landing.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(datasetJsonLd()) }} />
      <header className={`${landing.top} ${s.top}`}>
        <Link href="/" className={landing.logo} aria-label="Chessics home">chessics</Link>
        <nav aria-label="Main navigation">
          <Link href="/about">How it works</Link>
          <Link href="/login" className={landing.signIn}>Sign in</Link>
          <Link href="/signup" className={landing.signUp}>Create account</Link>
        </nav>
      </header>
      <LostGames first={{ king: FIRST, game: GAMES[FIRST]! }} ratings={study.map((b) => ({ name: b.name, losses: b.losses, blunderMove: b.blunderMove, hundred: b.hundred, onBlunder: b.onBlunder, onSmaller: b.onSmaller }))} />

      <section className={s.part} aria-labelledby="rating-title">
        <div className={s.head}>
          <h2 id="rating-title">Stronger players blunder later</h2>
          <p>Under 1000, half of the blunders that lose a game come by move {low.blunderMove}. At 2200 and up, by move {high.blunderMove}.</p>
        </div>
        <table className={s.table}>
          <thead><tr>
            <th scope="col">Lichess rating</th>
            <th scope="col" aria-label="Half of the blunders come by move"><span className={s.axis} aria-hidden="true">{[10, 20, 30, 40, 50, 60].map((m) => <i key={m} style={across(m)}>{m === 10 ? 'Move 10' : m === 20 ? <><b>Move </b>20</> : m}</i>)}</span></th>
            <th scope="col">Lost on one blunder</th><th scope="col">Lost games</th>
          </tr></thead>
          <tbody>
            {study.slice(1).map((b) => (
              <tr key={b.name}>
                <th scope="row">{b.name}</th>
                <td><div className={s.hill}><svg viewBox={`0 0 ${MOVES} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={hill(b)} /></svg><b style={across(b.blunderMove)}>{b.blunderMove}</b></div></td>
                <td>{b.blunder}%</td><td>{n(b.losses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={s.clock} aria-labelledby="clock-title">
        <picture>
          <source media="(max-width: 960px)" srcSet="/study/one-king-phone.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
          <img src="/study/one-king-1440.webp" srcSet="/study/one-king-1440.webp 1440w, /study/one-king-2560.webp 2560w" sizes="100vw" alt="" loading="lazy" decoding="async" draggable={false} />
        </picture>
        <div className={s.head}>
          <h2 id="clock-title">The blunder was not rushed</h2>
          <p>Half of the players still had at least {all.left}% of their clock.</p>
        </div>
        <Seconds times={[{ name: 'on the blunder that lost the game', seconds: all.spent, red: true }, { name: 'on the same player’s usual move', seconds: all.usual }]} />
      </section>

      <section className={`${s.part} ${s.split}`} aria-labelledby="method-title">
        <div className={s.head}>
          <h2 id="method-title">How it was counted</h2>
          <p>The games come from the free <a href="https://database.lichess.org/">Lichess database</a>. You can reuse these numbers with a link to this page.</p>
          <Cite text={`Chessics, “Where chess games are lost”: ${n(all.losses)} lost Lichess games, October 2026. ${new URL(PATH, siteUrl())}`} />
          <p className={s.file}><a href={CSV} download>Download the table (CSV)</a></p>
        </div>
        <dl className={s.facts}>{METHOD.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      </section>

      <div id="your-games" className={s.close}><CloseSection title="See where your games are lost." tenOnly /></div>
    </main>
  )
}
