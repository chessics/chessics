import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import Download from '@/components/download/Download'
import example from '@/components/download/example.json'
import s from '@/components/download/download.module.css'
import CloseSection from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Replay from '@/components/download/Replay'
import { OPERA, played } from '@/lib/download/opera'
import { publicPageMetadata } from '@/lib/public-page-metadata'

export const metadata = publicPageMetadata(
  '/download-chess-games',
  'Download all your Chess.com or Lichess games as PGN',
  'Type a Chess.com or Lichess username and save every public game as one PGN file. Free, no account, and your browser does the work.',
  { url: '/download/card.jpg', alt: 'All your chess games, in one file: small chess boards that make a knight' },
)

const GAME = played(OPERA)
const HELP = 'https://support.chess.com/en/articles/', PGN = `${HELP}8705305-how-do-i-get-a-pgn-of-my-game`, HISTORY = `${HELP}8598090-how-do-i-view-my-own-games`

export default function DownloadChessGamesPage() {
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
      <Download example={{ games: example.length, won: example.filter((g) => g[0] === 'w').length }} close={<div className={s.close}><CloseSection title="Find the mistake that repeats in your games." tenOnly /></div>}>
        <div className={s.below}>
          <section className={s.part} aria-labelledby="ways-title">
            <h2 id="ways-title">How to get a PGN from Chess.com or Lichess</h2>
            <table className={s.table}>
              <thead><tr><th scope="col"><span className={s.hidden}>What you want</span></th><th scope="col">Chess.com</th><th scope="col">Lichess</th></tr></thead>
              <tbody>
                <tr>
                  <th scope="row">Many games</th>
                  <td data-site="Chess.com"><ol><li>Open <b>Game History</b>.</li><li>Tick the games, or the top box for every game on that page.</li><li>Press <b>Download</b>.</li></ol></td>
                  <td data-site="Lichess"><ol><li>Sign in and open your profile.</li><li>Press <b>Export games</b>.</li></ol></td>
                </tr>
                <tr>
                  <th scope="row">One game, on a computer</th>
                  <td data-site="Chess.com"><ol><li>Open the game.</li><li>Press <b>Share</b> under the Analysis tab.</li><li>Choose <b>PGN</b>, then <b>Download</b>.</li></ol></td>
                  <td data-site="Lichess"><ol><li>Open the game’s analysis board.</li><li>Choose <b>Share &amp; export</b> under the board.</li><li>Press <b>Download raw</b>, or <b>Download annotated</b> to keep the clock times.</li></ol></td>
                </tr>
                <tr>
                  <th scope="row">One game, in the app</th>
                  <td data-site="Chess.com"><p>On an iPhone</p><ol><li>Open the game and tap the magnifying glass.</li><li>Tap <b>Options</b>, <b>Share</b>, then <b>Copy</b>.</li></ol><p>On Android</p><ol><li>Open the game and tap <b>More</b>.</li><li>Tap <b>Export PGN</b>.</li></ol></td>
                  <td data-site="Lichess"><ol><li>Open the game’s share menu.</li><li>Tap <b>Share PGN</b>.</li></ol></td>
                </tr>
              </tbody>
            </table>
            <p className={s.note}>Checked January 1, 2027, against Chess.com’s help pages on <a href={PGN}>PGN files</a> and <a href={HISTORY}>Game History</a>, and the code of Lichess’s <a href="https://github.com/lichess-org/lila">site</a> and <a href="https://github.com/lichess-org/mobile">app</a>.</p>
          </section>
          <section className={`${s.part} ${s.inside}`} aria-labelledby="inside-title">
            <div className={s.about}>
              <h2 id="inside-title">What is in a PGN file</h2>
              <p>A PGN is a text file: who played, when, who won, and every move. Most chess programs can open it and play the game back. This one is Paul Morphy’s opera game.</p>
              <p>Your file is made in your browser, and the games in it are not sent to us.</p>
            </div>
            <Replay {...GAME} label="The last position of Paul Morphy’s opera game: White’s rook on d8 gives checkmate." />
          </section>
        </div>
      </Download>
    </main>
  )
}
