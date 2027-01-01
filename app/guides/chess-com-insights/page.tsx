import * as ReactDOM from 'react-dom'
import Link from 'next/link'
import CloseSection from '@/components/landing/scroll/CloseSection'
import landing from '@/components/landing/landing.module.css'
import Insights from '@/components/insights/Insights'
import example from '@/components/insights/example.json'
import s from '@/components/insights/insights.module.css'
import type { Found, Three } from '@/lib/insights/count'
import { publicPageMetadata } from '@/lib/public-page-metadata'

export const metadata = publicPageMetadata(
  '/guides/chess-com-insights',
  'Chess.com Insights is gone: see your best hours free',
  'Chess.com retired Insights. Type a Chess.com or Lichess username to see when you win, by hour, day, color, time control and opening, free, and where each other part went.',
)

const HELP = 'https://support.chess.com/en/articles/'
const INSIGHTS = `${HELP}8708925-what-is-insights-on-chess-com`, STATS = `${HELP}8705902-what-does-my-stats-page-show`, ADVANCED = `${HELP}15451190-how-do-i-use-advanced-stats`, OPENINGS = `${HELP}8705347-how-can-i-see-my-opening-stats`
const LAUNCH = 'https://www.chess.com/news/view/chesscom-releases-new-insights-feature', MISSED = 'https://www.chess.com/forum/view/site-feedback/insights-have-disappeared'
const LICHESS = 'https://lichess.org/@/lichess/blog/chess-insights/VmZbaigA'

const WENT: ReadonlyArray<[string, string, string, string]> = [
  ['Results by hour and weekday', 'Not listed', 'No', 'Yes'],
  ['Results by color', 'Free', 'Yes', 'Yes'],
  ['Openings', 'Diamond only', 'Yes', 'Most played'],
  ['Results by time control', 'Free, as ratings', 'Yes', 'Yes'],
  ['Pieces you hung', 'Not listed', 'No', 'In a report'],
  ['Tactics you missed', 'Diamond only, as a rating', 'Partly', 'No'],
  ['Accuracy in each phase', 'Diamond only, as ratings', 'Analyzed games', 'No'],
  ['Wild games, countries', 'Not listed', 'No', 'No'],
]

export default function ChessComInsightsPage() {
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
      <Insights example={{ hours: example.counts.hours as Three[], found: example.found.hours as unknown as Found['hours'] }} close={<div id="your-games" className={s.close}><CloseSection title="Find the pieces you hang." tenOnly /></div>}>
        <section id="where-it-went" className={s.part} aria-labelledby="went-title">
          <div className={s.head}>
            <h2 id="went-title">Where each part of Insights went</h2>
            <p>Insights was for Diamond members. Chess.com says it <a href={INSIGHTS}>“is being retired”</a>.</p>
          </div>
          <table className={s.table}>
            <thead><tr><th scope="col">What Insights had</th><th scope="col">Chess.com now</th><th scope="col">Lichess, free</th><th scope="col">Here, free</th></tr></thead>
            <tbody>
              {WENT.map(([what, chessCom, lichess, here]) => (
                <tr key={what}>
                  <th scope="row">{what}</th>
                  <td>{chessCom}</td>
                  <td>{lichess}</td>
                  <td data-yes={here === 'No' ? undefined : ''}>{here.startsWith('In a') ? <a href="#your-games">{here}</a> : here}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.note}>
            Checked 1 January 2027. “Not listed” means that Chess.com’s help pages on <a href={STATS}>Stats</a>, <a href={ADVANCED}>Advanced Stats</a> and <a href={OPENINGS}>Opening Stats</a> do not mention it.
            {' '}What Insights had is from Chess.com’s <a href={LAUNCH}>2021 announcement</a> and a <a href={MISSED}>member’s list</a> of what is missing. <a href={LICHESS}>Lichess Insights</a> covers rated games played on Lichess, and counts tactics as “tactical awareness”; open it from your Lichess profile.
          </p>
        </section>
      </Insights>
    </main>
  )
}
