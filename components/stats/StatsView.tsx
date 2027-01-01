'use client'

import { useState } from 'react'
import type { StatsData } from '@/lib/stats/load'
import { daysIn, RANGES, total, totalBefore, type Metric, type RangeKey } from '@/lib/stats/ranges'
import { countNoun } from '@/lib/count-noun'
import { AccountsLine, DayBars, FunnelSteps, HourGrid } from './charts'
import './stats.css'

const VERCEL_ANALYTICS = 'https://vercel.com/chessics/chessics/analytics'

const METRICS: ReadonlyArray<{ key: Metric; label: string; noun: [string, string] }> = [
  { key: 'guests', label: 'Guest 10-game reviews', noun: ['guest 10-game review', 'guest 10-game reviews'] },
  { key: 'singles', label: 'Single-game reviews', noun: ['single-game review', 'single-game reviews'] },
  { key: 'signups', label: 'New accounts', noun: ['new account', 'new accounts'] },
  { key: 'reports', label: 'Account analyses', noun: ['account analysis', 'account analyses'] },
  { key: 'answers', label: 'Training answers', noun: ['training answer', 'training answers'] },
]

const fmt = (n: number) => n.toLocaleString('en-US')
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function change(now: number | null, before: number | null, days: number): string | null {
  if (now === null || before === null) return null
  if (now === before) return `Same as the ${days} days before`
  return `${fmt(Math.abs(now - before))} ${now > before ? 'more' : 'fewer'} than the ${days} days before`
}

export default function StatsView({ data }: { data: StatsData }) {
  const [range, setRange] = useState<RangeKey>('month')
  const [metric, setMetric] = useState<Metric>('guests')
  const days = daysIn(data.days, range)
  const stats = data.ranges[range]
  const length = RANGES.find((r) => r.key === range)!.days
  const chosen = METRICS.find((m) => m.key === metric)!
  const updated = new Date(data.now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: data.zone }).replace(/\s/g, ' ')
  const since = (first: string | null) => (first && days[0].day < first ? `Counted since ${shortDay(first)}` : null)
  const numbers = METRICS.map((m) => {
    const value = total(days, m.key)
    const said = (length && change(value, totalBefore(data.days, range, m.key), length)) || (m.key === 'guests' ? since(data.guestsSince) : m.key === 'singles' ? since(data.singlesSince) : null)
    return { ...m, value, said }
  })
  const accounts = data.days.reduce((n, d) => n + d.signups, 0)

  return (
    <div className="stats">
      <header className="stats-top">
        <div>
          <h1 className="stats-h1">Usage</h1>
          <p className="stats-small">Only you can see this page. Updated {updated}.</p>
        </div>
        <div className="stats-ranges" role="group" aria-label="How far back">
          {RANGES.map((r) => (
            <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => setRange(r.key)}>{r.label}</button>
          ))}
        </div>
      </header>

      <section aria-label="Totals">
        <div className="stats-metrics" role="group" aria-label="What the chart shows">
          {numbers.map(({ key, label, value, said }) => (
            <button key={key} type="button" className="stats-metric" aria-pressed={metric === key} onClick={() => setMetric(key)}>
              <span className="stats-label">{label}</span>
              <span className="stats-figure" data-stat-value={key}>{value === null ? '–' : fmt(value)}</span>
              {numbers.some((n) => n.said) && <span className="stats-small">{said ?? '\u00a0'}</span>}
            </button>
          ))}
        </div>
        <DayBars days={days} metric={metric} noun={chosen.noun} rangeKey={range} />
      </section>

      <section aria-labelledby="stats-funnel">
        <h2 id="stats-funnel" className="stats-h2">From guest to training</h2>
        {stats.funnel ? (
          <FunnelSteps key={range} steps={[
            { id: 'started', label: 'Started a 10-game review', value: stats.funnel.guestStarted },
            { id: 'viewed', label: 'Saw the report', value: stats.funnel.reportViewed },
            { id: 'signed', label: 'Signed up', value: stats.funnel.signedUp },
            { id: 'trained', label: 'Answered in training', value: stats.funnel.firstCommit },
          ]} />
        ) : (
          <p className="stats-empty">
            {data.events === 'not_applied' ? 'This fills in once migration 013 is applied.' : "The product events couldn't be read just now."}
          </p>
        )}
      </section>

      <div className="stats-pair">
        <section aria-labelledby="stats-accounts">
          <h2 id="stats-accounts" className="stats-h2">Accounts</h2>
          <dl className="stats-facts">
            <div><dt>Total</dt><dd data-stat-value="total">{fmt(accounts)}</dd></div>
            <div><dt>Active</dt><dd data-stat-value="active">{fmt(stats.active)}</dd></div>
            <div><dt>Came back another day</dt><dd data-stat-value="returned">{fmt(stats.returned)}</dd></div>
          </dl>
          <AccountsLine key={range} all={data.days} shown={days.length} />
        </section>
        <section aria-labelledby="stats-hours">
          <h2 id="stats-hours" className="stats-h2">When people are on</h2>
          <HourGrid key={range} hours={stats.hours} />
        </section>
      </div>

      <details className="stats-days">
        <summary>Numbers by day</summary>
        <div className="stats-table" tabIndex={0} role="region" aria-label="Numbers by day">
          <table>
            <thead>
              <tr>{['Day', ...METRICS.map((m) => m.label), 'Games added'].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row">{d.day}</th>
                  {[d.guests, d.singles, d.signups, d.reports, d.answers, d.games].map((n, i) => <td key={i} data-zero={!n || undefined}>{n === null ? '–' : fmt(n)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <p className="stats-small">
        {data.cut && 'Some tables have more rows than this page reads, so the newest counts are low. '}
        Days are in {data.zone.replace(/_/g, ' ')} time. {countNoun(data.days.length, 'day')} on record.{' '}
        <a href={VERCEL_ANALYTICS} target="_blank" rel="noopener noreferrer">
          Visitors and page views are in Vercel<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
    </div>
  )
}
