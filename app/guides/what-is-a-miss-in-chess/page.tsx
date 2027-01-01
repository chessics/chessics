import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import CloseSection from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Levels from '@/components/miss/Levels'
import Chance from '@/components/miss/Chance'
import s from '@/components/miss/miss.module.css'
import { publicPageMetadata } from '@/lib/public-page-metadata'

export const metadata = publicPageMetadata(
  '/guides/what-is-a-miss-in-chess',
  'What is a miss in chess? Miss vs blunder, on a real board',
  'A miss is a move that lets your opponent’s mistake go unpunished. Play any move in two real chess positions and see if it was the chance, a miss or a blunder.',
)
const HELP = 'https://support.chess.com/en/articles/8572705'
const ADVICE = 'https://github.com/lichess-org/lila/blob/master/modules/tree/src/main/Advice.scala'
const SITES: Array<{ name: string; miss: React.ReactNode; lines: Array<[string, number, number?]> }> = [
  { name: 'Chess.com', miss: '“A Miss is when you fail to capitalize on your opponent’s mistake.”', lines: [['Inaccuracy', 5, 10], ['Mistake', 10, 20], ['Blunder', 20]] },
  { name: 'Lichess', miss: 'Has no miss. Every miss in the positions above is a blunder there.', lines: [['Inaccuracy', 5, 10], ['Mistake', 10, 15], ['Blunder', 15]] },
]
const END = 25

export default function MissPage() {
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
      <Chance>
        <h1 id="miss-title">What is a miss in chess?</h1>
        <p>A miss is a move that lets your opponent’s mistake go unpunished.</p>
        <p>Your chances go back to what they were.</p>
      </Chance>

      <section className={s.part} aria-labelledby="versus-title">
        <div className={s.versus}>
          <h2 id="versus-title">Miss or blunder?</h2>
          <p>A miss comes right after your opponent’s mistake, and puts you back where you were before it.</p>
          <p>A blunder can come at any time, and leaves you worse off than you were.</p>
        </div>
        <Levels />
        <div className={s.sites}>
          <p className={s.scale}>Points off your chance of winning, out of 100</p>
          {SITES.map(({ name, miss, lines }) => (
            <div key={name} className={s.site}>
              <h3>{name}</h3>
              <p>{miss}</p>
              <ul>
                {lines.map(([label, from, to]) => (
                  <li key={label} data-line={label.toLowerCase()} style={{ ['--n' as string]: ((to ?? END) - from) / 5 }}><b>{label}</b> {to ? `${from} to ${to}` : `${from} or more`}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={s.notes}>
          <p>The two positions are from real games on Lichess. Stockfish checked every legal move in them.</p>
          <p>Chess.com writes its numbers as 0.05, 0.10 and 0.20 on <a href={HELP}>its help page</a>. Lichess writes 0.1, 0.2 and 0.3 in <a href={ADVICE}>its code</a>, on a scale from −1 to 1, so 0.1 is 5{'\u00a0'}points.</p>
          <p>Chessics calls a move a miss when it gives back what your opponent just gave you and nothing more, or lets a forced mate go in a game where you are still better.</p>
        </div>
      </section>

      <div className={s.close}><CloseSection title="See the chances you let go in your own games." oneOnly /></div>
    </main>
  )
}
